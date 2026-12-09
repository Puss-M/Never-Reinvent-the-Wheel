// Paired ranking experiment. Never alter the source captures or the scoring rules.
import type { AuditSnapshot, BenchmarkCase, Candidate } from "../types.js";
import { auditSnapshot } from "../audit.js";

import { matchLabel } from "./identity.js";

export function starsOrder(candidates: Candidate[]): string[] {
  return [...candidates].sort((a, b) => {
    const diff = (b.metrics.stars ?? -1) - (a.metrics.stars ?? -1);
    return diff || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0);
  }).map(c => c.name);
}

export function rankHits(names: string[], labels: string[]): [boolean, boolean] | null {
  if (!labels.length) return null;
  const hit = (name: string) => labels.some(l => matchLabel(name, l));
  return [names.slice(0, 1).some(hit), names.slice(0, 3).some(hit)];
}

export function compareCase(c: BenchmarkCase, raw: AuditSnapshot) {
  // GitHub stars don't have a comparable meaning on PyPI, npm, or Hugging Face.
  const candidates = raw.candidates.filter(x => x.platform === "github");
  const report = auditSnapshot({ ...raw, candidates });
  const nrtw = report.leaderboard.map(x => x.candidate.name);
  const stars = starsOrder(candidates);
  return { id: c.id, size: candidates.length, nrtw: nrtw.slice(0, 3), stars: stars.slice(0, 3),
    nrtwHits: rankHits(nrtw, c.acceptableCandidates), starsHits: rankHits(stars, c.acceptableCandidates),
    abstained: report.verdict === "insufficient_evidence" };
}
