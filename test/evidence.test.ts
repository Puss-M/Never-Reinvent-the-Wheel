import { describe, expect, it } from "vitest";
import { assessEvidence, licenseClassOf } from "../src/score/evidence.js";
import { parseIdea } from "../src/core/idea.js";
import { makeCandidate } from "./helpers.js";

const idea = parseIdea("self-hosted authentication with OAuth, SSO and RBAC", { type: "software" });

describe("assessEvidence", () => {
  it("reaches implementation and execution with code, tests, CI and releases", () => {
    const evidence = assessEvidence(makeCandidate(), idea);
    expect(evidence.capability).toBe("implementation");
    expect(evidence.executable).toBe(true);
    expect(evidence.adopted).toBe(true);
    expect(evidence.level).toBe("execution");
    expect(evidence.facts.some((fact) => fact.kind === "implementation")).toBe(true);
  });

  it("does not promote a README claim to implementation", () => {
    const evidence = assessEvidence(
      makeCandidate({
        keyFiles: [],
        manifestFiles: [],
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
        metrics: { stars: 9000 },
        latestReleaseAt: undefined,
        latestVersion: undefined,
        readmeExcerpt: "We implement authentication, OAuth, SSO and RBAC.",
      }),
      idea
    );
    expect(evidence.capability).toBe("claim");
    expect(evidence.executable).toBe(false);
    expect(evidence.level).toBe("claim");
  });

  it("stops at structure when only a manifest exists", () => {
    const evidence = assessEvidence(
      makeCandidate({
        keyFiles: [],
        readmeExcerpt: "Authentication, OAuth, SSO and RBAC.",
        signals: {
          hasManifest: true,
          hasTests: false,
          hasCI: false,
          hasDocs: true,
          hasReleases: false,
          hasExamples: false,
          isMonorepo: false,
          isArchived: false,
          isNoise: false,
          publishedPackage: undefined,
          packageEcosystems: ["npm"],
          treeFileCount: 30,
        },
        latestReleaseAt: undefined,
        latestVersion: undefined,
      }),
      idea
    );
    expect(evidence.capability).toBe("structure");
    expect(evidence.executable).toBe(false);
    expect(evidence.level).toBe("structure");
  });

  it("treats a model artifact as its own implementation", () => {
    const evidence = assessEvidence(
      makeCandidate({
        platform: "huggingface",
        sourceType: "model",
        name: "acme/donut-invoices",
        url: "https://huggingface.co/acme/donut-invoices",
        description: "Document OCR extraction for invoices",
        topics: ["ocr", "document", "invoice"],
        keyFiles: [],
        manifestFiles: ["config.json", "model.safetensors"],
        signals: {
          hasManifest: true,
          hasTests: false,
          hasCI: false,
          hasDocs: true,
          hasReleases: false,
          hasExamples: false,
          isMonorepo: false,
          isArchived: false,
          isNoise: false,
          packageEcosystems: ["huggingface"],
          treeFileCount: 12,
        },
        metrics: { downloadsLastMonth: 5000, likes: 200 },
      }),
      parseIdea("document extraction with OCR for PDF invoices", { type: "ai" })
    );
    expect(evidence.capability).toBe("implementation");
    expect(evidence.executable).toBe(true);
    expect(evidence.adopted).toBe(true);
  });

  it("classifies common licenses", () => {
    expect(licenseClassOf("MIT")).toBe("permissive");
    expect(licenseClassOf("Apache-2.0")).toBe("permissive");
    expect(licenseClassOf("MPL-2.0")).toBe("weak-copyleft");
    expect(licenseClassOf("AGPL-3.0")).toBe("strong-copyleft");
    expect(licenseClassOf(undefined)).toBe("unknown");
  });
});
