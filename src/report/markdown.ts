import type { AuditReport, ScoredCandidate } from "../types.js";
import { escapeMarkdownCell, formatCompactNumber, round } from "../util/text.js";
import { daysSince, formatDate } from "../util/time.js";

const VERDICT_LABEL: Record<AuditReport["verdict"], string> = {
  adopt: "ADOPT",
  fork_compose: "FORK / COMPOSE",
  build: "BUILD",
  insufficient_evidence: "PAUSE",
};

function activity(candidate: ScoredCandidate): string {
  const days = daysSince(candidate.candidate.latestReleaseAt ?? candidate.candidate.updatedAt);
  if (days === undefined) return "unknown";
  if (days === 0) return "today";
  return `${days}d ago`;
}

function candidateRow(candidate: ScoredCandidate): string {
  const item = candidate.candidate;
  const adoption =
    item.metrics.stars !== undefined
      ? `${formatCompactNumber(item.metrics.stars)} stars`
      : item.metrics.downloadsLastMonth !== undefined
        ? `${formatCompactNumber(item.metrics.downloadsLastMonth)} dl/mo`
        : item.metrics.likes !== undefined
          ? `${formatCompactNumber(item.metrics.likes)} likes`
          : "—";
  return `| ${candidate.rank} | [${escapeMarkdownCell(item.name)}](${item.url}) | ${candidate.fit.score} | ${candidate.maturity.score} | ${candidate.evidence.level} | ${candidate.integration.cost}/5 | ${adoption} | ${activity(candidate)} |`;
}

function evidenceLedger(candidate: ScoredCandidate): string[] {
  const item = candidate.candidate;
  const lines: string[] = [];
  lines.push(`### ${candidate.rank}. ${item.name} — ${candidate.fit.score}/100 fit`);
  lines.push("");
  lines.push(`- URL: ${item.url}`);
  lines.push(`- Capability evidence: **${candidate.evidence.capability}** (display level: ${candidate.evidence.level})`);
  lines.push(`- Executable evidence: **${candidate.evidence.executable ? "yes" : "no"}**`);
  lines.push(`- Adoption signal: **${candidate.evidence.adopted ? "yes" : "no"}**`);
  lines.push(`- Integration cost: **${candidate.integration.cost}/5** — ${candidate.integration.factors.join("; ")}`);
  lines.push(
    `- Matched terms: ${candidate.fit.matchedTerms.length > 0 ? candidate.fit.matchedTerms.slice(0, 10).join(", ") : "none"}`
  );
  if (candidate.fit.penalties.length > 0) {
    lines.push(`- Fit penalties: ${candidate.fit.penalties.join("; ")}`);
  }
  lines.push("");
  const facts = item.facts.filter((fact) =>
    [
      "capability",
      "structure",
      "implementation",
      "execution",
      "adoption",
      "license",
      "release",
      "package",
      "cross-check",
      "risk",
    ].includes(fact.kind)
  );
  if (facts.length > 0) {
    lines.push("Evidence facts:");
    for (const fact of facts.slice(0, 10)) {
      lines.push(`- \`${fact.kind}\` ${fact.detail}`);
    }
    lines.push("");
  }
  return lines;
}

export function reportToMarkdown(report: AuditReport): string {
  const lines: string[] = [];
  const verdict = VERDICT_LABEL[report.verdict];
  const mode = report.composeMode ? ` (${report.composeMode})` : "";

  lines.push(`# Build vs Buy: ${report.idea.raw}`);
  lines.push("");
  lines.push(`> **Verdict: ${verdict}${mode}** — ${report.headline}`);
  lines.push(">");
  lines.push(
    `> Confidence: **${report.confidence.level}** (${report.confidence.score}) · Type: ${report.idea.type}${
      report.idea.typeWasInferred ? " (inferred)" : ""
    } · Generated: ${report.generatedAt.slice(0, 10)} · nrtw ${report.toolVersion}`
  );
  lines.push("");
  lines.push("## Summary");
  lines.push("");
  lines.push(report.summary);
  lines.push("");

  lines.push("## Candidate comparison");
  lines.push("");
  lines.push("| # | Candidate | Fit | Maturity | Evidence | Integration | Adoption | Activity |");
  lines.push("| --- | --- | ---: | ---: | --- | ---: | --- | --- |");
  const comparison = report.leaderboard.length > 0
    ? report.leaderboard
    : [report.primary, ...report.alternatives].filter(
        (candidate): candidate is ScoredCandidate => Boolean(candidate)
      );
  for (const candidate of comparison) lines.push(candidateRow(candidate));
  lines.push("");
  lines.push(
    `Scores are 0–100. Fit measures capability match; maturity aggregates maintenance, adoption, completeness, and ecosystem signals; integration cost is 1 (easy) to 5 (expensive). ${report.totals.candidatesScored} candidates were scored.`
  );
  lines.push("");

  lines.push("## Why this verdict");
  lines.push("");
  lines.push("### Rule trace");
  lines.push("");
  lines.push("| Gate | Result | Actual | Expected |");
  lines.push("| --- | --- | --- | --- |");
  for (const check of report.ruleTrace) {
    lines.push(
      `| ${check.label} | ${check.pass ? "pass" : "fail"} | ${escapeMarkdownCell(check.actual)} | ${escapeMarkdownCell(check.expected)} |`
    );
  }
  lines.push("");
  lines.push("Confidence audit:");
  for (const reason of report.confidence.reasons) {
    lines.push(`- ${reason}`);
  }
  lines.push("");

  lines.push("## Evidence ledger");
  lines.push("");
  if (report.primary) {
    lines.push(...evidenceLedger(report.primary));
    lines.push("Top alternatives:");
    lines.push("");
    for (const alternative of report.alternatives) {
      lines.push(
        `- ${alternative.rank}. ${alternative.candidate.name} — fit ${alternative.fit.score}, maturity ${alternative.maturity.score}, evidence ${alternative.evidence.capability}, integration ${alternative.integration.cost}/5. ${alternative.candidate.url}`
      );
    }
    lines.push("");
  } else {
    lines.push("No primary candidate survived scoring.");
    lines.push("");
  }

  lines.push("## Gaps vs the idea");
  lines.push("");
  if (report.gaps.length === 0) {
    lines.push("- No capability gap was detected against the parsed idea.");
  } else {
    for (const gap of report.gaps) lines.push(`- ${gap}`);
  }
  lines.push("");

  lines.push("## Risks and unknowns");
  lines.push("");
  if (report.risks.length === 0) {
    lines.push("- No material risk was detected by the current checks.");
  } else {
    for (const risk of report.risks) lines.push(`- ${risk}`);
  }
  lines.push("");

  lines.push("## Next actions");
  lines.push("");
  report.nextActions.forEach((action, index) => {
    lines.push(`${index + 1}. ${action}`);
  });
  lines.push("");

  lines.push("## Search strategy");
  lines.push("");
  lines.push(`- Idea type: \`${report.idea.type}\` (${report.idea.typeWasInferred ? "inferred" : "explicit"})`);
  lines.push(`- Keywords: ${report.idea.keywords.join(", ") || "none"}`);
  lines.push(`- Capability blocks: ${report.idea.capabilities.map((block) => block.label).join(" · ") || "none"}`);
  if (report.idea.exclusions.length > 0) {
    lines.push(`- Exclusions: ${report.idea.exclusions.join(", ")}`);
  }
  lines.push("");
  lines.push("Queries:");
  for (const query of report.search.queries) lines.push(`- \`${query}\``);
  if (report.search.queries.length === 0) lines.push("- No query was recorded.");
  lines.push("");
  lines.push("| Platform | Status | Items | Note |");
  lines.push("| --- | --- | ---: | --- |");
  for (const platform of report.search.platforms) {
    lines.push(
      `| ${platform.platform} | ${platform.status} | ${platform.itemCount} | ${escapeMarkdownCell(platform.message ?? "")} |`
    );
  }
  lines.push("");

  lines.push("## What would change this verdict");
  lines.push("");
  if (report.verdict === "adopt" && report.primary) {
    lines.push(
      `- Adoption stops if fit drops below ${report.methodology.thresholds.adoptFit}, maturity below ${report.methodology.thresholds.adoptMaturity}, implementation evidence disappears, integration cost exceeds ${report.methodology.thresholds.adoptIntegration}/5, or the license becomes strong copyleft.`
    );
    lines.push("- A second candidate within a few points would also weaken the case for a single winner.");
  } else if (report.verdict === "build") {
    lines.push(
      `- Build flips if a candidate reaches fit ≥ ${report.methodology.thresholds.adoptFit}, maturity ≥ ${report.methodology.thresholds.adoptMaturity}, and implementation-level capability evidence.`
    );
    lines.push("- Narrower capability keywords often surface a better upstream than a whole-product query.");
  } else if (report.verdict === "fork_compose") {
    lines.push(
      `- Fork/compose flips to adopt if the primary candidate reaches fit ≥ ${report.methodology.thresholds.adoptFit}, maturity ≥ ${report.methodology.thresholds.adoptMaturity}, integration ≤ ${report.methodology.thresholds.adoptIntegration}/5, and a permissive license.`
    );
    lines.push("- It flips to build if the uncovered capability needs more than a week of glue work.");
  } else {
    lines.push("- Set `GITHUB_TOKEN` and re-run so more candidates receive source inspection.");
    lines.push("- Split the idea into capability phrases and audit each phrase separately.");
  }
  lines.push("");

  lines.push("## Methodology");
  lines.push("");
  lines.push(
    `Reuse score = ${report.methodology.weights.fit} × fit + ${report.methodology.weights.maturity} × maturity + ${report.methodology.weights.integration} × integration. The verdict is gate-based, not a single composite score. ${report.methodology.evidenceModel}`
  );
  lines.push("");
  lines.push("Limitations:");
  for (const limitation of report.limitations) lines.push(`- ${limitation}`);
  lines.push("");
  lines.push("---");
  lines.push(
    `Generated by nrtw ${report.toolVersion} at ${report.generatedAt}. Machine-readable schema: \`schema/report.schema.json\`.`
  );
  lines.push("");

  return lines.join("\n");
}

export function formatConsoleSummary(report: AuditReport): string {
  const verdict = VERDICT_LABEL[report.verdict];
  const primary = report.primary;
  const lines = [
    `${verdict}${report.composeMode ? ` (${report.composeMode})` : ""} — ${report.headline}`,
    primary
      ? `fit ${round(primary.fit.score)} · maturity ${round(primary.maturity.score)} · integration ${primary.integration.cost}/5 · evidence ${primary.evidence.level} · confidence ${report.confidence.level} (${report.confidence.score})`
      : `confidence ${report.confidence.level} (${report.confidence.score})`,
    `${report.totals.candidatesScored} scored · ${report.totals.platformsOk}/${report.search.platforms.length} platforms ok · ${report.search.inspectedCandidates} inspected`,
  ];
  return lines.join("\n");
}

export function formatReportDate(iso: string): string {
  return formatDate(iso);
}
