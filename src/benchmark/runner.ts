import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import type { BenchmarkCase, BenchmarkCaseResult, BenchmarkReport } from "../types.js";
import { benchmarkCaseSchema, benchmarkReportSchema } from "../types.js";
import { auditSnapshot, loadSnapshot } from "../audit.js";
import { TOOL_VERSION } from "../core/options.js";
import { round } from "../util/text.js";
import { NrtwError } from "../util/errors.js";

export interface RunBenchmarkOptions {
  casesDir: string;
  now?: Date;
}

function normalizeName(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

function matchesCanonical(candidateName: string, canonical: string): boolean {
  const candidateFull = normalizeName(candidateName);
  const canonicalFull = normalizeName(canonical);
  if (!candidateFull || !canonicalFull) return false;
  const candidateBase = normalizeName(candidateName.split("/").pop() ?? candidateName);
  const canonicalBase = normalizeName(canonical.split("/").pop() ?? canonical);
  // Exact identity only. Loose substring matching lets any repository that
  // mentions "segment-anything" count as the SAM repository.
  return candidateFull === canonicalFull || candidateBase === canonicalBase;
}

async function loadCase(file: string): Promise<BenchmarkCase> {
  const raw = await readFile(file, "utf8");
  const parsed = benchmarkCaseSchema.safeParse(JSON.parse(raw));
  if (!parsed.success) {
    throw new NrtwError("INVALID_SNAPSHOT", `Benchmark case ${file} is invalid: ${parsed.error.message}`);
  }
  return parsed.data;
}

export async function runBenchmark(options: RunBenchmarkOptions): Promise<BenchmarkReport> {
  const now = options.now ?? new Date();
  const entries = await readdir(options.casesDir);
  const files = entries.filter((entry) => entry.endsWith(".json")).sort();
  if (files.length === 0) {
    throw new NrtwError("IO_ERROR", `No benchmark cases found in ${options.casesDir}`);
  }

  const results: BenchmarkCaseResult[] = [];
  for (const file of files) {
    const casePath = path.join(options.casesDir, file);
    const benchmarkCase = await loadCase(casePath);
    const snapshotPath = path.isAbsolute(benchmarkCase.snapshot)
      ? benchmarkCase.snapshot
      : path.resolve(path.dirname(casePath), benchmarkCase.snapshot);
    const started = Date.now();
    const snapshot = await loadSnapshot(snapshotPath);
    const report = auditSnapshot(snapshot, now);
    const durationMs = Date.now() - started;

    const top3 = report.leaderboard.slice(0, 3);
    const top1 = report.primary;
    const matchedAcceptable = benchmarkCase.acceptableCandidates.filter((acceptable) =>
      top3.some((candidate) => matchesCanonical(candidate.candidate.name, acceptable))
    );
    const top1Acceptable = Boolean(
      top1 &&
        benchmarkCase.acceptableCandidates.some((acceptable) =>
          matchesCanonical(top1.candidate.name, acceptable)
        )
    );
    const primaryName = top1?.candidate.name;
    const primaryExpected = benchmarkCase.expectedPrimary
      ? Boolean(primaryName && matchesCanonical(primaryName, benchmarkCase.expectedPrimary))
      : undefined;

    results.push({
      id: benchmarkCase.id,
      idea: benchmarkCase.idea,
      expectedVerdict: benchmarkCase.expectedVerdict,
      actualVerdict: report.verdict,
      verdictCorrect: report.verdict === benchmarkCase.expectedVerdict,
      acceptableCount: benchmarkCase.acceptableCandidates.length,
      top1Acceptable,
      hitAt3: matchedAcceptable.length > 0,
      matchedAcceptable,
      primaryName,
      primaryExpected,
      confidence: report.confidence.level,
      durationMs,
    });
  }

  const withAcceptable = results.filter((result) => result.acceptableCount > 0);
  const retrievalCaseCount = withAcceptable.length;

  const verdictAccuracy = round(
    results.filter((result) => result.verdictCorrect).length / results.length,
    3
  );
  const top1AcceptableRate = round(
    withAcceptable.length > 0
      ? withAcceptable.filter((result) => result.top1Acceptable).length / withAcceptable.length
      : 0,
    3
  );
  const hitAt3Rate = round(
    withAcceptable.length > 0
      ? withAcceptable.filter((result) => result.hitAt3).length / withAcceptable.length
      : 0,
    3
  );
  const abstentionRate = round(
    results.filter((result) => result.actualVerdict === "insufficient_evidence").length / results.length,
    3
  );
  const averageDurationMs = Math.round(
    results.reduce((sum, result) => sum + result.durationMs, 0) / results.length
  );

  return benchmarkReportSchema.parse({
    schemaVersion: 1,
    toolVersion: TOOL_VERSION,
    generatedAt: now.toISOString(),
    caseCount: results.length,
    retrievalCaseCount,
    verdictAccuracy,
    top1AcceptableRate,
    hitAt3Rate,
    abstentionRate,
    averageDurationMs,
    results,
  });
}

export function benchmarkToMarkdown(report: BenchmarkReport): string {
  const lines: string[] = [];
  lines.push("# nrtw benchmark");
  lines.push("");
  lines.push(
    `${report.caseCount} labeled cases · verdict accuracy **${(report.verdictAccuracy * 100).toFixed(1)}%** · top-1 acceptable **${(report.top1AcceptableRate * 100).toFixed(1)}%** · hit@3 **${(report.hitAt3Rate * 100).toFixed(1)}%** · abstention ${(report.abstentionRate * 100).toFixed(1)}% · avg ${report.averageDurationMs}ms`
  );
  lines.push("");
  lines.push("| Case | Expected | Actual | Verdict | Top-1 acceptable | Hit@3 | Matched |");
  lines.push("| --- | --- | --- | --- | --- | --- | --- |");
  for (const result of report.results) {
    lines.push(
      `| ${result.id} | ${result.expectedVerdict} | ${result.actualVerdict} | ${result.verdictCorrect ? "✓" : "✗"} | ${
        result.top1Acceptable ? "✓" : "✗"
      } | ${result.hitAt3 ? "✓" : "✗"} | ${result.matchedAcceptable.join(", ") || "—"} |`
    );
  }
  lines.push("");
  return lines.join("\n");
}
