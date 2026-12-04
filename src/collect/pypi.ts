import type { Candidate, EvidenceFact } from "../types.js";
import type { HttpClient } from "../http/client.js";
import { licenseClassOf } from "../score/evidence.js";
import { newestDate } from "../util/time.js";
import { isNoiseCandidate } from "./paths.js";
import { normalizeRepoUrl } from "./npm.js";
import type { CollectResult, CollectorContext } from "./types.js";

interface PyPiJson {
  info: {
    name: string;
    version: string;
    summary?: string | null;
    license?: string | null;
    home_page?: string | null;
    project_urls?: Record<string, string> | null;
    requires_python?: string | null;
  };
  releases: Record<string, Array<{ upload_time_iso_8601?: string }>>;
  urls?: Array<{ upload_time_iso_8601?: string }>;
}

interface PyPiStats {
  data?: { last_day?: number; last_week?: number; last_month?: number };
}

function findRepoUrl(projectUrls: Record<string, string> | null | undefined, homePage: string | null | undefined): string | undefined {
  if (projectUrls) {
    for (const [key, value] of Object.entries(projectUrls)) {
      if (/source|repository|code|github|gitlab/i.test(key) && /github\.com|gitlab\.com|codeberg\.org/i.test(value)) {
        return normalizeRepoUrl(value);
      }
    }
    for (const value of Object.values(projectUrls)) {
      if (/github\.com|gitlab\.com|codeberg\.org/i.test(value)) return normalizeRepoUrl(value);
    }
  }
  if (homePage && /github\.com|gitlab\.com|codeberg\.org/i.test(homePage)) return normalizeRepoUrl(homePage);
  return undefined;
}

export async function fetchPyPiCandidate(http: HttpClient, name: string): Promise<Candidate | undefined> {
  const response = await http.get(`https://pypi.org/pypi/${encodeURIComponent(name)}/json`, {
    acceptStatuses: [404],
    cacheTtlMs: 6 * 60 * 60 * 1000,
  });
  if (response.status === 404) return undefined;

  let data: PyPiJson;
  try {
    data = JSON.parse(response.body) as PyPiJson;
  } catch {
    return undefined;
  }

  const version = data.info.version;
  const releaseFiles = data.releases[version] ?? [];
  const latestReleaseAt =
    newestDate(...releaseFiles.map((file) => file.upload_time_iso_8601)) ??
    newestDate(...(data.urls ?? []).map((file) => file.upload_time_iso_8601));

  let downloadsLastMonth: number | undefined;
  try {
    const stats = await http.get(`https://pypistats.org/api/packages/${encodeURIComponent(name)}/recent`, {
      acceptStatuses: [404],
      cacheTtlMs: 6 * 60 * 60 * 1000,
    });
    if (stats.status !== 404) {
      const parsed = JSON.parse(stats.body) as PyPiStats;
      downloadsLastMonth = parsed.data?.last_month;
    }
  } catch {
    downloadsLastMonth = undefined;
  }

  const licenseLine = data.info.license?.split(/\r?\n/)[0]?.slice(0, 80).trim() || undefined;
  const repoUrl = findRepoUrl(data.info.project_urls, data.info.home_page);
  const versionCount = Object.keys(data.releases).length;
  const facts: EvidenceFact[] = [
    { kind: "package", detail: `PyPI package ${data.info.name}@${version}; ${versionCount} versions.` },
  ];
  if (latestReleaseAt) facts.push({ kind: "release", detail: `Latest upload: ${latestReleaseAt.slice(0, 10)}.` });
  if (downloadsLastMonth !== undefined) {
    facts.push({ kind: "adoption", detail: `${downloadsLastMonth} downloads last month (pypistats).` });
  }
  if (licenseLine) facts.push({ kind: "license", detail: licenseLine });

  return {
    id: `pypi:${data.info.name.toLowerCase()}`,
    platform: "pypi",
    sourceType: "package",
    name: data.info.name,
    url: `https://pypi.org/project/${data.info.name}/`,
    description: data.info.summary ?? "",
    homepage: data.info.home_page ?? undefined,
    repoUrl,
    license: licenseLine,
    licenseClass: licenseClassOf(licenseLine),
    topics: [],
    updatedAt: latestReleaseAt,
    latestReleaseAt,
    latestVersion: version,
    metrics: { downloadsLastMonth, versionCount },
    manifestFiles: ["pyproject.toml"],
    keyFiles: [],
    signals: {
      hasManifest: true,
      hasTests: false,
      hasCI: false,
      hasDocs: true,
      hasReleases: versionCount >= 2,
      hasExamples: false,
      isMonorepo: false,
      isArchived: false,
      isNoise: isNoiseCandidate(data.info.name, data.info.summary ?? ""),
      publishedPackage: data.info.name,
      packageEcosystems: ["pypi"],
    },
    facts,
  };
}

export async function collectPyPi(ctx: CollectorContext, names: string[]): Promise<CollectResult> {
  const started = Date.now();
  const unique = [...new Set(names.map((name) => name.trim()).filter(Boolean))];
  if (unique.length === 0) {
    return {
      platform: "pypi",
      status: "skipped",
      candidates: [],
      message:
        "PyPI keyword discovery is disabled because pypi.org serves a bot challenge. Package names are validated from GitHub manifests and --pypi flags instead.",
      durationMs: Date.now() - started,
    };
  }

  try {
    const candidates: Candidate[] = [];
    for (const name of unique.slice(0, 10)) {
      try {
        const candidate = await fetchPyPiCandidate(ctx.http, name);
        if (candidate) candidates.push(candidate);
      } catch {
        // A missing or rate-limited package must not fail the whole audit.
      }
    }
    return {
      platform: "pypi",
      status: "ok",
      candidates,
      message: `validated ${candidates.length}/${unique.length} packages`,
      queries: [`pypi validate: ${unique.slice(0, 10).join(", ")}`],
      durationMs: Date.now() - started,
    };
  } catch (error) {
    return {
      platform: "pypi",
      status: "error",
      candidates: [],
      message: error instanceof Error ? error.message : String(error),
      durationMs: Date.now() - started,
    };
  }
}
