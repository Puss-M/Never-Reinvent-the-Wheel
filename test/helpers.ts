import type { AuditSnapshot, Candidate, IdeaType } from "../src/types.js";
import { parseIdea } from "../src/core/idea.js";
import { TOOL_VERSION } from "../src/core/options.js";

export function makeCandidate(overrides: Partial<Candidate> = {}): Candidate {
  const base: Candidate = {
    id: "github:acme/auth",
    platform: "github",
    sourceType: "repository",
    name: "acme/auth",
    url: "https://github.com/acme/auth",
    description: "Authentication, OAuth, SSO and RBAC platform for internal applications.",
    repoUrl: "https://github.com/acme/auth",
    language: "TypeScript",
    license: "MIT",
    licenseClass: "permissive",
    topics: ["authentication", "oauth", "sso", "rbac"],
    createdAt: "2022-01-01T00:00:00Z",
    updatedAt: "2026-11-01T00:00:00Z",
    latestReleaseAt: "2026-11-01T00:00:00Z",
    latestVersion: "v3.2.1",
    metrics: { stars: 5200, forks: 410, releaseCount: 8 },
    readmeExcerpt: "# Auth\n\nAuthentication and authorization platform with OAuth 2.0, SSO and RBAC. npm install.",
    readmeLength: 2000,
    manifestFiles: ["package.json"],
    keyFiles: [
      {
        path: "src/auth.ts",
        matchedTerms: ["authentication", "oauth", "sso"],
        excerpt: "export function authenticate() {}",
      },
    ],
    signals: {
      hasManifest: true,
      hasTests: true,
      hasCI: true,
      hasDocs: true,
      hasReleases: true,
      hasExamples: true,
      isMonorepo: false,
      isArchived: false,
      isNoise: false,
      publishedPackage: "acme-auth",
      packageEcosystems: ["npm"],
      treeFileCount: 420,
    },
    facts: [{ kind: "activity", detail: "Last push: 2026-11-01." }],
  };

  return {
    ...base,
    ...overrides,
    metrics: { ...base.metrics, ...(overrides.metrics ?? {}) },
    signals: { ...base.signals, ...(overrides.signals ?? {}) },
    facts: overrides.facts ?? base.facts,
    keyFiles: overrides.keyFiles ?? base.keyFiles,
  };
}

export function makeSnapshot(
  candidates: Candidate[],
  options: { idea?: string; type?: IdeaType | "auto" } = {}
): AuditSnapshot {
  const idea = parseIdea(options.idea ?? "self-hosted authentication with OAuth, SSO and RBAC", {
    type: options.type ?? "software",
  });
  return {
    schemaVersion: 1,
    toolVersion: TOOL_VERSION,
    generatedAt: "2026-12-04T00:00:00Z",
    idea,
    options: {
      type: idea.type,
      limit: 8,
      minStars: 50,
      maxAgeDays: 730,
      inspectLimit: 8,
      pypiPackages: [],
      roboflow: false,
    },
    queries: ["test query"],
    platforms: [
      {
        platform: "github",
        status: "ok",
        itemCount: candidates.length,
        durationMs: 10,
      },
    ],
    candidates,
    notes: [],
  };
}
