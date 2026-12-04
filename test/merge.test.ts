import { describe, expect, it } from "vitest";
import { mergeCandidateList } from "../src/collect/merge.js";
import { makeCandidate } from "./helpers.js";

function npmPackage(overrides: Record<string, unknown> = {}) {
  return makeCandidate({
    id: "npm:acme-auth",
    platform: "npm",
    sourceType: "package",
    name: "acme-auth",
    url: "https://www.npmjs.com/package/acme-auth",
    repoUrl: "https://github.com/acme/auth",
    description: "npm distribution of the auth platform.",
    metrics: { downloadsLastMonth: 50_000 },
    keyFiles: [],
    manifestFiles: ["package.json"],
    signals: {
      hasManifest: true,
      hasTests: false,
      hasCI: false,
      hasDocs: true,
      hasReleases: true,
      hasExamples: false,
      isMonorepo: false,
      isArchived: false,
      isNoise: false,
      publishedPackage: "acme-auth",
      packageEcosystems: ["npm"],
      treeFileCount: 120,
    },
    ...overrides,
  });
}

describe("mergeCandidateList", () => {
  it("merges a trustworthy registry package into its repository", () => {
    const merged = mergeCandidateList([makeCandidate(), npmPackage()]);
    expect(merged).toHaveLength(1);
    const candidate = merged[0];
    expect(candidate?.metrics.downloadsLastMonth).toBe(50_000);
    expect(candidate?.description).toMatch(/Authentication/);
    expect(candidate?.facts.some((fact) => fact.kind === "cross-check")).toBe(true);
  });

  it("refuses to merge a low-adoption lookalike package", () => {
    const merged = mergeCandidateList([
      makeCandidate(),
      npmPackage({ metrics: { downloadsLastMonth: 59 } }),
    ]);
    expect(merged).toHaveLength(2);
  });

  it("refuses to merge a differently named package from the same monorepo", () => {
    const merged = mergeCandidateList([
      makeCandidate(),
      npmPackage({ name: "other-package", id: "npm:other-package" }),
    ]);
    expect(merged).toHaveLength(2);
  });

  it("never lets a package description overwrite the repository identity", () => {
    const repo = makeCandidate({ description: "The authentication glue you need." });
    const merged = mergeCandidateList([
      repo,
      npmPackage({ description: "Express.js JWT authentication middleware" }),
    ]);
    expect(merged).toHaveLength(1);
    expect(merged[0]?.description).toBe("The authentication glue you need.");
  });
});
