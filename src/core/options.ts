import type { AuditOptions, DecisionThresholds, IdeaType, ScoreWeights } from "../types.js";

export const TOOL_VERSION = "2.0.0";
export const SNAPSHOT_SCHEMA_VERSION = 1;
export const REPORT_SCHEMA_VERSION = 1;
export const DEFAULT_CACHE_TTL_MS = 24 * 60 * 60 * 1000;

export const SCORE_WEIGHTS: ScoreWeights = { fit: 0.45, maturity: 0.35, integration: 0.2 };

export const THRESHOLDS: DecisionThresholds = {
  adoptFit: 70,
  adoptMaturity: 60,
  adoptIntegration: 3,
  reuseFit: 52,
  reuseMaturity: 40,
  buildFit: 45,
  marginForHighConfidence: 6,
};

export const DEFAULT_OPTIONS: AuditOptions = {
  type: "software",
  limit: 8,
  minStars: 50,
  maxAgeDays: 730,
  inspectLimit: 8,
  pypiPackages: [],
  roboflow: false,
};

export const LIMITATIONS = [
  "Popularity is treated as an adoption signal, not as proof of fit or quality.",
  "Capability evidence is verified from repository structure and at most three key files, not from a full security or code audit.",
  "Search indexes change over time. Recorded snapshots make decisions reproducible, but they are not a live view of the ecosystem.",
  "Legal review of licenses is out of scope; the tool only classifies common SPDX identifiers.",
];

export function normalizeAuditOptions(
  partial: Omit<Partial<AuditOptions>, "type"> & { type?: IdeaType | "auto" },
  inferredType: IdeaType
): AuditOptions {
  return {
    ...DEFAULT_OPTIONS,
    ...partial,
    type: partial.type && partial.type !== "auto" ? partial.type : inferredType,
    pypiPackages: partial.pypiPackages ?? [],
  };
}
