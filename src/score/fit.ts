import { interactiveOnlyConflict } from "./artifact-shape.js";
import type { Candidate, FitAssessment, IdeaSpec } from "../types.js";
import {
  isNoiseText,
  looksLikeNoiseName,
  matchesTerm,
  normalizeToken,
  round,
  synonymsFor,
  tokenize,
} from "../util/text.js";

const FIELD_STRENGTH = {
  name: 1,
  topics: 0.85,
  description: 0.65,
  readme: 0.35,
  keyFiles: 0.6,
} as const;

const COVERAGE_EXPONENT = 1.25;

function tokenSet(text: string): Set<string> {
  return new Set(tokenize(text));
}

function bestStrength(
  variants: string[],
  fields: {
    name: Set<string>;
    topics: Set<string>;
    description: Set<string>;
    readme: Set<string>;
    keyFiles: Set<string>;
  }
): { strength: number; token?: string } {
  let strength = 0;
  let token: string | undefined;
  for (const variant of variants) {
    const values: Array<[keyof typeof FIELD_STRENGTH, Set<string>]> = [
      ["name", fields.name],
      ["topics", fields.topics],
      ["description", fields.description],
      ["readme", fields.readme],
      ["keyFiles", fields.keyFiles],
    ];
    for (const [field, tokens] of values) {
      if (!matchesTerm(tokens, variant)) continue;
      if (FIELD_STRENGTH[field] > strength) {
        strength = FIELD_STRENGTH[field];
        token = variant;
      }
    }
  }
  return { strength, token };
}

interface FieldTokens {
  name: Set<string>;
  topics: Set<string>;
  description: Set<string>;
  readme: Set<string>;
  keyFiles: Set<string>;
}

export function evaluateCoverage(idea: IdeaSpec, fields: FieldTokens): {
  coverage: number;
  matchedTerms: string[];
} {
  const primary = idea.terms.filter((term) => term.source === "idea");
  const claimed = new Set(primary.map((term) => term.token));
  let weightedStrength = 0;
  let totalWeight = 0;
  const matchedTerms: string[] = [];

  for (const term of primary) {
    totalWeight += term.weight;
    const variants = [term.token];
    // Assign every synonym to exactly one primary term. Otherwise a single
    // shared token ("auth") would satisfy authentication, oauth, and sso.
    for (const synonym of synonymsFor(term.token)) {
      const normalized = normalizeToken(synonym);
      if (!normalized || claimed.has(normalized)) continue;
      claimed.add(normalized);
      variants.push(normalized);
    }
    const { strength, token } = bestStrength(variants, fields);
    weightedStrength += term.weight * strength;
    if (token) matchedTerms.push(term.token, token);
  }

  return {
    coverage: totalWeight > 0 ? weightedStrength / totalWeight : 0,
    matchedTerms: [...new Set(matchedTerms)],
  };
}

export function metadataCoverage(
  idea: IdeaSpec,
  name: string,
  description: string,
  topics: string[]
): number {
  const { coverage } = evaluateCoverage(idea, {
    name: tokenSet(name.replace(/[/_.-]+/g, " ")),
    topics: tokenSet(topics.join(" ")),
    description: tokenSet(description),
    readme: new Set(),
    keyFiles: new Set(),
  });
  return coverage;
}

export function assessFit(candidate: Candidate, idea: IdeaSpec): FitAssessment {
  const fields = {
    name: tokenSet(candidate.name.replace(/[/_.-]+/g, " ")),
    topics: tokenSet(candidate.topics.join(" ")),
    description: tokenSet(candidate.description),
    readme: tokenSet(candidate.readmeExcerpt ?? ""),
    keyFiles: tokenSet(candidate.keyFiles.map((file) => file.matchedTerms.join(" ")).join(" ")),
  };

  const { coverage, matchedTerms } = evaluateCoverage(idea, fields);
  const base = coverage ** COVERAGE_EXPONENT;

  const searchable = `${candidate.name} ${candidate.description} ${candidate.readmeExcerpt ?? ""}`.toLowerCase();
  const phraseHits = idea.phrases.filter((phrase) => searchable.includes(phrase));
  const bonus = Math.min(0.12, phraseHits.length * 0.04);
  const implementationBonus = candidate.keyFiles.some((file) => file.matchedTerms.length >= 2) ? 0.05 : 0;

  const penalties: string[] = [];
  let penalty = 0;
  const noiseText = `${candidate.name} ${candidate.description}`;
  if (isNoiseText(noiseText) || looksLikeNoiseName(candidate.name)) {
    penalty += 0.3;
    penalties.push("matches tutorial/list/template pattern");
  }
  if (candidate.signals.isArchived) {
    penalty += 0.12;
    penalties.push("repository archived");
  }
  const exclusionHits = idea.exclusions.filter((term) => matchesTerm(new Set(tokenize(searchable)), term));
  if (exclusionHits.length > 0) {
    penalty += Math.min(0.24, exclusionHits.length * 0.12);
    penalties.push(`matches excluded terms: ${exclusionHits.join(", ")}`);
  }
  if (interactiveOnlyConflict(idea, candidate.description)) {
    penalty += 0.05; // same magnitude as the existing platform/library mismatch
    penalties.push("requested a library but candidate explicitly describes an interactive-only interface");
  } else if (
    idea.kind === "library" &&
    /\b(platform|service|dashboard|server|infrastructure)\b/i.test(candidate.description) &&
    !/\b(library|sdk|package|module)\b/i.test(candidate.description)
  ) {
    penalty += 0.05;
    penalties.push("requested a library but candidate is platform-shaped");
  }
  if (
    idea.kind === "service" &&
    /\b(library|sdk|package)\b/i.test(candidate.description) &&
    !/\b(service|server|api|platform)\b/i.test(candidate.description)
  ) {
    penalty += 0.05;
    penalties.push("requested a service but candidate is library-shaped");
  }
  if (!candidate.description && !candidate.readmeExcerpt) {
    penalty += 0.08;
    penalties.push("no description or README");
  }
  if (idea.type === "software" && (candidate.sourceType === "dataset" || candidate.sourceType === "model")) {
    penalty += 0.1;
    penalties.push("software idea matched an AI asset");
  }
  if (idea.kind === "service") {
    const shapeText = `${candidate.name} ${candidate.description}`;
    const clientish =
      /\b(client|sdk|library|middleware|plugin|extension|adapter|wrapper|binding)\b/i.test(shapeText);
    const clearlyServer =
      /\b(platform|identity provider|iam|infrastructure|auth server|authorization server)\b/i.test(shapeText);
    if (clientish && !clearlyServer) {
      penalty += 0.1;
      penalties.push("requested a deployable service but candidate is library/client-shaped");
    }
  }

  const score = Math.max(0, Math.min(1, base * 1.05 + bonus + implementationBonus - penalty));

  const capabilityCoverage: Record<string, number> = {};
  for (const block of idea.capabilities) {
    const content = [
      candidate.name,
      candidate.description,
      candidate.topics.join(" "),
      candidate.readmeExcerpt ?? "",
      candidate.keyFiles.map((file) => file.matchedTerms.join(" ")).join(" "),
    ].join(" ");
    const tokens = new Set(tokenize(content));
    const hits = block.terms.filter((term) => matchesTerm(tokens, term)).length;
    capabilityCoverage[block.label] = block.terms.length > 0 ? round(hits / block.terms.length, 2) : 0;
  }

  return {
    score: round(score * 100),
    matchedTerms: [...new Set(matchedTerms)].sort(),
    capabilityCoverage,
    penalties,
    phraseHits,
  };
}
