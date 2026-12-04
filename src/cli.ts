#!/usr/bin/env node
import { realpathSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { AuditReport, AuditSnapshot, BenchmarkReport, IdeaType } from "./types.js";
import { IDEA_TYPES } from "./types.js";
import { auditSnapshot, createHttpClient, loadSnapshot, runAudit } from "./audit.js";
import { TOOL_VERSION } from "./core/options.js";
import { Logger } from "./util/logger.js";
import { NrtwError } from "./util/errors.js";
import { slugify } from "./util/text.js";
import { reportToMarkdown, formatConsoleSummary } from "./report/markdown.js";
import { runBenchmark, benchmarkToMarkdown } from "./benchmark/runner.js";
import { reportJsonSchema, snapshotJsonSchema } from "./schema.js";

type FlagValue = string | boolean;

interface ParsedArgs {
  flags: Record<string, FlagValue>;
  positionals: string[];
}

const BOOLEAN_FLAGS = new Set([
  "help", "version", "json", "quiet", "roboflow", "offline", "snapshot", "no-color",
]);

function parseArgs(argv: string[]): ParsedArgs {
  const flags: Record<string, FlagValue> = {};
  const positionals: string[] = [];

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === undefined) continue;
    if (!arg.startsWith("--")) {
      positionals.push(arg);
      continue;
    }
    const body = arg.slice(2);
    const equalsIndex = body.indexOf("=");
    const inlineValue = equalsIndex >= 0 ? body.slice(equalsIndex + 1) : undefined;
    const rawKey = equalsIndex >= 0 ? body.slice(0, equalsIndex) : body;

    if (rawKey.startsWith("no-")) {
      flags[rawKey.slice(3)] = false;
      continue;
    }
    if (BOOLEAN_FLAGS.has(rawKey)) {
      flags[rawKey] = true;
      continue;
    }
    if (inlineValue !== undefined) {
      flags[rawKey] = inlineValue;
      continue;
    }
    const next = argv[index + 1];
    if (next !== undefined && !next.startsWith("--")) {
      flags[rawKey] = next;
      index += 1;
    } else {
      flags[rawKey] = true;
    }
  }
  return { flags, positionals };
}

function stringFlag(flags: Record<string, FlagValue>, key: string): string | undefined {
  const value = flags[key];
  return typeof value === "string" ? value : undefined;
}

function numberFlag(flags: Record<string, FlagValue>, key: string, fallback: number): number {
  const raw = stringFlag(flags, key);
  if (raw === undefined) return fallback;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function boolFlag(flags: Record<string, FlagValue>, key: string): boolean {
  return flags[key] === true;
}

function typeFlag(flags: Record<string, FlagValue>): IdeaType | "auto" {
  const value = stringFlag(flags, "type");
  if (!value || value === "auto") return "auto";
  if ((IDEA_TYPES as readonly string[]).includes(value)) return value as IdeaType;
  throw new NrtwError("INVALID_ARGUMENT", `--type must be one of: auto, ${IDEA_TYPES.join(", ")}`);
}

function helpText(): string {
  return `nrtw ${TOOL_VERSION} — deterministic build-vs-buy auditor

Usage:
  nrtw audit "<idea>" [options]        Run a GitHub-first audit and print a report
  nrtw search "<idea>" [options]       Collect candidates without scoring (debugging)
  nrtw benchmark [options]             Run the labeled decision benchmark
  nrtw doctor                          Check tokens, network, and cache
  nrtw schema [options]                Emit JSON Schema for reports and snapshots

Audit options:
  --type <auto|software|ai|mixed>      Override inferred idea type
  --limit <n>                          Candidates to keep per platform (default 8)
  --min-stars <n>                      GitHub minimum stars (default 50)
  --max-age-days <n>                   Ignore repos not pushed in N days (default 730)
  --inspect-limit <n>                  Repos to inspect deeply (default 8)
  --pypi <a,b>                         Exact PyPI package names to validate
  --roboflow                           Enable Roboflow Universe (needs ROBOFLOW_API_KEY)
  --format <md|json|both>              Output format (default md)
  --out <path>                         Write report(s) to a file or directory
  --record <path>                      Save the evidence snapshot as JSON
  --replay <path>                      Score a recorded snapshot without network access
  --no-cache                           Bypass the HTTP cache
  --quiet                              Suppress progress output

Environment:
  GITHUB_TOKEN        Raises the GitHub limit from 60/hr to 5000/hr and enables deeper inspection
  ROBOFLOW_API_KEY    Enables the optional Roboflow Universe collector
  NRTW_CACHE_DIR      Cache directory (default ./.nrtw-cache)
  NO_COLOR            Disable ANSI colors

Examples:
  export GITHUB_TOKEN=$(gh auth token)
  nrtw audit "self-hosted authentication with OAuth, SSO and RBAC" --type software
  nrtw audit "document extraction with OCR" --type ai --format both --out reports/
  nrtw audit --replay benchmark/snapshots/auth.json --format json
`;
}

function resolveOutputs(out: string, format: "md" | "json" | "both", slug: string, date: string): {
  md?: string;
  json?: string;
} {
  const explicitExtension = /\.(md|json)$/i.test(out);
  const directory = /[\\/]$/.test(out);

  if (format === "both") {
    // `--out reports/auth` is a basename; `--out reports/` is a directory.
    const base = explicitExtension
      ? out.replace(/\.(md|json)$/i, "")
      : directory
        ? path.join(out, `${slug}-${date}`)
        : out;
    return { md: `${base}.md`, json: `${base}.json` };
  }

  if (explicitExtension) {
    return { [format]: out.replace(/\.(md|json)$/i, `.${format}`) };
  }
  if (directory) {
    return { [format]: path.join(out, `${slug}-${date}.${format}`) };
  }
  return { [format]: `${out}.${format}` };
}

async function writeText(file: string, content: string): Promise<void> {
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, content, "utf8");
}

async function commandAudit(args: string[], logger: Logger): Promise<number> {
  const { flags, positionals } = parseArgs(args);
  if (boolFlag(flags, "help")) {
    process.stdout.write(helpText());
    return 0;
  }

  const formatValue = stringFlag(flags, "format") ?? "md";
  if (!["md", "json", "both"].includes(formatValue)) {
    throw new NrtwError("INVALID_ARGUMENT", "--format must be md, json, or both.");
  }
  const format = formatValue as "md" | "json" | "both";
  const out = stringFlag(flags, "out");
  if (format === "both" && !out) {
    throw new NrtwError("INVALID_ARGUMENT", "--format both requires --out so the Markdown and JSON files do not collide.");
  }

  const replay = stringFlag(flags, "replay");
  const now = new Date();
  let report: AuditReport;
  let snapshot: AuditSnapshot;

  if (replay) {
    logger.step(`Replaying snapshot ${replay}`);
    snapshot = await loadSnapshot(replay);
    report = auditSnapshot(snapshot, now);
  } else {
    const idea = positionals.join(" ").trim();
    if (!idea) {
      throw new NrtwError("INVALID_ARGUMENT", 'Missing idea. Example: nrtw audit "self-hosted auth with SSO"');
    }
    const pypiFlag = stringFlag(flags, "pypi");
    const result = await runAudit({
      idea,
      type: typeFlag(flags),
      options: {
        limit: numberFlag(flags, "limit", 8),
        minStars: numberFlag(flags, "min-stars", 50),
        maxAgeDays: numberFlag(flags, "max-age-days", 730),
        inspectLimit: numberFlag(flags, "inspect-limit", 8),
        pypiPackages: pypiFlag ? pypiFlag.split(",").map((value) => value.trim()).filter(Boolean) : [],
        roboflow: boolFlag(flags, "roboflow"),
      },
      cacheDir: process.env.NRTW_CACHE_DIR,
      noCache: flags.cache === false,
      logger,
      now,
    });
    report = result.report;
    snapshot = result.snapshot;
  }

  const recordPath = stringFlag(flags, "record");
  if (recordPath) {
    await writeText(recordPath, `${JSON.stringify(snapshot, null, 2)}\n`);
    logger.success(`Snapshot written to ${recordPath}`);
  }

  const markdown = reportToMarkdown(report);
  const json = `${JSON.stringify(report, null, 2)}\n`;
  const slug = slugify(report.idea.raw);
  const date = report.generatedAt.slice(0, 10);

  if (out) {
    const outputs = resolveOutputs(out, format, slug, date);
    if (outputs.md) {
      await writeText(outputs.md, `${markdown}\n`);
      logger.success(`Markdown report: ${outputs.md}`);
    }
    if (outputs.json) {
      await writeText(outputs.json, json);
      logger.success(`JSON report: ${outputs.json}`);
    }
  } else {
    process.stdout.write(format === "json" ? json : `${markdown}\n`);
  }

  if (!boolFlag(flags, "quiet")) {
    process.stderr.write(`\n${formatConsoleSummary(report)}\n`);
  }
  return 0;
}

async function commandSearch(args: string[], logger: Logger): Promise<number> {
  const { flags, positionals } = parseArgs(args);
  if (boolFlag(flags, "help")) {
    process.stdout.write(helpText());
    return 0;
  }
  const idea = positionals.join(" ").trim();
  if (!idea) {
    throw new NrtwError("INVALID_ARGUMENT", "Missing idea for search.");
  }
  const result = await runAudit({
    idea,
    type: typeFlag(flags),
    options: {
      limit: numberFlag(flags, "limit", 8),
      minStars: numberFlag(flags, "min-stars", 50),
      maxAgeDays: numberFlag(flags, "max-age-days", 730),
      inspectLimit: numberFlag(flags, "inspect-limit", 8),
      pypiPackages: [],
      roboflow: boolFlag(flags, "roboflow"),
    },
    noCache: flags.cache === false,
    logger,
  });

  if (boolFlag(flags, "json")) {
    process.stdout.write(`${JSON.stringify(result.snapshot.candidates, null, 2)}\n`);
    return 0;
  }
  process.stdout.write(`${"platform".padEnd(10)} ${"name".padEnd(44)} ${"signals".padEnd(18)} metrics\n`);
  for (const candidate of result.snapshot.candidates) {
    const signals = [
      candidate.signals.hasManifest ? "manifest" : "",
      candidate.signals.hasTests ? "tests" : "",
      candidate.signals.hasCI ? "ci" : "",
      candidate.signals.hasReleases ? "releases" : "",
    ].filter(Boolean).join(",") || "—";
    const metrics = candidate.metrics.stars !== undefined
      ? `${candidate.metrics.stars}★`
      : candidate.metrics.downloadsLastMonth !== undefined
        ? `${candidate.metrics.downloadsLastMonth} dl/mo`
        : candidate.metrics.likes !== undefined
          ? `${candidate.metrics.likes} likes`
          : "—";
    process.stdout.write(
      `${candidate.platform.padEnd(10)} ${candidate.name.slice(0, 44).padEnd(44)} ${signals.padEnd(18)} ${metrics}\n`
    );
  }
  return 0;
}

async function commandBenchmark(args: string[]): Promise<number> {
  const { flags } = parseArgs(args);
  if (boolFlag(flags, "help")) {
    process.stdout.write(helpText());
    return 0;
  }
  const casesDir = stringFlag(flags, "cases") ?? path.join(process.cwd(), "benchmark", "cases");
  const report: BenchmarkReport = await runBenchmark({ casesDir, now: new Date() });
  const minAccuracy = numberFlag(flags, "min-accuracy", 0.8);
  const minHitRate = numberFlag(flags, "min-hit-rate", 0.8);

  if (boolFlag(flags, "json")) {
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  } else {
    process.stdout.write(`${benchmarkToMarkdown(report)}\n`);
  }

  const out = stringFlag(flags, "out");
  if (out) {
    await writeText(out, `${JSON.stringify(report, null, 2)}\n`);
    process.stderr.write(`Benchmark JSON written to ${out}\n`);
  }

  if (report.verdictAccuracy < minAccuracy) {
    process.stderr.write(
      `Benchmark gate failed: verdict accuracy ${report.verdictAccuracy} < ${minAccuracy}\n`
    );
    return 1;
  }
  if (report.hitAt3Rate < minHitRate) {
    process.stderr.write(`Benchmark gate failed: hit@3 ${report.hitAt3Rate} < ${minHitRate}\n`);
    return 1;
  }
  return 0;
}

async function commandDoctor(args: string[]): Promise<number> {
  const { flags } = parseArgs(args);
  if (boolFlag(flags, "help")) {
    process.stdout.write(helpText());
    return 0;
  }
  const quiet = new Logger({ quiet: true });
  const http = createHttpClient({ noCache: true, logger: quiet });
  const checks: Array<{ name: string; ok: boolean; detail: string; critical?: boolean }> = [];

  const major = Number(process.versions.node.split(".")[0]);
  checks.push({ name: "node", ok: major >= 20, detail: process.versions.node, critical: true });

  const token = process.env.GITHUB_TOKEN;
  try {
    const response = await http.get("https://api.github.com/rate_limit", {
      headers: token ? { authorization: `Bearer ${token}` } : {},
      retries: 1,
    });
    const data = JSON.parse(response.body) as {
      resources?: { core?: { remaining?: number; limit?: number } };
    };
    const core = data.resources?.core;
    checks.push({
      name: "github",
      ok: true,
      detail: `${token ? "authenticated" : "unauthenticated"} · ${core?.remaining ?? "?"}/${core?.limit ?? "?"} core requests left`,
      critical: true,
    });
  } catch (error) {
    checks.push({ name: "github", ok: false, detail: error instanceof Error ? error.message : String(error), critical: true });
  }

  const probes: Array<[string, string]> = [
    ["npm", "https://registry.npmjs.org/-/v1/search?text=test&size=1"],
    ["pypi", "https://pypi.org/pypi/requests/json"],
    ["huggingface", "https://huggingface.co/api/models?limit=1"],
  ];
  for (const [name, url] of probes) {
    try {
      const response = await http.get(url, { retries: 1, acceptStatuses: [404] });
      checks.push({ name, ok: response.status < 500, detail: `HTTP ${response.status}` });
    } catch (error) {
      checks.push({ name, ok: false, detail: error instanceof Error ? error.message : String(error) });
    }
  }

  try {
    const dir = process.env.NRTW_CACHE_DIR ?? path.join(process.cwd(), ".nrtw-cache");
    await mkdir(dir, { recursive: true });
    await writeFile(path.join(dir, ".doctor"), "ok", "utf8");
    checks.push({ name: "cache", ok: true, detail: dir, critical: true });
  } catch (error) {
    checks.push({ name: "cache", ok: false, detail: error instanceof Error ? error.message : String(error), critical: true });
  }

  if (boolFlag(flags, "json")) {
    process.stdout.write(`${JSON.stringify(checks, null, 2)}\n`);
  } else {
    for (const check of checks) {
      process.stdout.write(`${check.ok ? "✓" : "✗"} ${check.name.padEnd(12)} ${check.detail}\n`);
    }
  }
  return checks.some((check) => check.critical && !check.ok) ? 1 : 0;
}

async function commandSchema(args: string[]): Promise<number> {
  const { flags } = parseArgs(args);
  const out = stringFlag(flags, "out") ?? path.join(process.cwd(), "schema", "report.schema.json");
  const target = stringFlag(flags, "target") ?? "report";
  if (target === "snapshot") {
    await writeText(out, `${JSON.stringify(snapshotJsonSchema(), null, 2)}\n`);
  } else if (target === "all") {
    const base = out.replace(/\.json$/i, "");
    await writeText(`${base}.report.json`, `${JSON.stringify(reportJsonSchema(), null, 2)}\n`);
    await writeText(`${base}.snapshot.json`, `${JSON.stringify(snapshotJsonSchema(), null, 2)}\n`);
  } else {
    await writeText(out, `${JSON.stringify(reportJsonSchema(), null, 2)}\n`);
  }
  process.stderr.write(`Schema written to ${out}\n`);
  return 0;
}

export async function runCli(argv: string[]): Promise<number> {
  const [command, ...rest] = argv;
  const logger = new Logger({ quiet: rest.includes("--quiet") });

  if (!command || command === "--help" || command === "-h" || command === "help") {
    process.stdout.write(helpText());
    return 0;
  }
  if (command === "--version" || command === "-v") {
    process.stdout.write(`${TOOL_VERSION}\n`);
    return 0;
  }

  try {
    switch (command) {
      case "audit":
        return await commandAudit(rest, logger);
      case "search":
        return await commandSearch(rest, logger);
      case "benchmark":
        return await commandBenchmark(rest);
      case "doctor":
        return await commandDoctor(rest);
      case "schema":
        return await commandSchema(rest);
      default:
        throw new NrtwError("INVALID_ARGUMENT", `Unknown command "${command}". Run nrtw --help.`);
    }
  } catch (error) {
    if (error instanceof NrtwError) {
      logger.error(`${error.code}: ${error.message}`);
      return 1;
    }
    logger.error(error instanceof Error ? error.stack ?? error.message : String(error));
    return 1;
  }
}

const isEntrypoint = (() => {
  const entry = process.argv[1];
  if (!entry) return false;
  const self = fileURLToPath(import.meta.url);
  try {
    // npm installs the bin as a symlink. Compare real paths so a globally
    // linked CLI does not silently exit without running its command.
    return realpathSync(self) === realpathSync(entry);
  } catch {
    return self === path.resolve(entry);
  }
})();

if (isEntrypoint) {
  runCli(process.argv.slice(2)).then((code) => {
    process.exitCode = code;
  });
}
