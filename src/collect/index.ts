import type { AuditOptions, AuditSnapshot, Candidate, IdeaSpec, Platform, PlatformStatus } from "../types.js";
import { auditSnapshotSchema } from "../types.js";
import type { HttpClient } from "../http/client.js";
import type { Logger } from "../util/logger.js";
import { TOOL_VERSION } from "../core/options.js";
import { collectGitHub } from "./github.js";
import { collectHuggingFace, collectRoboflow } from "./huggingface.js";
import { collectNpm, fetchNpmCandidate } from "./npm.js";
import { collectPyPi, fetchPyPiCandidate } from "./pypi.js";
import { mergeCandidateList, mergePackageIntoRepository } from "./merge.js";
import type { CollectResult, CollectorContext } from "./types.js";

const PLATFORM_MAP: Record<IdeaSpec["type"], Platform[]> = {
  software: ["github", "npm", "pypi"],
  ai: ["github", "huggingface", "roboflow"],
  mixed: ["github", "npm", "pypi", "huggingface", "roboflow"],
};

export interface BuildSnapshotInput {
  idea: IdeaSpec;
  options: AuditOptions;
  http: HttpClient;
  logger: Logger;
  githubToken?: string;
  roboflowKey?: string;
  now?: Date;
}

function skipped(platform: Platform, message: string): CollectResult {
  return { platform, status: "skipped", candidates: [], message, durationMs: 0 };
}

async function enrichRegistryData(candidates: Candidate[], ctx: CollectorContext): Promise<Candidate[]> {
  const output = [...candidates];
  const terms = ctx.idea.terms.map((term) => term.token);

  for (let index = 0; index < output.length; index += 1) {
    const candidate = output[index];
    if (!candidate || candidate.sourceType !== "repository" || !candidate.signals.publishedPackage) continue;
    if (candidate.metrics.downloadsLastMonth !== undefined) continue;
    const name = candidate.signals.publishedPackage;

    try {
      if (candidate.signals.packageEcosystems.includes("npm")) {
        const pkg = await fetchNpmCandidate(ctx.http, name, terms, { inspect: false });
        if (pkg) {
          output[index] = mergePackageIntoRepository(candidate, pkg);
          continue;
        }
      }
      if (candidate.signals.packageEcosystems.includes("pypi")) {
        const pkg = await fetchPyPiCandidate(ctx.http, name);
        if (pkg) output[index] = mergePackageIntoRepository(candidate, pkg);
      }
    } catch {
      // Registry enrichment is optional; keep the repository evidence.
    }
  }

  return output;
}

export async function buildSnapshot(input: BuildSnapshotInput): Promise<AuditSnapshot> {
  const { idea, options, http, logger, githubToken, roboflowKey } = input;
  const now = input.now ?? new Date();
  const platforms = PLATFORM_MAP[idea.type];
  const ctx: CollectorContext = {
    idea,
    limit: options.limit,
    minStars: options.minStars,
    maxAgeDays: options.maxAgeDays,
    inspectLimit: options.inspectLimit,
    http,
    logger,
    githubToken,
    roboflowKey,
  };

  logger.step(`Collecting evidence for "${idea.raw}" (${idea.type}, ${platforms.join(" + ")})`);
  const tasks: Array<Promise<CollectResult>> = [collectGitHub(ctx, now)];
  if (platforms.includes("npm")) tasks.push(collectNpm(ctx));
  if (platforms.includes("huggingface")) tasks.push(collectHuggingFace(ctx));
  if (platforms.includes("roboflow")) {
    tasks.push(
      options.roboflow
        ? collectRoboflow(ctx)
        : Promise.resolve(skipped("roboflow", "Roboflow is opt-in; pass --roboflow to enable it."))
    );
  }

  const primaryResults = await Promise.all(tasks);
  for (const result of primaryResults) {
    if (result.status === "ok") {
      logger.step(`${result.platform}: ${result.message ?? `${result.candidates.length} candidates`}`);
    } else if (result.status === "error") {
      logger.warn(`${result.platform} failed: ${result.message ?? "unknown error"}`);
    } else {
      logger.step(`${result.platform} skipped: ${result.message ?? ""}`);
    }
  }

  let candidates = mergeCandidateList(primaryResults.flatMap((result) => result.candidates));

  let pypiResult: CollectResult;
  if (platforms.includes("pypi")) {
    const manifestNames = candidates
      .filter(
        (candidate) =>
          candidate.signals.publishedPackage &&
          candidate.signals.packageEcosystems.includes("pypi")
      )
      .map((candidate) => candidate.signals.publishedPackage as string);
    const names = [...new Set([...options.pypiPackages, ...manifestNames])].slice(0, 10);
    pypiResult = await collectPyPi(ctx, names);
    logger.step(`pypi: ${pypiResult.message ?? `${pypiResult.candidates.length} packages`}`);
    candidates = mergeCandidateList([...candidates, ...pypiResult.candidates]);
  } else {
    pypiResult = skipped("pypi", "PyPI is not part of the AI platform set.");
  }

  candidates = await enrichRegistryData(candidates, ctx);

  const results = [...primaryResults, pypiResult];
  const statusByPlatform = new Map<Platform, CollectResult>();
  for (const result of results) statusByPlatform.set(result.platform, result);

  const platformStatuses: PlatformStatus[] = platforms.map((platform) => {
    const result = statusByPlatform.get(platform);
    if (!result) {
      return { platform, status: "skipped", itemCount: 0, message: "collector not run", durationMs: 0 };
    }
    return {
      platform,
      status: result.status,
      itemCount: result.candidates.length,
      message: result.message,
      durationMs: result.durationMs,
    };
  });

  const notes: string[] = [];
  if (!githubToken) notes.push("github-unauthenticated");
  if (pypiResult.status === "skipped" && pypiResult.message) notes.push(pypiResult.message);
  for (const result of results) {
    if (result.status === "error") notes.push(`${result.platform}: ${result.message ?? "failed"}`);
  }
  if (candidates.length === 0) notes.push("no-candidates");

  const snapshot: AuditSnapshot = {
    schemaVersion: 1,
    toolVersion: TOOL_VERSION,
    generatedAt: now.toISOString(),
    idea,
    options,
    queries: [...new Set(results.flatMap((result) => result.queries ?? []))],
    platforms: platformStatuses,
    candidates,
    notes,
  };

  return auditSnapshotSchema.parse(snapshot);
}
