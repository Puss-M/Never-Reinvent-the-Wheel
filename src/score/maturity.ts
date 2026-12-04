import type { Candidate, MaturityAssessment } from "../types.js";
import { clamp, formatCompactNumber, round } from "../util/text.js";
import { daysSince, newestDate } from "../util/time.js";

function maintenanceScore(days: number | undefined, releaseCount: number): number {
  if (days === undefined) return 8;
  let score: number;
  if (days <= 30) score = 40;
  else if (days <= 90) score = 34;
  else if (days <= 180) score = 26;
  else if (days <= 365) score = 16;
  else if (days <= 730) score = 6;
  else score = 0;
  if (days <= 365 && releaseCount >= 5) score = Math.min(40, score + 5);
  return score;
}

function adoptionScore(candidate: Candidate): { score: number; facts: string[] } {
  const stars = candidate.metrics.stars ?? 0;
  const downloads = candidate.metrics.downloadsLastMonth ?? 0;
  const likes = candidate.metrics.likes ?? 0;
  const images = candidate.metrics.images ?? 0;

  let starsScore = 0;
  if (stars >= 20_000) starsScore = 15;
  else if (stars >= 5_000) starsScore = 14;
  else if (stars >= 1_000) starsScore = 12;
  else if (stars >= 200) starsScore = 8;
  else if (stars >= 50) starsScore = 4;

  let downloadsScore = 0;
  if (downloads >= 1_000_000) downloadsScore = 15;
  else if (downloads >= 100_000) downloadsScore = 13;
  else if (downloads >= 10_000) downloadsScore = 10;
  else if (downloads >= 1_000) downloadsScore = 6;
  else if (downloads >= 100) downloadsScore = 3;

  let likesScore = 0;
  if (likes >= 1_000) likesScore = 8;
  else if (likes >= 100) likesScore = 5;
  else if (likes >= 20) likesScore = 2;

  const imageScore = images >= 10_000 ? 8 : images >= 1_000 ? 5 : images >= 100 ? 2 : 0;
  const best = Math.max(starsScore, downloadsScore, likesScore, imageScore);
  const multiSignal = [starsScore, downloadsScore, likesScore, imageScore].filter((value) => value > 0).length;
  const score = Math.min(25, best + (multiSignal >= 2 ? 4 : 0));

  const facts: string[] = [];
  if (stars > 0) facts.push(`${formatCompactNumber(stars)} stars`);
  if (downloads > 0) facts.push(`${formatCompactNumber(downloads)} downloads/month`);
  if (likes > 0) facts.push(`${formatCompactNumber(likes)} likes`);
  if (images > 0) facts.push(`${formatCompactNumber(images)} dataset images`);
  return { score, facts };
}

export function assessMaturity(candidate: Candidate, now: Date = new Date()): MaturityAssessment {
  const newest = newestDate(candidate.updatedAt, candidate.latestReleaseAt);
  const days = daysSince(newest, now);
  const releaseCount = candidate.metrics.releaseCount ?? 0;

  const maintenance = maintenanceScore(days, releaseCount);
  const adoption = adoptionScore(candidate);

  let completeness = 0;
  const completenessFacts: string[] = [];
  if (candidate.license) {
    completeness += 4;
    completenessFacts.push(`license ${candidate.license}`);
  }
  if (candidate.signals.hasManifest) {
    completeness += 3;
    completenessFacts.push("manifest");
  }
  if (candidate.signals.hasTests) {
    completeness += 4;
    completenessFacts.push("tests");
  }
  if (candidate.signals.hasCI) {
    completeness += 3;
    completenessFacts.push("CI");
  }
  if (candidate.signals.hasDocs) {
    completeness += 3;
    completenessFacts.push("docs");
  }
  if (candidate.signals.hasReleases) {
    completeness += 3;
    completenessFacts.push("releases");
  }
  completeness = Math.min(20, completeness);

  let ecosystem = 0;
  const ecosystemFacts: string[] = [];
  if (candidate.signals.publishedPackage) {
    ecosystem += 6;
    ecosystemFacts.push(`published (${candidate.signals.packageEcosystems.join("/") || "registry"})`);
  }
  if (candidate.homepage) {
    ecosystem += 3;
    ecosystemFacts.push("homepage");
  }
  if (candidate.topics.length >= 3) {
    ecosystem += 2;
  }
  if (candidate.signals.packageEcosystems.length >= 2) {
    ecosystem += 4;
  }
  ecosystem = Math.min(15, ecosystem);

  const componentFacts = [
    days === undefined ? "unknown last activity" : `updated ${days} days ago`,
    ...adoption.facts,
    ...completenessFacts,
    ...ecosystemFacts,
  ];

  let penalty = 0;
  if (candidate.signals.isArchived) penalty += 30;
  if (!candidate.license) penalty += 6;
  if (days !== undefined && days > 730) penalty += 10;
  if ((candidate.signals.treeFileCount ?? 0) > 0 && (candidate.signals.treeFileCount ?? 0) < 20) penalty += 5;
  if (candidate.signals.isNoise) penalty += 20;

  const score = clamp(maintenance + adoption.score + completeness + ecosystem - penalty, 0, 100);

  return {
    score: round(score),
    components: {
      maintenance,
      adoption: adoption.score,
      completeness,
      ecosystem,
      penalty,
    },
    facts: componentFacts,
  };
}
