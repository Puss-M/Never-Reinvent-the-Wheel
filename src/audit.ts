import path from "node:path";
import { readFile } from "node:fs/promises";
import type { AuditOptions, AuditReport, AuditSnapshot, IdeaType } from "./types.js";
import { auditReportSchema, auditSnapshotSchema } from "./types.js";
import { parseIdea } from "./core/idea.js";
import { DEFAULT_CACHE_TTL_MS, TOOL_VERSION, normalizeAuditOptions } from "./core/options.js";
import { HttpClient } from "./http/client.js";
import { buildSnapshot } from "./collect/index.js";
import { decide } from "./decide.js";
import { Logger } from "./util/logger.js";
import { NrtwError } from "./util/errors.js";

export interface RunAuditInput {
  idea: string;
  type?: IdeaType | "auto";
  options?: Partial<AuditOptions>;
  githubToken?: string;
  roboflowKey?: string;
  cacheDir?: string;
  cacheTtlMs?: number;
  noCache?: boolean;
  logger?: Logger;
  now?: Date;
}

export interface RunAuditResult {
  report: AuditReport;
  snapshot: AuditSnapshot;
}

export function createHttpClient(input: {
  cacheDir?: string;
  cacheTtlMs?: number;
  noCache?: boolean;
  logger?: Logger;
  fetchImpl?: typeof fetch;
} = {}): HttpClient {
  return new HttpClient({
    cacheDir: input.cacheDir ?? process.env.NRTW_CACHE_DIR ?? path.join(process.cwd(), ".nrtw-cache"),
    cacheTtlMs: input.cacheTtlMs ?? DEFAULT_CACHE_TTL_MS,
    noCache: input.noCache,
    userAgent: `nrtw/${TOOL_VERSION}`,
    logger: input.logger,
    fetchImpl: input.fetchImpl,
  });
}

export async function runAudit(input: RunAuditInput): Promise<RunAuditResult> {
  const logger = input.logger ?? new Logger();
  const now = input.now ?? new Date();
  const idea = parseIdea(input.idea, { type: input.type });
  const options = normalizeAuditOptions({ ...input.options, type: input.type }, idea.type);
  const http = createHttpClient({
    cacheDir: input.cacheDir,
    cacheTtlMs: input.cacheTtlMs,
    noCache: input.noCache,
    logger,
  });

  const snapshot = await buildSnapshot({
    idea,
    options,
    http,
    logger,
    githubToken: input.githubToken ?? process.env.GITHUB_TOKEN,
    roboflowKey: input.roboflowKey ?? process.env.ROBOFLOW_API_KEY,
    now,
  });

  const report = auditReportSchema.parse(decide(snapshot, now));
  return { report, snapshot };
}

export async function loadSnapshot(file: string): Promise<AuditSnapshot> {
  let raw: string;
  try {
    raw = await readFile(file, "utf8");
  } catch (error) {
    throw new NrtwError("IO_ERROR", `Cannot read snapshot ${file}: ${(error as Error).message}`);
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new NrtwError("INVALID_SNAPSHOT", `Snapshot ${file} is not valid JSON.`);
  }
  const result = auditSnapshotSchema.safeParse(parsed);
  if (!result.success) {
    throw new NrtwError("INVALID_SNAPSHOT", `Snapshot ${file} failed validation: ${result.error.message}`);
  }
  return result.data;
}

export function auditSnapshot(snapshot: AuditSnapshot, now: Date = new Date(snapshot.generatedAt)): AuditReport {
  if (!Number.isFinite(now.getTime())) {
    throw new NrtwError("INVALID_SNAPSHOT", "Snapshot generatedAt must be a valid timestamp.");
  }
  return auditReportSchema.parse(decide(snapshot, now));
}
