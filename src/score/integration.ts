import type { Candidate, IdeaSpec, IntegrationAssessment } from "../types.js";
import { clamp, round } from "../util/text.js";

const MAINSTREAM_LANGUAGES = new Set([
  "TypeScript", "JavaScript", "Python", "Go", "Rust", "Java", "C#", "PHP", "Ruby", "Kotlin", "Swift",
]);

export function assessIntegration(candidate: Candidate, idea: IdeaSpec): IntegrationAssessment {
  let cost = 3;
  const factors: string[] = ["baseline 3"];

  const readme = (candidate.readmeExcerpt ?? "").toLowerCase();
  const hasInstallPath = /(?:npm (?:i|install)|pnpm add|yarn add|pip install|poetry add|go get|cargo add|docker run|quick ?start|installation|getting started)/i.test(
    readme
  );
  if (hasInstallPath) {
    cost -= 1;
    factors.push("-1 documented install/quickstart path");
  }

  const languageFriendly =
    candidate.sourceType === "package" ||
    (candidate.language !== undefined && MAINSTREAM_LANGUAGES.has(candidate.language));
  if (languageFriendly) {
    cost -= 1;
    factors.push("-1 mainstream or packaged integration surface");
  } else if (candidate.language) {
    cost += 1;
    factors.push(`+1 language ${candidate.language} is outside the mainstream set`);
  }

  if ((candidate.signals.treeFileCount ?? 0) > 3_000) {
    cost += 1;
    factors.push("+1 very large source tree (>3000 files)");
  }
  if (candidate.signals.isMonorepo) {
    cost += 1;
    factors.push("+1 monorepo layout");
  }
  if (!candidate.signals.publishedPackage && candidate.sourceType === "repository") {
    cost += 1;
    factors.push("+1 no published package; source integration required");
  }
  if (candidate.licenseClass === "strong-copyleft" || candidate.licenseClass === "none") {
    cost += 1;
    factors.push("+1 restrictive or missing license");
  }
  if (candidate.signals.hasExamples) {
    cost -= 1;
    factors.push("-1 examples available");
  }
  if (idea.type === "ai" && candidate.sourceType === "repository") {
    cost += 1;
    factors.push("+1 AI repo requires model/runtime setup");
  }

  return { cost: round(clamp(cost, 1, 5)), factors };
}
