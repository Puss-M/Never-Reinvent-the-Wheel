import { describe, expect, it } from "vitest";
import { mkdtemp, mkdir, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { decide } from "../src/decide.js";
import { reportToMarkdown } from "../src/report/markdown.js";
import { reportJsonSchema, snapshotJsonSchema } from "../src/schema.js";
import { runBenchmark } from "../src/benchmark/runner.js";
import { makeCandidate, makeSnapshot } from "./helpers.js";

describe("report rendering", () => {
  it("renders a complete Markdown report", () => {
    const report = decide(makeSnapshot([makeCandidate()]), new Date("2026-12-04T00:00:00Z"));
    const markdown = reportToMarkdown(report);
    expect(markdown).toContain("# Build vs Buy:");
    expect(markdown).toContain("Verdict: ADOPT");
    expect(markdown).toContain("acme/auth");
    expect(markdown).toContain("## Why this verdict");
    expect(markdown).toContain("## Evidence ledger");
    expect(markdown).toContain("## Next actions");
    expect(markdown).toContain("## Methodology");
    expect(markdown).toContain("Rule trace");
  });

  it("emits JSON Schema documents for both contracts", () => {
    const reportSchema = reportJsonSchema();
    const snapshotSchema = snapshotJsonSchema();
    expect(reportSchema).toHaveProperty("properties.verdict");
    expect(snapshotSchema).toHaveProperty("properties.candidates");
  });
});

describe("benchmark runner", () => {
  it("computes verdict accuracy and acceptable-candidate hit rates from snapshots", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "nrtw-bench-"));
    const snapshot = makeSnapshot([makeCandidate()]);
    const snapshotPath = path.join(dir, "auth.snapshot.json");
    await writeFile(snapshotPath, JSON.stringify(snapshot), "utf8");
    const casesDir = path.join(dir, "cases");
    await mkdir(casesDir, { recursive: true });
    await writeFile(
      path.join(casesDir, "auth.json"),
      JSON.stringify({
        id: "auth",
        idea: snapshot.idea.raw,
        type: "software",
        snapshot: "../auth.snapshot.json",
        expectedVerdict: "adopt",
        acceptableCandidates: ["acme/auth", "other/auth"],
      }),
      "utf8"
    );

    const report = await runBenchmark({ casesDir, now: new Date("2026-12-04T00:00:00Z") });
    expect(report.caseCount).toBe(1);
    expect(report.verdictAccuracy).toBe(1);
    expect(report.top1AcceptableRate).toBe(1);
    expect(report.hitAt3Rate).toBe(1);
    expect(report.results[0]?.matchedAcceptable).toContain("acme/auth");
  });
});
