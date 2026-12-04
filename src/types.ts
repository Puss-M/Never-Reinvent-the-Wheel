import { z } from "zod";

export const PLATFORMS = ["github", "npm", "pypi", "huggingface", "roboflow"] as const;
export const IDEA_TYPES = ["software", "ai", "mixed"] as const;
export const SOURCE_TYPES = ["repository", "package", "model", "dataset", "space"] as const;
export const VERDICTS = ["adopt", "fork_compose", "build", "insufficient_evidence"] as const;
export const CAPABILITY_LEVELS = ["none", "claim", "structure", "implementation"] as const;
export const EVIDENCE_LEVELS = [...CAPABILITY_LEVELS, "execution"] as const;
export const CONFIDENCE_LEVELS = ["low", "medium", "high"] as const;
export const LICENSE_CLASSES = ["permissive", "weak-copyleft", "strong-copyleft", "unknown", "none"] as const;
export const IDEA_KINDS = ["any", "library", "cli", "app", "service"] as const;

export const platformSchema = z.enum(PLATFORMS);
export type Platform = z.infer<typeof platformSchema>;

export const ideaTypeSchema = z.enum(IDEA_TYPES);
export type IdeaType = z.infer<typeof ideaTypeSchema>;

export const sourceTypeSchema = z.enum(SOURCE_TYPES);
export type SourceType = z.infer<typeof sourceTypeSchema>;

export const verdictSchema = z.enum(VERDICTS);
export type Verdict = z.infer<typeof verdictSchema>;

export const capabilityLevelSchema = z.enum(CAPABILITY_LEVELS);
export type CapabilityLevel = z.infer<typeof capabilityLevelSchema>;

export const evidenceLevelSchema = z.enum(EVIDENCE_LEVELS);
export type EvidenceLevel = z.infer<typeof evidenceLevelSchema>;

export const confidenceLevelSchema = z.enum(CONFIDENCE_LEVELS);
export type ConfidenceLevel = z.infer<typeof confidenceLevelSchema>;

export const licenseClassSchema = z.enum(LICENSE_CLASSES);
export type LicenseClass = z.infer<typeof licenseClassSchema>;

export const ideaKindSchema = z.enum(IDEA_KINDS);
export type IdeaKind = z.infer<typeof ideaKindSchema>;

export const ideaTermSchema = z.object({
  token: z.string(),
  weight: z.number(),
  source: z.enum(["idea", "synonym", "capability"]),
});
export type IdeaTerm = z.infer<typeof ideaTermSchema>;

export const capabilityBlockSchema = z.object({
  label: z.string(),
  terms: z.array(z.string()),
});
export type CapabilityBlock = z.infer<typeof capabilityBlockSchema>;

export const ideaSpecSchema = z.object({
  raw: z.string(),
  normalized: z.string(),
  type: ideaTypeSchema,
  typeWasInferred: z.boolean(),
  kind: ideaKindSchema,
  keywords: z.array(z.string()),
  terms: z.array(ideaTermSchema),
  capabilities: z.array(capabilityBlockSchema),
  exclusions: z.array(z.string()),
  phrases: z.array(z.string()),
});
export type IdeaSpec = z.infer<typeof ideaSpecSchema>;

export const keyFileSchema = z.object({
  path: z.string(),
  matchedTerms: z.array(z.string()),
  excerpt: z.string(),
});
export type KeyFile = z.infer<typeof keyFileSchema>;

export const candidateMetricsSchema = z.object({
  stars: z.number().optional(),
  forks: z.number().optional(),
  downloadsLastMonth: z.number().optional(),
  likes: z.number().optional(),
  images: z.number().optional(),
  openIssues: z.number().optional(),
  releaseCount: z.number().optional(),
  versionCount: z.number().optional(),
});
export type CandidateMetrics = z.infer<typeof candidateMetricsSchema>;

export const candidateSignalsSchema = z.object({
  hasManifest: z.boolean(),
  hasTests: z.boolean(),
  hasCI: z.boolean(),
  hasDocs: z.boolean(),
  hasReleases: z.boolean(),
  hasExamples: z.boolean(),
  isMonorepo: z.boolean(),
  isArchived: z.boolean(),
  isNoise: z.boolean(),
  publishedPackage: z.string().optional(),
  packageEcosystems: z.array(z.string()),
  treeFileCount: z.number().optional(),
});
export type CandidateSignals = z.infer<typeof candidateSignalsSchema>;

export const evidenceFactSchema = z.object({
  kind: z.string(),
  detail: z.string(),
  source: z.string().optional(),
  url: z.string().optional(),
});
export type EvidenceFact = z.infer<typeof evidenceFactSchema>;

export const candidateSchema = z.object({
  id: z.string(),
  platform: platformSchema,
  sourceType: sourceTypeSchema,
  name: z.string(),
  url: z.string(),
  description: z.string(),
  homepage: z.string().optional(),
  repoUrl: z.string().optional(),
  language: z.string().optional(),
  license: z.string().optional(),
  licenseClass: licenseClassSchema,
  topics: z.array(z.string()),
  createdAt: z.string().optional(),
  updatedAt: z.string().optional(),
  latestReleaseAt: z.string().optional(),
  latestVersion: z.string().optional(),
  metrics: candidateMetricsSchema,
  readmeExcerpt: z.string().optional(),
  readmeLength: z.number().optional(),
  manifestFiles: z.array(z.string()),
  keyFiles: z.array(keyFileSchema),
  signals: candidateSignalsSchema,
  facts: z.array(evidenceFactSchema),
});
export type Candidate = z.infer<typeof candidateSchema>;

export const platformStatusSchema = z.object({
  platform: platformSchema,
  status: z.enum(["ok", "error", "skipped"]),
  itemCount: z.number(),
  message: z.string().optional(),
  durationMs: z.number(),
});
export type PlatformStatus = z.infer<typeof platformStatusSchema>;

export const auditOptionsSchema = z.object({
  type: ideaTypeSchema,
  limit: z.number(),
  minStars: z.number(),
  maxAgeDays: z.number(),
  inspectLimit: z.number(),
  pypiPackages: z.array(z.string()),
  roboflow: z.boolean(),
});
export type AuditOptions = z.infer<typeof auditOptionsSchema>;

export const auditSnapshotSchema = z.object({
  schemaVersion: z.literal(1),
  toolVersion: z.string(),
  generatedAt: z.string(),
  idea: ideaSpecSchema,
  options: auditOptionsSchema,
  queries: z.array(z.string()),
  platforms: z.array(platformStatusSchema),
  candidates: z.array(candidateSchema),
  notes: z.array(z.string()),
});
export type AuditSnapshot = z.infer<typeof auditSnapshotSchema>;

export const fitAssessmentSchema = z.object({
  score: z.number(),
  matchedTerms: z.array(z.string()),
  capabilityCoverage: z.record(z.string(), z.number()),
  penalties: z.array(z.string()),
  phraseHits: z.array(z.string()),
});
export type FitAssessment = z.infer<typeof fitAssessmentSchema>;

export const maturityAssessmentSchema = z.object({
  score: z.number(),
  components: z.record(z.string(), z.number()),
  facts: z.array(z.string()),
});
export type MaturityAssessment = z.infer<typeof maturityAssessmentSchema>;

export const integrationAssessmentSchema = z.object({
  cost: z.number(),
  factors: z.array(z.string()),
});
export type IntegrationAssessment = z.infer<typeof integrationAssessmentSchema>;

export const evidenceAssessmentSchema = z.object({
  level: evidenceLevelSchema,
  capability: capabilityLevelSchema,
  executable: z.boolean(),
  adopted: z.boolean(),
  facts: z.array(evidenceFactSchema),
});
export type EvidenceAssessment = z.infer<typeof evidenceAssessmentSchema>;

export const scoredCandidateSchema = z.object({
  rank: z.number(),
  candidate: candidateSchema,
  fit: fitAssessmentSchema,
  maturity: maturityAssessmentSchema,
  integration: integrationAssessmentSchema,
  evidence: evidenceAssessmentSchema,
  reuseScore: z.number(),
});
export type ScoredCandidate = z.infer<typeof scoredCandidateSchema>;

export const ruleCheckSchema = z.object({
  id: z.string(),
  label: z.string(),
  pass: z.boolean(),
  actual: z.string(),
  expected: z.string(),
  detail: z.string().optional(),
});
export type RuleCheck = z.infer<typeof ruleCheckSchema>;

export const confidenceBlockSchema = z.object({
  level: confidenceLevelSchema,
  score: z.number(),
  reasons: z.array(z.string()),
});
export type ConfidenceBlock = z.infer<typeof confidenceBlockSchema>;

export const searchSummarySchema = z.object({
  queries: z.array(z.string()),
  platforms: z.array(platformStatusSchema),
  inspectedCandidates: z.number(),
  candidatesConsidered: z.number(),
});
export type SearchSummary = z.infer<typeof searchSummarySchema>;

export const scoreWeightsSchema = z.object({
  fit: z.number(),
  maturity: z.number(),
  integration: z.number(),
});
export type ScoreWeights = z.infer<typeof scoreWeightsSchema>;

export const decisionThresholdsSchema = z.object({
  adoptFit: z.number(),
  adoptMaturity: z.number(),
  adoptIntegration: z.number(),
  reuseFit: z.number(),
  reuseMaturity: z.number(),
  buildFit: z.number(),
  marginForHighConfidence: z.number(),
});
export type DecisionThresholds = z.infer<typeof decisionThresholdsSchema>;

export const methodologySchema = z.object({
  weights: scoreWeightsSchema,
  thresholds: decisionThresholdsSchema,
  evidenceModel: z.string(),
});
export type Methodology = z.infer<typeof methodologySchema>;

export const auditReportSchema = z.object({
  schemaVersion: z.literal(1),
  toolVersion: z.string(),
  generatedAt: z.string(),
  idea: ideaSpecSchema,
  options: auditOptionsSchema,
  verdict: verdictSchema,
  verdictReason: z
    .enum([
      "clear_winner",
      "close_but_costly",
      "complementary_candidates",
      "no_credible_fit",
      "no_candidates",
      "collection_failed",
      "unverified_fit",
    ])
    .optional(),
  composeMode: z.enum(["fork", "compose"]).optional(),
  confidence: confidenceBlockSchema,
  headline: z.string(),
  summary: z.string(),
  primary: scoredCandidateSchema.optional(),
  alternatives: z.array(scoredCandidateSchema),
  leaderboard: z.array(scoredCandidateSchema),
  ruleTrace: z.array(ruleCheckSchema),
  gaps: z.array(z.string()),
  risks: z.array(z.string()),
  nextActions: z.array(z.string()),
  search: searchSummarySchema,
  totals: z.object({
    candidatesConsidered: z.number(),
    candidatesScored: z.number(),
    platformsOk: z.number(),
  }),
  methodology: methodologySchema,
  limitations: z.array(z.string()),
});
export type AuditReport = z.infer<typeof auditReportSchema>;

export const benchmarkCaseSchema = z.object({
  id: z.string(),
  idea: z.string(),
  type: ideaTypeSchema,
  snapshot: z.string(),
  expectedVerdict: verdictSchema,
  acceptableCandidates: z.array(z.string()),
  expectedPrimary: z.string().optional(),
  notes: z.string().optional(),
});
export type BenchmarkCase = z.infer<typeof benchmarkCaseSchema>;

export const benchmarkCaseResultSchema = z.object({
  id: z.string(),
  idea: z.string(),
  expectedVerdict: verdictSchema,
  actualVerdict: verdictSchema,
  verdictCorrect: z.boolean(),
  acceptableCount: z.number(),
  top1Acceptable: z.boolean(),
  hitAt3: z.boolean(),
  matchedAcceptable: z.array(z.string()),
  primaryName: z.string().optional(),
  primaryExpected: z.boolean().optional(),
  confidence: confidenceLevelSchema,
  durationMs: z.number(),
});
export type BenchmarkCaseResult = z.infer<typeof benchmarkCaseResultSchema>;

export const benchmarkReportSchema = z.object({
  schemaVersion: z.literal(1),
  toolVersion: z.string(),
  generatedAt: z.string(),
  caseCount: z.number(),
  retrievalCaseCount: z.number(),
  verdictAccuracy: z.number(),
  top1AcceptableRate: z.number(),
  hitAt3Rate: z.number(),
  abstentionRate: z.number(),
  averageDurationMs: z.number(),
  results: z.array(benchmarkCaseResultSchema),
});
export type BenchmarkReport = z.infer<typeof benchmarkReportSchema>;
