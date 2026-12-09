import { describe, expect, it } from "vitest";
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { runCli } from "../src/cli.js";
import { makeCandidate, makeSnapshot } from "./helpers.js";

describe("CLI", () => {
  it("scores recorded evidence at capture time rather than today", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "nrtw-recorded-"));
    const out = path.join(dir, "report.json");
    const code = await runCli(["audit", "--replay", "benchmark/snapshots/markdown-editor.json",
      "--format", "json", "--out", out, "--quiet"]);
    expect(code).toBe(0);
    const report = JSON.parse(await readFile(out, "utf8"));
    expect(report.generatedAt).toBe("2026-12-04T05:05:30.989Z");
    expect(report.verdict).toBe("fork_compose");
  });

  it("prints help and exits successfully", async () => {
    const original = process.stdout.write;
    let output = "";
    process.stdout.write = ((chunk: string | Uint8Array) => {
      output += String(chunk);
      return true;
    }) as typeof process.stdout.write;
    try {
      const code = await runCli(["--help"]);
      expect(code).toBe(0);
      expect(output).toContain("nrtw");
      expect(output).toContain("audit");
    } finally {
      process.stdout.write = original;
    }
  });

  it("rejects an unknown command", async () => {
    const original = process.stderr.write;
    process.stderr.write = (() => true) as typeof process.stderr.write;
    try {
      const code = await runCli(["not-a-command"]);
      expect(code).toBe(1);
    } finally {
      process.stderr.write = original;
    }
  });

  it("rejects audit without an idea", async () => {
    const original = process.stderr.write;
    process.stderr.write = (() => true) as typeof process.stderr.write;
    try {
      const code = await runCli(["audit"]);
      expect(code).toBe(1);
    } finally {
      process.stderr.write = original;
    }
  });

  it("writes a valid JSON Schema", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "nrtw-schema-"));
    const out = path.join(dir, "report.json");
    const original = process.stderr.write;
    process.stderr.write = (() => true) as typeof process.stderr.write;
    try {
      const code = await runCli(["schema", "--out", out]);
      expect(code).toBe(0);
    } finally {
      process.stderr.write = original;
    }
    const schema = JSON.parse(await readFile(out, "utf8")) as { properties?: Record<string, unknown> };
    expect(schema.properties).toHaveProperty("verdict");
    expect(schema.properties).toHaveProperty("ruleTrace");
  });

  it("replays a snapshot and writes both formats to a basename", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "nrtw-replay-"));
    const snapshotPath = path.join(dir, "snapshot.json");
    await writeFile(snapshotPath, JSON.stringify(makeSnapshot([makeCandidate()])), "utf8");
    const base = path.join(dir, "report");
    const original = { stdout: process.stdout.write, stderr: process.stderr.write };
    process.stdout.write = (() => true) as typeof process.stdout.write;
    process.stderr.write = (() => true) as typeof process.stderr.write;
    try {
      const code = await runCli(["audit", "--replay", snapshotPath, "--format", "both", "--out", base, "--quiet"]);
      expect(code).toBe(0);
    } finally {
      process.stdout.write = original.stdout;
      process.stderr.write = original.stderr;
    }
    const markdown = await readFile(`${base}.md`, "utf8");
    const json = JSON.parse(await readFile(`${base}.json`, "utf8")) as { verdict?: string };
    expect(markdown).toContain("Verdict: ADOPT");
    expect(json.verdict).toBe("adopt");
  });
});
