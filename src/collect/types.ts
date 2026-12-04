import type { Candidate, IdeaSpec, Platform } from "../types.js";
import type { HttpClient } from "../http/client.js";
import type { Logger } from "../util/logger.js";

export interface CollectorContext {
  idea: IdeaSpec;
  limit: number;
  minStars: number;
  maxAgeDays: number;
  inspectLimit: number;
  http: HttpClient;
  logger: Logger;
  githubToken?: string;
  roboflowKey?: string;
}

export interface CollectResult {
  platform: Platform;
  status: "ok" | "error" | "skipped";
  candidates: Candidate[];
  message?: string;
  queries?: string[];
  durationMs: number;
}

export function emptyCandidate(platform: Platform): Candidate {
  return {
    id: `${platform}:unknown`,
    platform,
    sourceType: "repository",
    name: "unknown",
    url: "",
    description: "",
    licenseClass: "unknown",
    topics: [],
    metrics: {},
    manifestFiles: [],
    keyFiles: [],
    signals: {
      hasManifest: false,
      hasTests: false,
      hasCI: false,
      hasDocs: false,
      hasReleases: false,
      hasExamples: false,
      isMonorepo: false,
      isArchived: false,
      isNoise: false,
      packageEcosystems: [],
    },
    facts: [],
  };
}
