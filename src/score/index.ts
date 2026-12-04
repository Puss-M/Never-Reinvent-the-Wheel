import type { Candidate, IdeaSpec, ScoredCandidate } from "../types.js";
import { SCORE_WEIGHTS } from "../core/options.js";
import { round } from "../util/text.js";
import { assessEvidence } from "./evidence.js";
import { assessFit } from "./fit.js";
import { assessIntegration } from "./integration.js";
import { assessMaturity } from "./maturity.js";

export { assessEvidence, licenseClassOf } from "./evidence.js";
export { assessFit } from "./fit.js";
export { assessIntegration } from "./integration.js";
export { assessMaturity } from "./maturity.js";

export function scoreCandidates(
  candidates: Candidate[],
  idea: IdeaSpec,
  now: Date = new Date()
): ScoredCandidate[] {
  const scored = candidates.map((candidate) => {
    const fit = assessFit(candidate, idea);
    const maturity = assessMaturity(candidate, now);
    const integration = assessIntegration(candidate, idea);
    const evidence = assessEvidence(candidate, idea);
    const integrationValue = 100 - (integration.cost - 1) * 25;
    const reuseScore = round(
      SCORE_WEIGHTS.fit * fit.score +
        SCORE_WEIGHTS.maturity * maturity.score +
        SCORE_WEIGHTS.integration * integrationValue
    );
    return { rank: 0, candidate, fit, maturity, integration, evidence, reuseScore };
  });

  return scored
    .sort(
      (a, b) =>
        b.fit.score - a.fit.score ||
        b.maturity.score - a.maturity.score ||
        b.reuseScore - a.reuseScore
    )
    .map((entry, index) => ({ ...entry, rank: index + 1 }));
}
