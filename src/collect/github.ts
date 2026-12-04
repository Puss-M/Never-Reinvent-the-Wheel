import type { Candidate, EvidenceFact } from "../types.js";
import type { HttpClient } from "../http/client.js";
import { mapLimit } from "../util/concurrency.js";
import { licenseClassOf } from "../score/evidence.js";
import { metadataCoverage } from "../score/fit.js";
import { daysAgoDate, newestDate } from "../util/time.js";
import { matchesTerm, normalizeToken, synonymsFor, tokenize, truncate } from "../util/text.js";
import {
  excerptAround,
  isCiPath,
  isDocsPath,
  isNoiseCandidate,
  isTestPath,
  matchedTermsInCode,
  pickKeyFiles,
} from "./paths.js";
import type { CollectResult, CollectorContext } from "./types.js";

interface GhRepo {
  full_name: string;
  html_url: string;
  description: string | null;
  stargazers_count: number;
  forks_count: number;
  language: string | null;
  pushed_at: string | null;
  created_at: string | null;
  license: { spdx_id?: string | null; name?: string | null } | null;
  topics?: string[];
  archived?: boolean;
  open_issues_count?: number;
  homepage?: string | null;
  default_branch?: string;
}

interface GhRepoDetail extends GhRepo {
  topics: string[];
  default_branch: string;
}

interface GhTreeEntry {
  path: string;
  type: string;
  size?: number;
}

interface GhTree {
  tree: GhTreeEntry[];
  truncated?: boolean;
}

interface GhRelease {
  tag_name: string;
  name?: string | null;
  published_at?: string | null;
  created_at?: string | null;
  draft?: boolean;
  prerelease?: boolean;
}

interface GhSearchResponse {
  total_count: number;
  items: GhRepo[];
}

const DAY = 24 * 60 * 60 * 1000;
const SEARCH_TTL = 6 * DAY;
const INSPECT_TTL = 2 * DAY;
const RAW_TTL = 7 * DAY;

function ghHeaders(token: string | undefined): Record<string, string> {
  return {
    accept: "application/vnd.github+json",
    ...(token ? { authorization: `Bearer ${token}` } : {}),
    "x-github-api-version": "2022-11-28",
  };
}

async function optionalJson<T>(
  http: HttpClient,
  url: string,
  headers: Record<string, string>,
  ttl: number
): Promise<T | undefined> {
  const response = await http.get(url, { headers, acceptStatuses: [404, 409, 451], cacheTtlMs: ttl });
  if (response.status === 404 || response.status === 409 || response.status === 451) return undefined;
  try {
    return JSON.parse(response.body) as T;
  } catch {
    return undefined;
  }
}

async function fetchRaw(
  http: HttpClient,
  fullName: string,
  branch: string,
  path: string,
  maxBytes: number
): Promise<string | undefined> {
  const url = `https://raw.githubusercontent.com/${fullName}/${branch}/${path}`;
  const response = await http.get(url, {
    acceptStatuses: [404],
    cacheTtlMs: RAW_TTL,
  });
  if (response.status === 404) return undefined;
  return truncate(response.body, maxBytes);
}

const TOPIC_PRIORITY = [
  "authentication", "oauth", "oauth2", "sso", "identity", "authorization", "rbac",
  "queue", "job", "scheduler", "cron", "worker",
  "search", "fulltext", "elasticsearch", "meilisearch",
  "payment", "billing", "subscription", "checkout",
  "upload", "storage", "file", "editor", "markdown", "wysiwyg",
  "ocr", "document", "rag", "retrieval", "embedding", "vector",
  "monitoring", "observability", "metrics", "tracing", "notification", "email",
  "cms", "blog", "dashboard", "analytics", "feature", "flag", "toggle",
  "segmentation", "detection", "speech", "transcription", "tts",
  "workflow", "orchestration", "pipeline", "automation",
  "cache", "database", "sql", "cli", "sdk", "library", "plugin",
  "realtime", "websocket", "collaboration", "sync", "i18n", "translation",
  "form", "validation", "graphql", "rest", "pdf", "csv", "spreadsheet",
  "calendar", "booking", "ecommerce", "cart", "inventory", "map", "geo",
  "iot", "mqtt", "game", "physics", "simulation",
];

function topicRank(term: string): number {
  const index = TOPIC_PRIORITY.indexOf(term);
  return index < 0 ? TOPIC_PRIORITY.length : index;
}

const PHRASE_TOPICS = [
  "markdown editor", "rich text editor", "image segmentation", "speech to text",
  "feature flag", "feature toggle", "background job", "document extraction",
  "object detection", "full text search", "single sign on", "rate limit",
  "access control", "file upload", "vector database",
];

// GitHub's best-match ranking under-ranks short, high-signal terms such as
// "sam2". A small, reviewed anchor vocabulary improves recall without changing
// how candidates are scored. Keep this list short and domain-level.
const ANCHOR_QUERIES: Record<string, string[]> = {
  auth: ["keycloak", "oidc"],
  authentication: ["keycloak", "oidc"],
  queue: ["bullmq", "celery"],
  job: ["bullmq", "celery"],
  search: ["meilisearch", "typesense"],
  payment: ["hyperswitch", "killbill"],
  billing: ["hyperswitch", "killbill"],
  editor: ["tiptap", "prosemirror"],
  markdown: ["tiptap", "prosemirror"],
  vector: ["qdrant", "milvus"],
  embedding: ["qdrant", "milvus"],
  rag: ["langchain", "llamaindex"],
  ocr: ["docling", "unstructured"],
  document: ["docling", "unstructured"],
  segmentation: ["sam2", "ultralytics"],
  detection: ["ultralytics", "detectron2"],
  speech: ["whisper", "vosk"],
  transcription: ["whisper", "vosk"],
  flag: ["unleash", "growthbook"],
  feature: ["unleash", "growthbook"],
  monitoring: ["prometheus", "grafana"],
  observability: ["prometheus", "grafana"],
  cms: ["strapi", "directus"],
  realtime: ["yjs", "automerge"],
  collaboration: ["yjs", "automerge"],
};

function buildAnchorQueries(idea: CollectorContext["idea"], base: string): string[] {
  const anchors = new Set<string>();
  for (const term of idea.terms) {
    for (const anchor of ANCHOR_QUERIES[term.token] ?? []) anchors.add(anchor);
  }
  return [...anchors].slice(0, 2).map((anchor) => `${anchor} in:name,description ${base}`);
}

export function buildSearchQueries(idea: CollectorContext["idea"], options: {
  minStars: number;
  maxAgeDays: number;
}, now: Date): { queries: string[]; anchors: Set<string> } {
  const since = daysAgoDate(options.maxAgeDays, now);
  const base = `stars:>=${options.minStars} pushed:>=${since} archived:false`;
  const primary = idea.terms.filter((term) => term.weight >= 3).map((term) => term.token);
  const terms = (primary.length > 0 ? primary : idea.keywords).slice(0, 4);
  if (terms.length === 0) {
    return { queries: [`${idea.raw} in:name,description ${base}`], anchors: new Set() };
  }

  const topicCandidates = [...new Set([...primary, ...idea.terms.map((term) => term.token)])]
    .filter((term) => TOPIC_PRIORITY.includes(term))
    .sort((a, b) => topicRank(a) - topicRank(b))
    .slice(0, 4);

  // Keep the narrow query for precision and add an expanded query for recall.
  // GitHub rejects more than five AND/OR/NOT operators, so the expansion is
  // capped at six terms. Specific terms get their synonyms first.
  const expandedTerms = [...terms];
  const bySpecificity = [...terms].sort((a, b) => b.length - a.length);
  for (const term of bySpecificity) {
    for (const synonym of synonymsFor(term).map(normalizeToken)) {
      if (expandedTerms.length >= 6) break;
      if (synonym.length >= 3 && !expandedTerms.includes(synonym)) expandedTerms.push(synonym);
    }
    if (expandedTerms.length >= 6) break;
  }
  const queries = [
    `(${terms.join(" OR ")}) in:name,description ${base}`,
    `(${expandedTerms.join(" OR ")}) in:name,description ${base}`,
  ];
  for (const topic of topicCandidates) {
    queries.push(`topic:${topic} ${base}`);
  }
  // Anchors come before phrase topics: they are high-signal recall probes, and
  // GitHub's search rate limit makes the final cap a real constraint.
  const anchorQueries = buildAnchorQueries(idea, base);
  queries.push(...anchorQueries);
  const phraseTopics = PHRASE_TOPICS.filter((phrase) => idea.normalized.includes(phrase)).slice(0, 2);
  for (const phrase of phraseTopics) {
    queries.push(`topic:${phrase.replace(/\s+/g, "-")} ${base}`);
  }
  return {
    queries: [...new Set(queries)].slice(0, 12),
    anchors: new Set(anchorQueries),
  };
}

function metadataHits(repo: GhRepo, idea: CollectorContext["idea"]): number {
  const tokens = new Set(
    tokenize(`${repo.full_name.replace(/[/_.-]+/g, " ")} ${repo.description ?? ""} ${(repo.topics ?? []).join(" ")}`)
  );
  return idea.terms.filter((term) => matchesTerm(tokens, term.token)).length;
}


function parseManifest(path: string, content: string): { name?: string; ecosystem?: string; private?: boolean } {
  const base = path.split("/").pop()?.toLowerCase() ?? "";
  try {
    if (base === "package.json") {
      const parsed = JSON.parse(content) as { name?: string; private?: boolean };
      return { name: parsed.name, ecosystem: "npm", private: Boolean(parsed.private) };
    }
  } catch {
    return {};
  }
  if (base === "pyproject.toml") {
    const match = /^\s*name\s*=\s*["']([^"']+)["']/m.exec(content);
    return { name: match?.[1], ecosystem: "pypi" };
  }
  if (base === "setup.py" || base === "setup.cfg") {
    const match = /^\s*name\s*=\s*["']([^"']+)["']/m.exec(content);
    return { name: match?.[1], ecosystem: "pypi" };
  }
  if (base === "cargo.toml") {
    const match = /^\s*name\s*=\s*["']([^"']+)["']/m.exec(content);
    return { name: match?.[1], ecosystem: "cargo" };
  }
  return {};
}

function pathDepth(path: string): number {
  return path.split("/").length;
}

function baseCandidate(repo: GhRepo): Candidate {
  const licenseRaw = repo.license?.spdx_id ?? repo.license?.name ?? undefined;
  const license = licenseRaw && licenseRaw !== "NOASSERTION" ? licenseRaw : undefined;
  const facts: EvidenceFact[] = [];
  if (repo.pushed_at) facts.push({ kind: "activity", detail: `Last push: ${repo.pushed_at.slice(0, 10)}.` });
  facts.push({ kind: "adoption", detail: `${repo.stargazers_count} stars, ${repo.forks_count} forks.` });
  if (repo.archived) facts.push({ kind: "risk", detail: "Repository is archived." });
  if (license) facts.push({ kind: "license", detail: license });

  return {
    id: `github:${repo.full_name.toLowerCase()}`,
    platform: "github",
    sourceType: "repository",
    name: repo.full_name,
    url: repo.html_url,
    description: repo.description ?? "",
    homepage: repo.homepage ?? undefined,
    repoUrl: repo.html_url,
    language: repo.language ?? undefined,
    license,
    licenseClass: licenseClassOf(license),
    topics: repo.topics ?? [],
    createdAt: repo.created_at ?? undefined,
    updatedAt: repo.pushed_at ?? undefined,
    metrics: {
      stars: repo.stargazers_count,
      forks: repo.forks_count,
      openIssues: repo.open_issues_count,
    },
    manifestFiles: [],
    keyFiles: [],
    signals: {
      hasManifest: false,
      hasTests: false,
      hasCI: false,
      hasDocs: false,
      hasReleases: false,
      hasExamples: false,
      isMonorepo: false,
      isArchived: Boolean(repo.archived),
      isNoise: isNoiseCandidate(repo.full_name, repo.description ?? ""),
      packageEcosystems: [],
    },
    facts,
  };
}

export async function inspectRepo(repo: GhRepo, ctx: CollectorContext): Promise<Candidate> {
  const { http, idea, githubToken } = ctx;
  const headers = ghHeaders(githubToken);
  const candidate = baseCandidate(repo);
  const fullName = repo.full_name;

  const detail = await optionalJson<GhRepoDetail>(
    http,
    `https://api.github.com/repos/${fullName}`,
    headers,
    INSPECT_TTL
  );
  if (detail) {
    candidate.topics = detail.topics ?? candidate.topics;
    candidate.homepage = detail.homepage ?? candidate.homepage;
    candidate.signals.isArchived = Boolean(detail.archived);
    candidate.metrics.openIssues = detail.open_issues_count ?? candidate.metrics.openIssues;
    const licenseRaw = detail.license?.spdx_id ?? detail.license?.name ?? undefined;
    if (licenseRaw && licenseRaw !== "NOASSERTION") {
      candidate.license = licenseRaw;
      candidate.licenseClass = licenseClassOf(licenseRaw);
    }
  }

  const branch = detail?.default_branch ?? repo.default_branch ?? "main";
  const tree = await optionalJson<GhTree>(
    http,
    `https://api.github.com/repos/${fullName}/git/trees/${encodeURIComponent(branch)}?recursive=1`,
    headers,
    INSPECT_TTL
  );

  const files = (tree?.tree ?? []).filter((entry) => entry.type === "blob");
  const paths = files.map((entry) => entry.path);
  candidate.signals.treeFileCount = files.length;
  candidate.signals.hasTests = paths.some(isTestPath);
  candidate.signals.hasCI = paths.some(isCiPath);
  candidate.signals.hasDocs = paths.some(isDocsPath);
  candidate.signals.hasExamples = /(?:^|\/)(?:examples?|samples?|demo)\//i.test(paths.join("\n"));
  candidate.signals.isMonorepo =
    paths.some((path) => /(?:^|\/)(?:pnpm-workspace\.yaml|lerna\.json|turbo\.json|nx\.json)$/i.test(path)) ||
    (paths.some((path) => /^packages\/[^/]+\//.test(path)) && paths.some((path) => /^apps\/[^/]+\//.test(path)));

  const readmeResponse = await http.get(`https://api.github.com/repos/${fullName}/readme`, {
    headers: { ...headers, accept: "application/vnd.github.raw+json" },
    acceptStatuses: [404],
    cacheTtlMs: INSPECT_TTL,
  });
  if (readmeResponse.status !== 404) {
    candidate.readmeExcerpt = truncate(readmeResponse.body, 20_000);
    candidate.readmeLength = readmeResponse.body.length;
    candidate.signals.hasDocs = candidate.signals.hasDocs || readmeResponse.body.length > 1_500;
  }

  const releases = await optionalJson<GhRelease[]>(
    http,
    `https://api.github.com/repos/${fullName}/releases?per_page=10`,
    headers,
    INSPECT_TTL
  );
  if (Array.isArray(releases)) {
    const realReleases = releases.filter((release) => !release.draft);
    candidate.signals.hasReleases = realReleases.length > 0;
    candidate.metrics.releaseCount = realReleases.length;
    candidate.latestReleaseAt =
      newestDate(...realReleases.map((release) => release.published_at ?? release.created_at ?? undefined)) ??
      undefined;
    candidate.latestVersion = realReleases[0]?.tag_name;
  }

  const manifestPaths = paths
    .filter((path) => /(?:^|\/)(?:package\.json|pyproject\.toml|setup\.py|setup\.cfg|cargo\.toml)$/i.test(path))
    .filter((path) => pathDepth(path) <= 3)
    .filter(
      (path) =>
        !/(?:^|\/)(?:\.github|examples?|samples?|demo|docs?|documentation|tests?|fixtures?|scripts?|benchmarks?)\//i.test(
          path
        )
    )
    .sort((a, b) => pathDepth(a) - pathDepth(b) || a.localeCompare(b))
    .slice(0, 2);
  const ecosystems = new Set<string>();
  for (const path of manifestPaths) {
    const content = await fetchRaw(http, fullName, branch, path, 20_000);
    if (!content) continue;
    candidate.manifestFiles.push(path);
    const parsed = parseManifest(path, content);
    if (parsed.ecosystem) ecosystems.add(parsed.ecosystem);
    if (
      parsed.name &&
      !parsed.private &&
      (parsed.ecosystem === "npm" || parsed.ecosystem === "pypi") &&
      !candidate.signals.publishedPackage
    ) {
      candidate.signals.publishedPackage = parsed.name;
    }
  }
  candidate.signals.hasManifest = candidate.manifestFiles.length > 0;
  candidate.signals.packageEcosystems = [...ecosystems];

  if (tree?.truncated) {
    candidate.facts.push({
      kind: "structure",
      detail: "GitHub truncated the recursive tree; file counts and path checks are lower bounds.",
    });
  }

  const keyPaths = pickKeyFiles(
    files
      .filter((entry) => (entry.size ?? 0) > 0 && (entry.size ?? 0) <= 200_000)
      .map((entry) => entry.path),
    idea.keywords,
    3
  );
  for (const path of keyPaths) {
    const content = await fetchRaw(http, fullName, branch, path, 12_000);
    if (!content) continue;
    const matchedTerms = matchedTermsInCode(content, idea.terms.map((term) => term.token));
    candidate.keyFiles.push({
      path,
      matchedTerms,
      excerpt: excerptAround(content, matchedTerms.length > 0 ? matchedTerms : idea.keywords),
    });
  }

  candidate.facts.push({
    kind: "structure",
    detail: `Source tree: ${files.length} files${tree?.truncated ? " (truncated)" : ""}; manifests: ${
      candidate.manifestFiles.join(", ") || "none"
    }.`,
  });
  candidate.facts.push({
    kind: "quality",
    detail: `tests=${candidate.signals.hasTests}, ci=${candidate.signals.hasCI}, docs=${candidate.signals.hasDocs}, examples=${candidate.signals.hasExamples}.`,
  });
  if (candidate.latestVersion) {
    candidate.facts.push({
      kind: "release",
      detail: `Latest release ${candidate.latestVersion} (${candidate.latestReleaseAt?.slice(0, 10) ?? "unknown date"}).`,
    });
  }
  if (candidate.signals.publishedPackage) {
    candidate.facts.push({
      kind: "package",
      detail: `Declares package "${candidate.signals.publishedPackage}" (${candidate.signals.packageEcosystems.join(", ") || "unknown ecosystem"}).`,
    });
  }

  return candidate;
}

export async function collectGitHub(ctx: CollectorContext, now: Date = new Date()): Promise<CollectResult> {
  const started = Date.now();
  const { http, idea, githubToken } = ctx;
  const headers = ghHeaders(githubToken);
  const searchPlan = buildSearchQueries(idea, ctx, now);
  const queries = searchPlan.queries;
  const repos = new Map<string, GhRepo>();
  const anchored = new Set<string>();

  const failures: string[] = [];
  for (const query of queries) {
    try {
      const url = new URL("https://api.github.com/search/repositories");
      url.searchParams.set("q", query);
      url.searchParams.set("per_page", "30");
      const response = await http.get(url.toString(), { headers, cacheTtlMs: SEARCH_TTL });
      const data = JSON.parse(response.body) as GhSearchResponse;
      const isAnchorQuery = searchPlan.anchors.has(query);
      for (const [index, repo] of (data.items ?? []).entries()) {
        repos.set(repo.full_name.toLowerCase(), repo);
        // Only the top results of an anchor probe are guaranteed a slot;
        // otherwise the whole anchor result page becomes "anchored" and the
        // guarantee is swallowed by coverage ranking again.
        if (isAnchorQuery && index === 0) anchored.add(repo.full_name.toLowerCase());
      }
      // Run the whole query plan. Stopping after the first broad query skews
      // retrieval toward high-star general-purpose repositories.
    } catch (error) {
      failures.push(`${query}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  if (repos.size === 0) {
    return {
      platform: "github",
      status: "error",
      candidates: [],
      message: failures.join(" | ") || "No GitHub search query succeeded.",
      durationMs: Date.now() - started,
    };
  }

  const scored = [...repos.values()]
    .filter((repo) => metadataHits(repo, idea) >= 1)
    .filter((repo) => !isNoiseCandidate(repo.full_name, repo.description ?? ""))
    .map((repo) => ({
      repo,
      coverage: metadataCoverage(idea, repo.full_name, repo.description ?? "", repo.topics ?? []),
    }))
    .sort((a, b) => b.coverage - a.coverage || b.repo.stargazers_count - a.repo.stargazers_count);

  // Anchor probes are high-signal recall queries. Guarantee up to two of their
  // results a comparison slot, then fill the rest by coverage. Without this,
  // repositories with sparse metadata (e.g. facebookresearch/sam2) are ranked
  // out before source inspection can verify them.
  const anchorPicks = scored
    .filter((entry) => anchored.has(entry.repo.full_name.toLowerCase()))
    .slice(0, 2);
  const anchorIds = new Set(anchorPicks.map((entry) => entry.repo.full_name.toLowerCase()));
  const ranked = [
    ...anchorPicks.map((entry) => entry.repo),
    ...scored.filter((entry) => !anchorIds.has(entry.repo.full_name.toLowerCase())).map((entry) => entry.repo),
  ].slice(0, ctx.limit);
  const inspectCount = githubToken
    ? Math.min(ctx.inspectLimit, ranked.length)
    : Math.min(2, ranked.length);

  const candidates = await mapLimit(ranked, 3, async (repo, index) => {
    if (index >= inspectCount) return baseCandidate(repo);
    try {
      return await inspectRepo(repo, ctx);
    } catch (error) {
      const fallback = baseCandidate(repo);
      fallback.facts.push({
        kind: "inspection_error",
        detail: `Source inspection failed: ${error instanceof Error ? error.message : String(error)}`,
      });
      return fallback;
    }
  });

  return {
    platform: "github",
    status: "ok",
    candidates,
    message: `queries=${queries.length}, candidates=${candidates.length}, inspected=${inspectCount}${
      failures.length > 0 ? `, failed_queries=${failures.length}` : ""
    }`,
    queries,
    durationMs: Date.now() - started,
  };
}
