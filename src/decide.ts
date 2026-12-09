import type {
  AuditReport,
  AuditSnapshot,
  ConfidenceBlock,
  RuleCheck,
  ScoredCandidate,
  Verdict,
} from "./types.js";
import { LIMITATIONS, SCORE_WEIGHTS, THRESHOLDS, TOOL_VERSION } from "./core/options.js";
import { scoreCandidates } from "./score/index.js";
import { clamp, round } from "./util/text.js";
import { daysSince } from "./util/time.js";

function passCheck(
  id: string,
  label: string,
  pass: boolean,
  actual: string,
  expected: string,
  detail?: string
): RuleCheck {
  return { id, label, pass, actual, expected, detail };
}

function confidenceLevel(score: number): "low" | "medium" | "high" {
  if (score >= 0.75) return "high";
  if (score >= 0.55) return "medium";
  return "low";
}

function buildConfidence(
  snapshot: AuditSnapshot,
  top: ScoredCandidate | undefined,
  scored: ScoredCandidate[],
  platformErrors: number,
  inspected: number
): ConfidenceBlock {
  let score = 0.82;
  const reasons: string[] = [];

  if (snapshot.notes.includes("github-unauthenticated")) {
    score -= 0.06;
    reasons.push("GitHub requests were unauthenticated, so inspection breadth was reduced.");
  }
  if (platformErrors > 0) {
    score -= Math.min(0.12, platformErrors * 0.06);
    reasons.push(`${platformErrors} platform collector(s) failed; the comparison is partial.`);
  }
  if (inspected < 3) {
    score -= 0.08;
    reasons.push(`Only ${inspected} candidate(s) received source inspection.`);
  }
  if (top && top.evidence.capability !== "implementation") {
    score -= 0.1;
    reasons.push("The top candidate's capability is not verified at implementation level.");
  }
  if (top && !top.evidence.executable) {
    score -= 0.06;
    reasons.push("The top candidate has no executable evidence (tests+CI, release, or package).");
  }
  if (top && top.fit.score < 60) {
    score -= 0.08;
    reasons.push("The best fit score is below 60, so the match itself is uncertain.");
  }
  const rival = top ? scored.find((candidate) => candidate !== top) : undefined;
  if (top && rival && top.fit.score - rival.fit.score < THRESHOLDS.marginForHighConfidence) {
    score -= 0.07;
    reasons.push("The leading candidate is not clearly separated from the runner-up.");
  }
  if (scored.length < 3) {
    score -= 0.05;
    reasons.push("Fewer than three candidates were scored.");
  }
  if (top && top.maturity.score < 40) {
    score -= 0.05;
    reasons.push("The top candidate's maturity score is low.");
  }

  const bounded = round(clamp(score, 0.2, 0.95), 2);
  if (reasons.length === 0) {
    reasons.push("Evidence coverage, source inspection, and candidate separation all look healthy.");
  }
  return { level: confidenceLevel(bounded), score: bounded, reasons };
}

function complementaryPair(
  scored: ScoredCandidate[],
  snapshot: AuditSnapshot
): [ScoredCandidate, ScoredCandidate] | undefined {
  const blocks = snapshot.idea.capabilities.map((block) => block.label);
  if (blocks.length < 2) return undefined;
  const strong = scored.filter((candidate) => candidate.fit.score >= 50).slice(0, 5);

  for (let i = 0; i < strong.length; i += 1) {
    for (let j = i + 1; j < strong.length; j += 1) {
      const left = strong[i];
      const right = strong[j];
      if (!left || !right) continue;
      const leftCovers = blocks.filter((block) => (left.fit.capabilityCoverage[block] ?? 0) >= 0.5);
      const rightCovers = blocks.filter((block) => (right.fit.capabilityCoverage[block] ?? 0) >= 0.5);
      const union = new Set([...leftCovers, ...rightCovers]);
      if (
        union.size === blocks.length &&
        leftCovers.length < blocks.length &&
        rightCovers.length < blocks.length
      ) {
        return [left, right];
      }
    }
  }
  return undefined;
}

function buildGaps(top: ScoredCandidate | undefined, snapshot: AuditSnapshot): string[] {
  const gaps: string[] = [];
  if (!top) {
    for (const block of snapshot.idea.capabilities) {
      gaps.push(`No candidate covered "${block.label}".`);
    }
    return gaps;
  }
  for (const block of snapshot.idea.capabilities) {
    const coverage = top.fit.capabilityCoverage[block.label] ?? 0;
    if (coverage < 0.5) {
      gaps.push(
        `"${block.label}" is only ${Math.round(coverage * 100)}% covered by ${top.candidate.name}.`
      );
    }
  }
  if (top.evidence.capability !== "implementation") {
    gaps.push(`${top.candidate.name} has ${top.evidence.capability} evidence, not verified implementation.`);
  }
  return gaps;
}

function buildRisks(
  top: ScoredCandidate | undefined,
  snapshot: AuditSnapshot,
  scored: ScoredCandidate[],
  platformErrors: number,
  compose: boolean
): string[] {
  const risks: string[] = [];
  if (!top) return ["No candidate is strong enough to evaluate."];
  if (
    top.candidate.licenseClass === "strong-copyleft" ||
    top.candidate.licenseClass === "unknown" ||
    top.candidate.licenseClass === "none"
  ) {
    risks.push(`${top.candidate.name} uses ${top.candidate.license ?? "no license"}, which needs legal review before adoption.`);
  }
  if (top.candidate.signals.isArchived) {
    risks.push(`${top.candidate.name} is archived upstream.`);
  }
  const age = daysSince(top.candidate.latestReleaseAt ?? top.candidate.updatedAt);
  if (age !== undefined && age > 365) {
    risks.push(`${top.candidate.name} has had no release or push for ${age} days.`);
  }
  if (top.integration.cost >= 4) {
    risks.push(`Integration cost is high (${top.integration.cost}/5): ${top.integration.factors.join("; ")}.`);
  }
  if (platformErrors > 0) {
    risks.push("One or more platforms failed; a better candidate may be missing from the comparison.");
  }
  const rival = scored.find((candidate) => candidate !== top);
  if (rival && top.fit.score - rival.fit.score < THRESHOLDS.marginForHighConfidence) {
    risks.push(
      `The runner-up ${rival.candidate.name} is within ${Math.round(
        top.fit.score - rival.fit.score
      )} fit points; the ranking is not decisive.`
    );
  }
  const higherFit = scored[0];
  if (higherFit && higherFit !== top) {
    risks.push(
      `${higherFit.candidate.name} has a higher raw fit (${higherFit.fit.score}) but fails an adoption gate (license, integration, or evidence); it was not recommended.`
    );
  }
  if (snapshot.idea.typeWasInferred) {
    risks.push(`Idea type was inferred as "${snapshot.idea.type}"; pass --type to override if this is wrong.`);
  }
  if (snapshot.idea.exclusions.length > 0) {
    risks.push(`Exclusions were extracted as: ${snapshot.idea.exclusions.join(", ")}. Verify they are correct.`);
  }
  if (compose) {
    risks.push("A composed solution adds a seam contract and two upgrade paths; budget for integration work.");
  }
  return risks;
}

function buildNextActions(
  verdict: Verdict,
  top: ScoredCandidate | undefined,
  snapshot: AuditSnapshot,
  composePair: [ScoredCandidate, ScoredCandidate] | undefined
): string[] {
  if (verdict === "adopt" && top) {
    return [
      `Run a one-day spike: install ${top.candidate.signals.publishedPackage ?? top.candidate.name} and wire the "${snapshot.idea.capabilities[0]?.label ?? snapshot.idea.keywords[0] ?? "core"}" path.`,
      `Verify the top three gaps against ${top.candidate.name} before deleting any internal plan.`,
      "Record the adoption decision and the license obligations in the architecture decision record.",
    ];
  }
  if (verdict === "fork_compose" && composePair) {
    const [left, right] = composePair;
    return [
      `Define the seam contract between ${left.candidate.name} and ${right.candidate.name} before writing code.`,
      `Use ${left.candidate.name} for the capabilities it covers best; do not wrap it behind an abstraction layer until a second implementation exists.`,
      `Use ${right.candidate.name} only for the uncovered capability, and pin both versions.`,
      "Time-box a spike to one week; if the seam needs more than 200 lines of glue, fall back to build.",
    ];
  }
  if (verdict === "fork_compose" && top) {
    return [
      `Fork ${top.candidate.name} at its latest release or pin the dependency; do not fork a moving main branch.`,
      `Keep the upstream module boundaries that already match "${snapshot.idea.capabilities[0]?.label ?? "the core capability"}"; replace only the uncovered path.`,
      "Set a monthly upstream-diff budget before committing; an unmaintained fork is worse than a build.",
      "Re-run `nrtw audit` after the spike with the same idea text to compare verdicts.",
    ];
  }
  if (verdict === "build") {
    return [
      `Write the smallest capability spec for: ${snapshot.idea.capabilities.map((block) => block.label).join(", ")}.`,
      "Reuse commodity subcomponents (auth, storage, queue) even though the core is bespoke.",
      "Set a two-week checkpoint; if more than half the work is commodity plumbing, re-run the audit with narrower keywords.",
    ];
  }
  return [
    "Set GITHUB_TOKEN and re-run with `--inspect-limit 5` so more candidates receive source inspection.",
    "Narrow the idea into two or three capability phrases, then run one audit per phrase.",
    "If the top candidate still lacks implementation evidence, read its entrypoints manually before deciding.",
  ];
}

function buildHeadline(
  verdict: Verdict,
  top: ScoredCandidate | undefined,
  composePair: [ScoredCandidate, ScoredCandidate] | undefined
): string {
  if (verdict === "adopt" && top) {
    return `Adopt ${top.candidate.name} — ${top.fit.score} fit, ${top.maturity.score} maturity, ${top.evidence.level} evidence.`;
  }
  if (verdict === "fork_compose" && composePair) {
    return `Compose ${composePair[0].candidate.name} + ${composePair[1].candidate.name} — no single project covers the whole idea.`;
  }
  if (verdict === "fork_compose" && top) {
    return `Fork or pin ${top.candidate.name} — close fit, but adoption gates are not met.`;
  }
  if (verdict === "build") {
    return "Build from scratch — no candidate clears the reuse bar.";
  }
  if (top) {
    return `Pause — ${top.candidate.name} looks promising but the evidence is not strong enough to adopt.`;
  }
  return "Pause — not enough evidence to make a build-vs-buy call.";
}

function buildSummary(
  verdict: Verdict,
  top: ScoredCandidate | undefined,
  snapshot: AuditSnapshot,
  scored: ScoredCandidate[],
  platformErrors: number
): string {
  const platformText = `${snapshot.platforms.filter((platform) => platform.status === "ok").length}/${snapshot.platforms.length}`;
  const base = `Searched ${platformText} platforms and scored ${scored.length} candidates for "${snapshot.idea.raw}".`;
  if (verdict === "adopt" && top) {
    return `${base} ${top.candidate.name} clears every gate: fit ${top.fit.score}/100, maturity ${top.maturity.score}/100, integration cost ${top.integration.cost}/5, and implementation-level capability evidence. The main trade-off is the gaps listed below, not the existence of a viable upstream.`;
  }
  if (verdict === "fork_compose") {
    return `${base} Reuse pressure is real, but no candidate is safe to adopt as-is. The recommended path is to fork or compose rather than build the commodity layer from scratch.`;
  }
  if (verdict === "build") {
    return `${base} The best fit is below the reuse bar, so building is cheaper than forcing an upstream that does not match the idea. This is a fit verdict, not a claim that no similar project exists.`;
  }
  if (top) {
    return `${base} ${top.candidate.name} has the strongest signal, but capability evidence is only "${top.evidence.capability}"${platformErrors > 0 ? " and some platforms failed" : ""}. The honest output is to pause and verify, not to guess.`;
  }
  return `${base} No candidate survived scoring, so the audit cannot make a defensible call.`;
}

function adoptionScore(candidate: ScoredCandidate): number {
  return candidate.fit.score * 0.6 + candidate.maturity.score * 0.4;
}

function incrementsAllGates(candidate: ScoredCandidate): boolean {
  return (
    candidate.fit.score >= THRESHOLDS.adoptFit &&
    candidate.maturity.score >= THRESHOLDS.adoptMaturity &&
    candidate.evidence.capability === "implementation" &&
    candidate.evidence.executable &&
    candidate.integration.cost <= THRESHOLDS.adoptIntegration &&
    (candidate.candidate.licenseClass === "permissive" ||
      candidate.candidate.licenseClass === "weak-copyleft")
  );
}

export function decide(snapshot: AuditSnapshot, now: Date = new Date(snapshot.generatedAt)): AuditReport {
  const scored = scoreCandidates(snapshot.candidates, snapshot.idea, now);
  const fitTop = scored[0];
  const platformsOk = snapshot.platforms.filter((platform) => platform.status === "ok").length;
  const platformErrors = snapshot.platforms.filter((platform) => platform.status === "error").length;
  const inspected = snapshot.candidates.filter(
    (candidate) => candidate.keyFiles.length > 0 || candidate.signals.hasManifest
  ).length;

  const adoptable = scored.filter(incrementsAllGates);
  const adoptWinner = adoptable.sort((a, b) => adoptionScore(b) - adoptionScore(a))[0];
  const top = adoptWinner ?? fitTop;

  const licenseOk =
    top !== undefined &&
    (top.candidate.licenseClass === "permissive" || top.candidate.licenseClass === "weak-copyleft");
  const adoptGates = top
    ? {
        candidates: snapshot.candidates.length > 0,
        platforms: platformsOk > 0,
        fit: top.fit.score >= THRESHOLDS.adoptFit,
        maturity: top.maturity.score >= THRESHOLDS.adoptMaturity,
        implementation: top.evidence.capability === "implementation",
        executable: top.evidence.executable,
        integration: top.integration.cost <= THRESHOLDS.adoptIntegration,
        license: licenseOk,
      }
    : {
        candidates: false,
        platforms: platformsOk > 0,
        fit: false,
        maturity: false,
        implementation: false,
        executable: false,
        integration: false,
        license: false,
      };

  const adoptWins = Boolean(adoptWinner);
  const composePair = top && top.fit.score < THRESHOLDS.adoptFit ? complementaryPair(scored, snapshot) : undefined;

  let verdict: Verdict;
  let verdictReason: NonNullable<AuditReport["verdictReason"]>;
  let composeMode: "fork" | "compose" | undefined;

  if (snapshot.candidates.length === 0) {
    verdict = "insufficient_evidence";
    verdictReason = "no_candidates";
  } else if (platformsOk === 0) {
    verdict = "insufficient_evidence";
    verdictReason = "collection_failed";
  } else if (!top || top.fit.score < THRESHOLDS.buildFit) {
    verdict = "build";
    verdictReason = "no_credible_fit";
  } else if (adoptWins) {
    verdict = "adopt";
    verdictReason = "clear_winner";
  } else if (
    top.fit.score >= THRESHOLDS.reuseFit &&
    top.maturity.score >= THRESHOLDS.reuseMaturity &&
    top.evidence.executable &&
    (top.evidence.capability === "implementation" || top.evidence.capability === "structure")
  ) {
    verdict = "fork_compose";
    composeMode = composePair ? "compose" : "fork";
    verdictReason = composePair ? "complementary_candidates" : "close_but_costly";
  } else if (
    top.fit.score >= THRESHOLDS.adoptFit &&
    (top.evidence.capability !== "implementation" || !top.evidence.executable)
  ) {
    verdict = "insufficient_evidence";
    verdictReason = "unverified_fit";
  } else {
    verdict = "build";
    verdictReason = "no_credible_fit";
  }

  const confidence = buildConfidence(snapshot, top, scored, platformErrors, inspected);
  const gaps = buildGaps(top, snapshot);
  const risks = buildRisks(top, snapshot, scored, platformErrors, Boolean(composePair));
  const nextActions = buildNextActions(verdict, top, snapshot, composePair);
  const headline = buildHeadline(verdict, top, composePair);
  const summary = buildSummary(verdict, top, snapshot, scored, platformErrors);

  const ruleTrace: RuleCheck[] = [
    passCheck(
      "candidates_found",
      "Candidates found",
      snapshot.candidates.length > 0,
      String(snapshot.candidates.length),
      "≥ 1"
    ),
    passCheck("platforms_ok", "At least one platform responded", platformsOk > 0, `${platformsOk}/${snapshot.platforms.length}`, "≥ 1"),
    passCheck(
      "inspected",
      "Source inspection performed",
      inspected > 0,
      `${inspected} candidate(s)`,
      "≥ 1"
    ),
    passCheck(
      "top_fit",
      "Best fit clears the reuse bar",
      (top?.fit.score ?? 0) >= THRESHOLDS.reuseFit,
      String(top?.fit.score ?? 0),
      `≥ ${THRESHOLDS.reuseFit}`
    ),
    passCheck(
      "adopt_fit",
      "Best fit clears the adoption bar",
      adoptGates.fit,
      String(top?.fit.score ?? 0),
      `≥ ${THRESHOLDS.adoptFit}`
    ),
    passCheck(
      "adopt_maturity",
      "Maturity clears the adoption bar",
      adoptGates.maturity,
      String(top?.maturity.score ?? 0),
      `≥ ${THRESHOLDS.adoptMaturity}`
    ),
    passCheck(
      "implementation_evidence",
      "Capability verified in code",
      adoptGates.implementation,
      top?.evidence.capability ?? "none",
      "implementation"
    ),
    passCheck(
      "executable_evidence",
      "Runnable or shipped artifact",
      adoptGates.executable,
      String(top?.evidence.executable ?? false),
      "true"
    ),
    passCheck(
      "integration_cost",
      "Integration cost acceptable",
      adoptGates.integration,
      `${top?.integration.cost ?? 0}/5`,
      `≤ ${THRESHOLDS.adoptIntegration}/5`
    ),
    passCheck(
      "license",
      "License allows adoption",
      adoptGates.license,
      top?.candidate.licenseClass ?? "unknown",
      "permissive or weak-copyleft",
      top?.candidate.license
    ),
  ];

  return {
    schemaVersion: 1,
    toolVersion: TOOL_VERSION,
    generatedAt: now.toISOString(),
    idea: snapshot.idea,
    options: snapshot.options,
    verdict,
    verdictReason,
    composeMode,
    confidence,
    headline,
    summary,
    primary: top,
    alternatives: scored.filter((candidate) => candidate !== top).slice(0, 3),
    leaderboard: scored.slice(0, 10),
    ruleTrace,
    gaps,
    risks,
    nextActions,
    search: {
      queries: snapshot.queries,
      platforms: snapshot.platforms,
      inspectedCandidates: inspected,
      candidatesConsidered: snapshot.candidates.length,
    },
    totals: {
      candidatesConsidered: snapshot.candidates.length,
      candidatesScored: scored.length,
      platformsOk,
    },
    methodology: {
      weights: SCORE_WEIGHTS,
      thresholds: THRESHOLDS,
      evidenceModel:
        "Capability evidence is graded none → claim → structure → implementation; executable evidence and adoption are tracked as orthogonal signals. Adoption requires implementation-level capability evidence plus executable evidence.",
    },
    limitations: LIMITATIONS,
  };
}
