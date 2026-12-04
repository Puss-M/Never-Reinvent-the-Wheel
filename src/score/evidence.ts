import type { Candidate, EvidenceAssessment, EvidenceLevel, IdeaSpec, LicenseClass } from "../types.js";
import { formatCompactNumber, matchesTerm, tokenize } from "../util/text.js";
import { formatDate } from "../util/time.js";

const PERMISSIVE = new Set([
  "MIT", "Apache-2.0", "BSD-2-Clause", "BSD-3-Clause", "ISC", "0BSD", "Unlicense", "CC0-1.0", "WTFPL",
]);
const WEAK_COPYLEFT = new Set(["MPL-2.0", "LGPL-2.1", "LGPL-3.0", "EPL-2.0", "CDDL-1.0"]);
const STRONG_COPYLEFT = new Set(["GPL-2.0", "GPL-3.0", "AGPL-3.0", "SSPL-1.0", "EUPL-1.2"]);

export function licenseClassOf(license: string | undefined): LicenseClass {
  if (!license) return "unknown";
  const normalized = license.toUpperCase().replace(/\s+/g, "-");
  if (PERMISSIVE.has(license) || PERMISSIVE.has(normalized)) return "permissive";
  if (WEAK_COPYLEFT.has(license) || WEAK_COPYLEFT.has(normalized)) return "weak-copyleft";
  if (STRONG_COPYLEFT.has(license) || STRONG_COPYLEFT.has(normalized)) return "strong-copyleft";
  if (/(?:MIT|APACHE|BSD|ISC|UNLICENSE)/.test(normalized)) return "permissive";
  if (/(?:MPL|LGPL|EPL)/.test(normalized)) return "weak-copyleft";
  if (/(?:GPL|AGPL|SSPL)/.test(normalized)) return "strong-copyleft";
  return "unknown";
}

export function matchTermsInText(text: string, terms: string[]): string[] {
  if (!text) return [];
  const tokens = new Set(tokenize(text));
  return terms.filter((term) => matchesTerm(tokens, term));
}

function capabilityLevel(candidate: Candidate, idea: IdeaSpec): {
  level: "none" | "claim" | "structure" | "implementation";
  matched: string[];
  structureReasons: string[];
} {
  const termTokens = idea.terms.map((term) => term.token);
  const nameHits = matchTermsInText(candidate.name.replace(/[/_.-]+/g, " "), termTokens);
  const descriptionHits = matchTermsInText(candidate.description, termTokens);
  const topicHits = matchTermsInText(candidate.topics.join(" "), termTokens);
  const readmeHits = matchTermsInText(candidate.readmeExcerpt ?? "", termTokens);
  const claimHits = [...new Set([...nameHits, ...descriptionHits, ...topicHits, ...readmeHits])];

  if (claimHits.length === 0) {
    return { level: "none", matched: [], structureReasons: [] };
  }

  const structureReasons: string[] = [];
  if (candidate.signals.hasManifest) structureReasons.push("dependency manifest present");
  if ((candidate.signals.treeFileCount ?? 0) >= 8) {
    structureReasons.push(`${candidate.signals.treeFileCount} files in source tree`);
  }
  if (candidate.signals.publishedPackage) structureReasons.push(`published as ${candidate.signals.publishedPackage}`);
  if (candidate.sourceType !== "repository") structureReasons.push(`${candidate.sourceType} artifact exists`);

  if (structureReasons.length === 0) {
    return { level: "claim", matched: claimHits, structureReasons: [] };
  }

  if (candidate.sourceType === "model" || candidate.sourceType === "dataset" || candidate.sourceType === "space") {
    const hasArtifact =
      candidate.signals.hasManifest ||
      (candidate.metrics.images ?? 0) > 0 ||
      candidate.sourceType === "space";
    return { level: hasArtifact ? "implementation" : "claim", matched: claimHits, structureReasons };
  }

  const implementedFiles = candidate.keyFiles.filter((file) => file.matchedTerms.length >= 2);
  const implemented =
    implementedFiles.length > 0 ||
    candidate.keyFiles.some(
      (file) => file.matchedTerms.length >= 1 && /(?:^|\/)(?:src|lib|app|pkg|internal)\//.test(file.path)
    ) ||
    (candidate.sourceType === "package" && candidate.keyFiles.some((file) => file.matchedTerms.length >= 1));

  if (!implemented) {
    return { level: "structure", matched: claimHits, structureReasons };
  }
  return { level: "implementation", matched: claimHits, structureReasons };
}

function isExecutable(candidate: Candidate): boolean {
  if (candidate.sourceType === "package") return Boolean(candidate.latestVersion);
  if (candidate.sourceType === "space") return true;
  if (candidate.sourceType === "model") return candidate.signals.hasManifest;
  if (candidate.sourceType === "dataset") return (candidate.metrics.images ?? 0) > 0;
  return (
    candidate.signals.hasReleases ||
    (candidate.signals.hasTests && candidate.signals.hasCI) ||
    Boolean(candidate.signals.publishedPackage)
  );
}

function isAdopted(candidate: Candidate): boolean {
  return (
    (candidate.metrics.stars ?? 0) >= 100 ||
    (candidate.metrics.downloadsLastMonth ?? 0) >= 5_000 ||
    (candidate.metrics.likes ?? 0) >= 100 ||
    (candidate.metrics.images ?? 0) >= 500
  );
}

export function assessEvidence(candidate: Candidate, idea: IdeaSpec): EvidenceAssessment {
  const { level, matched, structureReasons } = capabilityLevel(candidate, idea);
  const executable = isExecutable(candidate);
  const adopted = isAdopted(candidate);

  const displayLevel: EvidenceLevel =
    level === "implementation" && executable ? "execution" : level;

  const facts = [...candidate.facts];
  facts.push({
    kind: "capability",
    detail:
      level === "none"
        ? "No capability keywords found in name, description, topics, or README."
        : `Capability terms found in metadata: ${matched.slice(0, 8).join(", ")}.`,
  });
  if (structureReasons.length > 0) {
    facts.push({ kind: "structure", detail: structureReasons.join("; ") });
  }
  for (const file of candidate.keyFiles.slice(0, 3)) {
    facts.push({
      kind: "implementation",
      detail: `Inspected ${file.path}; matched: ${file.matchedTerms.join(", ") || "no capability terms"}.`,
      source: file.path,
    });
  }
  facts.push({
    kind: "execution",
    detail: executable
      ? "Executable evidence present (tests+CI, release, or published artifact)."
      : "No executable evidence found (no release, tests+CI, or published artifact).",
  });
  facts.push({
    kind: "adoption",
    detail: adopted
      ? `Adoption signals: ${formatCompactNumber(candidate.metrics.stars)} stars, ${formatCompactNumber(
          candidate.metrics.downloadsLastMonth
        )} downloads/month, ${formatCompactNumber(candidate.metrics.likes)} likes.`
      : "Adoption below threshold.",
  });

  const newest = candidate.latestReleaseAt ?? candidate.updatedAt;
  if (newest) {
    facts.push({ kind: "freshness", detail: `Newest activity: ${formatDate(newest)}.` });
  }
  if (candidate.license) {
    facts.push({
      kind: "license",
      detail: `${candidate.license} (${candidate.licenseClass}).`,
    });
  }
  if (candidate.signals.isArchived) {
    facts.push({ kind: "risk", detail: "Repository is archived." });
  }

  return { level: displayLevel, capability: level, executable, adopted, facts };
}
