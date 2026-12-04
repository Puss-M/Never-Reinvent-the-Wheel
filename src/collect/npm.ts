import type { Candidate, EvidenceFact } from "../types.js";
import type { HttpClient } from "../http/client.js";
import { licenseClassOf } from "../score/evidence.js";
import { isNoiseCandidate, matchedTermsInCode, excerptAround } from "./paths.js";
import type { CollectResult, CollectorContext } from "./types.js";
import { truncate } from "../util/text.js";

interface NpmSearchObject {
  package: {
    name: string;
    version: string;
    description?: string;
    keywords?: string[];
    date?: string;
    links?: { npm?: string; repository?: string; homepage?: string };
  };
  score?: { final?: number };
}

interface NpmSearchResponse {
  objects: NpmSearchObject[];
  total: number;
}

interface NpmLatest {
  name: string;
  version: string;
  description?: string;
  license?: string | { type?: string };
  homepage?: string;
  repository?: string | { url?: string };
  main?: string;
  module?: string;
  exports?: unknown;
}

interface NpmFlat {
  files?: Array<{ name: string; size?: number }>;
}

export function normalizeRepoUrl(url: string | undefined): string | undefined {
  if (!url) return undefined;
  let value = url.trim().replace(/^git\+/, "").replace(/^git:\/\//, "https://");
  value = value.replace(/^ssh:\/\/git@/, "https://");
  value = value.replace(/^git@([^:]+):/, "https://$1/");
  value = value.replace(/\.git$/, "").replace(/\/+$/, "");
  value = value.replace(/^http:\/\//, "https://");
  return value.toLowerCase();
}

export function repoNameFromUrl(url: string | undefined): string | undefined {
  if (!url) return undefined;
  const parts = url.split("/");
  return parts[parts.length - 1]?.toLowerCase() || undefined;
}

function licenseOf(value: string | { type?: string } | undefined): string | undefined {
  if (!value) return undefined;
  return typeof value === "string" ? value : value.type;
}

async function fetchSingleNpmDownloads(http: HttpClient, name: string): Promise<number | undefined> {
  try {
    const response = await http.get(
      `https://api.npmjs.org/downloads/point/last-month/${encodeURIComponent(name)}`,
      { acceptStatuses: [404], cacheTtlMs: 6 * 60 * 60 * 1000 }
    );
    if (response.status === 404) return undefined;
    const parsed = JSON.parse(response.body) as { downloads?: number };
    return typeof parsed.downloads === "number" ? parsed.downloads : undefined;
  } catch {
    return undefined;
  }
}

export async function fetchNpmDownloads(http: HttpClient, names: string[]): Promise<Record<string, number>> {
  if (names.length === 0) return {};
  const result: Record<string, number> = {};
  const unscoped = names.filter((name) => !name.startsWith("@"));

  if (unscoped.length > 0) {
    try {
      const path = unscoped.map(encodeURIComponent).join(",");
      const response = await http.get(`https://api.npmjs.org/downloads/point/last-month/${path}`, {
        acceptStatuses: [404],
        cacheTtlMs: 6 * 60 * 60 * 1000,
      });
      if (response.status !== 404) {
        const parsed = JSON.parse(response.body) as
          | { downloads?: number; package?: string }
          | Record<string, { downloads?: number }>;
        if (typeof (parsed as { downloads?: number }).downloads === "number") {
          const single = parsed as { downloads: number; package?: string };
          if (single.package) result[single.package] = single.downloads;
        } else {
          for (const [name, value] of Object.entries(parsed as Record<string, { downloads?: number }>)) {
            if (value && typeof value.downloads === "number") result[name] = value.downloads;
          }
        }
      }
    } catch {
      // Fall through to per-package lookups.
    }
  }

  const missing = names.filter((name) => result[name] === undefined);
  const settled = await Promise.allSettled(
    missing.map(async (name) => ({ name, downloads: await fetchSingleNpmDownloads(http, name) }))
  );
  for (const entry of settled) {
    if (entry.status !== "fulfilled") continue;
    if (entry.value.downloads !== undefined) result[entry.value.name] = entry.value.downloads;
  }

  return result;
}

async function fetchFlatFiles(http: HttpClient, name: string, version: string): Promise<string[]> {
  try {
    const response = await http.get(
      `https://data.jsdelivr.com/v1/package/npm/${encodeURIComponent(name)}@${encodeURIComponent(version)}/flat`,
      { acceptStatuses: [404], cacheTtlMs: 6 * 60 * 60 * 1000 }
    );
    if (response.status === 404) return [];
    const parsed = JSON.parse(response.body) as NpmFlat;
    return (parsed.files ?? []).map((file) => file.name.replace(/^\//, ""));
  } catch {
    return [];
  }
}

function resolveEntry(latest: NpmLatest): string {
  const candidates: string[] = [];
  if (typeof latest.main === "string") candidates.push(latest.main);
  if (typeof latest.module === "string") candidates.push(latest.module);
  const exportsField = latest.exports;
  if (typeof exportsField === "string") candidates.push(exportsField);
  if (exportsField && typeof exportsField === "object" && "." in exportsField) {
    const root = (exportsField as Record<string, unknown>)["."];
    if (typeof root === "string") candidates.push(root);
    if (root && typeof root === "object") {
      for (const value of Object.values(root as Record<string, unknown>)) {
        if (typeof value === "string") {
          candidates.push(value);
          break;
        }
      }
    }
  }
  const entry = candidates.find((value) => value.length > 0) ?? "index.js";
  return entry.replace(/^\.\//, "");
}

export async function fetchNpmCandidate(
  http: HttpClient,
  name: string,
  ideaTerms: string[],
  options: { inspect: boolean; description?: string; searchDate?: string; npmUrl?: string }
): Promise<Candidate | undefined> {
  const latestResponse = await http.get(`https://registry.npmjs.org/${encodeURIComponent(name)}/latest`, {
    acceptStatuses: [404],
    cacheTtlMs: 6 * 60 * 60 * 1000,
  });
  if (latestResponse.status === 404) return undefined;
  let latest: NpmLatest;
  try {
    latest = JSON.parse(latestResponse.body) as NpmLatest;
  } catch {
    return undefined;
  }

  const downloads = (await fetchNpmDownloads(http, [name]))[name] ?? 0;
  const repoUrl = normalizeRepoUrl(
    typeof latest.repository === "string" ? latest.repository : latest.repository?.url
  );
  const license = licenseOf(latest.license);
  const files = options.inspect ? await fetchFlatFiles(http, name, latest.version) : [];
  const keyFiles: Candidate["keyFiles"] = [];

  if (options.inspect) {
    const entry = resolveEntry(latest);
    const entryResponse = await http.get(
      `https://unpkg.com/${encodeURIComponent(name)}@${encodeURIComponent(latest.version)}/${entry}`,
      { acceptStatuses: [404], cacheTtlMs: 6 * 60 * 60 * 1000 }
    );
    if (entryResponse.status !== 404) {
      const content = truncate(entryResponse.body, 12_000);
      const matchedTerms = matchedTermsInCode(content, ideaTerms);
      keyFiles.push({
        path: entry,
        matchedTerms,
        excerpt: excerptAround(content, matchedTerms.length > 0 ? matchedTerms : ideaTerms),
      });
    }
  }

  const facts: EvidenceFact[] = [
    { kind: "package", detail: `npm package ${name}@${latest.version}.` },
    { kind: "adoption", detail: `${downloads} downloads last month.` },
  ];
  if (files.length > 0) facts.push({ kind: "structure", detail: `Published tarball contains ${files.length} files.` });
  if (license) facts.push({ kind: "license", detail: license });

  return {
    id: `npm:${name.toLowerCase()}`,
    platform: "npm",
    sourceType: "package",
    name,
    url: options.npmUrl ?? `https://www.npmjs.com/package/${name}`,
    description: latest.description ?? options.description ?? "",
    homepage: latest.homepage,
    repoUrl,
    license,
    licenseClass: licenseClassOf(license),
    topics: [],
    updatedAt: options.searchDate,
    latestVersion: latest.version,
    metrics: { downloadsLastMonth: downloads },
    manifestFiles: ["package.json"],
    keyFiles,
    signals: {
      hasManifest: true,
      hasTests: files.some((file) => /(?:^|\/)(?:test|tests|__tests__|spec)\//i.test(file)),
      hasCI: false,
      hasDocs: files.some((file) => /^readme/i.test(file)),
      hasReleases: true,
      hasExamples: files.some((file) => /(?:^|\/)(?:examples?|demo)\//i.test(file)),
      isMonorepo: false,
      isArchived: false,
      isNoise: isNoiseCandidate(name, latest.description ?? options.description ?? ""),
      publishedPackage: name,
      packageEcosystems: ["npm"],
      treeFileCount: files.length > 0 ? files.length : undefined,
    },
    facts,
  };
}

export async function collectNpm(ctx: CollectorContext): Promise<CollectResult> {
  const started = Date.now();
  const { http, idea, limit } = ctx;
  const query = idea.keywords.slice(0, 6).join(" ") || idea.raw;
  const url = new URL("https://registry.npmjs.org/-/v1/search");
  url.searchParams.set("text", query);
  url.searchParams.set("size", String(Math.min(20, Math.max(limit * 2, 8))));

  try {
    const response = await http.get(url.toString(), { cacheTtlMs: 6 * 60 * 60 * 1000 });
    const data = JSON.parse(response.body) as NpmSearchResponse;
    const matches = (data.objects ?? []).slice(0, limit);
    const downloads = await fetchNpmDownloads(
      http,
      matches.map((match) => match.package.name)
    );
    const candidates = matches
      .map((match) => {
        const pkg = match.package;
        const license = undefined;
        return {
          id: `npm:${pkg.name.toLowerCase()}`,
          platform: "npm",
          sourceType: "package",
          name: pkg.name,
          url: pkg.links?.npm ?? `https://www.npmjs.com/package/${pkg.name}`,
          description: pkg.description ?? "",
          homepage: pkg.links?.homepage,
          repoUrl: normalizeRepoUrl(pkg.links?.repository),
          license,
          licenseClass: "unknown",
          topics: pkg.keywords ?? [],
          updatedAt: pkg.date,
          latestVersion: pkg.version,
          metrics: { downloadsLastMonth: downloads[pkg.name] ?? 0 },
          manifestFiles: ["package.json"],
          keyFiles: [],
          signals: {
            hasManifest: true,
            hasTests: false,
            hasCI: false,
            hasDocs: false,
            hasReleases: true,
            hasExamples: false,
            isMonorepo: false,
            isArchived: false,
            isNoise: isNoiseCandidate(pkg.name, pkg.description ?? ""),
            publishedPackage: pkg.name,
            packageEcosystems: ["npm"],
          },
          facts: [
            { kind: "package", detail: `npm package ${pkg.name}@${pkg.version}.` },
            { kind: "adoption", detail: `${downloads[pkg.name] ?? 0} downloads last month.` },
          ],
        } satisfies Candidate;
      })
      .filter((candidate) => (candidate.metrics.downloadsLastMonth ?? 0) >= 0);

    const inspected = await Promise.all(
      candidates.slice(0, Math.min(ctx.inspectLimit, candidates.length)).map(async (candidate) => {
        const detailed = await fetchNpmCandidate(http, candidate.name, idea.terms.map((term) => term.token), {
          inspect: true,
          description: candidate.description,
          searchDate: candidate.updatedAt,
          npmUrl: candidate.url,
        });
        return detailed ?? candidate;
      })
    );

    return {
      platform: "npm",
      status: "ok",
      candidates: [...inspected, ...candidates.slice(inspected.length)],
      message: `query="${query}", candidates=${candidates.length}, inspected=${inspected.length}`,
      queries: [`npm search: ${query}`],
      durationMs: Date.now() - started,
    };
  } catch (error) {
    return {
      platform: "npm",
      status: "error",
      candidates: [],
      message: error instanceof Error ? error.message : String(error),
      durationMs: Date.now() - started,
    };
  }
}
