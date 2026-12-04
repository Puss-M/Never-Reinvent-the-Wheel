import { describe, expect, it } from "vitest";
import { decide } from "../src/decide.js";
import { makeCandidate, makeSnapshot } from "./helpers.js";

describe("decide", () => {
  it("adopts a candidate that clears every gate", () => {
    const report = decide(makeSnapshot([makeCandidate()]), new Date("2026-12-04T00:00:00Z"));
    expect(report.verdict).toBe("adopt");
    expect(report.primary?.candidate.name).toBe("acme/auth");
    expect(report.ruleTrace.every((check) => check.pass)).toBe(true);
  });

  it("skips a higher-fit candidate with an unknown license and adopts the next viable one", () => {
    const blocked = makeCandidate({
      id: "github:acme/blocked",
      name: "acme/auth-oauth-sso-rbac",
      license: undefined,
      licenseClass: "unknown",
      metrics: { stars: 9000 },
    });
    const viable = makeCandidate({
      id: "github:acme/viable",
      name: "acme/viable-auth",
      description: "Authentication, OAuth and SSO platform.",
      topics: ["authentication", "oauth", "sso"],
      readmeExcerpt: "Authentication, OAuth, SSO and RBAC. Install with npm.",
      metrics: { stars: 4000 },
    });
    const report = decide(makeSnapshot([blocked, viable]), new Date("2026-12-04T00:00:00Z"));
    expect(report.verdict).toBe("adopt");
    expect(report.primary?.candidate.name).toBe("acme/viable-auth");
    expect(report.risks.some((risk) => risk.includes("higher raw fit"))).toBe(true);
    expect(report.confidence.score).toBeLessThan(0.85);
  });

  it("returns insufficient evidence when nothing was collected", () => {
    const report = decide(makeSnapshot([]), new Date("2026-12-04T00:00:00Z"));
    expect(report.verdict).toBe("insufficient_evidence");
    expect(report.verdictReason).toBe("no_candidates");
    expect(report.primary).toBeUndefined();
  });

  it("builds when the best fit is below the reuse bar", () => {
    const weak = makeCandidate({
      name: "acme/invoice-tool",
      description: "Invoice PDF generator.",
      topics: ["invoice", "pdf"],
      readmeExcerpt: "Invoice generator.",
      keyFiles: [],
      signals: {
        hasManifest: true,
        hasTests: false,
        hasCI: false,
        hasDocs: false,
        hasReleases: false,
        hasExamples: false,
        isMonorepo: false,
        isArchived: false,
        isNoise: false,
        publishedPackage: undefined,
        packageEcosystems: [],
        treeFileCount: 20,
      },
    });
    const report = decide(makeSnapshot([weak]), new Date("2026-12-04T00:00:00Z"));
    expect(report.verdict).toBe("build");
    expect(report.verdictReason).toBe("no_credible_fit");
  });

  it("pauses when fit is high but implementation and execution are unverified", () => {
    const unverified = makeCandidate({
      keyFiles: [],
      manifestFiles: [],
      latestReleaseAt: undefined,
      latestVersion: undefined,
      signals: {
        hasManifest: false,
        hasTests: false,
        hasCI: false,
        hasDocs: true,
        hasReleases: false,
        hasExamples: false,
        isMonorepo: false,
        isArchived: false,
        isNoise: false,
        publishedPackage: undefined,
        packageEcosystems: [],
        treeFileCount: 0,
      },
    });
    const report = decide(makeSnapshot([unverified]), new Date("2026-12-04T00:00:00Z"));
    expect(report.verdict).toBe("insufficient_evidence");
    expect(report.verdictReason).toBe("unverified_fit");
  });

  it("forks a close but costly candidate", () => {
    const partial = makeCandidate({
      name: "acme/auth-oauth",
      description: "Authentication and OAuth toolkit.",
      topics: ["authentication", "oauth"],
      readmeExcerpt: "Authentication, OAuth, SSO and RBAC.",
      keyFiles: [
        { path: "src/index.ts", matchedTerms: ["authentication", "oauth"], excerpt: "" },
      ],
      metrics: { stars: 3000, releaseCount: 2 },
    });
    const report = decide(makeSnapshot([partial]), new Date("2026-12-04T00:00:00Z"));
    expect(["fork_compose", "insufficient_evidence"]).toContain(report.verdict);
    expect(report.verdict).not.toBe("adopt");
  });
});
