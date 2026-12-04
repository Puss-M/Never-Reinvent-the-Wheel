import type { Candidate } from "../types.js";
import { licenseClassOf } from "../score/evidence.js";
import { newestDate } from "../util/time.js";
import { uniqueSorted } from "../util/text.js";
import { normalizeRepoUrl, repoNameFromUrl } from "./npm.js";

function dedupeFacts(candidate: Candidate): Candidate["facts"] {
  const seen = new Set<string>();
  const facts: Candidate["facts"] = [];
  for (const fact of candidate.facts) {
    const key = `${fact.kind}:${fact.detail}`;
    if (seen.has(key)) continue;
    seen.add(key);
    facts.push(fact);
  }
  return facts;
}

function isTrustworthyPackage(pkg: Candidate): boolean {
  if (pkg.platform === "npm") return (pkg.metrics.downloadsLastMonth ?? 0) >= 1_000;
  if (pkg.platform === "pypi") return (pkg.metrics.versionCount ?? 0) >= 2;
  return true;
}

function sameRepository(left: Candidate, right: Candidate): boolean {
  const leftRepo = normalizeRepoUrl(left.repoUrl);
  const rightRepo = normalizeRepoUrl(right.repoUrl);
  if (!leftRepo || !rightRepo || leftRepo !== rightRepo) return false;
  const packageCandidate = left.sourceType === "package" ? left : right.sourceType === "package" ? right : undefined;
  const repoCandidate = left.sourceType === "repository" ? left : right.sourceType === "repository" ? right : undefined;
  if (!packageCandidate || !repoCandidate) return false;
  if (!isTrustworthyPackage(packageCandidate)) return false;
  if (!repoCandidate.signals.packageEcosystems.includes(packageCandidate.platform)) return false;

  const declared = repoCandidate.signals.publishedPackage?.toLowerCase();
  const packageName = packageCandidate.name.toLowerCase();
  const repoName = repoNameFromUrl(repoCandidate.repoUrl);

  // Repository URLs are shared by every package in a monorepo. Only merge when
  // the package identity matches the repository identity or its declared package.
  return declared === packageName || repoName === packageName;
}

export function mergePackageIntoRepository(repository: Candidate, pkg: Candidate): Candidate {
  const metrics = { ...repository.metrics };
  for (const [key, value] of Object.entries(pkg.metrics)) {
    if (typeof value !== "number") continue;
    const current = metrics[key as keyof typeof metrics];
    metrics[key as keyof typeof metrics] = Math.max(current ?? 0, value);
  }

  const license = repository.license ?? pkg.license;
  // The repository is the source of truth for identity and documentation.
  // A registry description must never overwrite it.
  const readme = repository.readmeExcerpt ?? pkg.readmeExcerpt;

  const keyFiles = [...repository.keyFiles];
  for (const file of pkg.keyFiles) {
    if (!keyFiles.some((existing) => existing.path === file.path)) keyFiles.push(file);
  }

  const facts = dedupeFacts({
    ...repository,
    facts: [
      ...repository.facts,
      ...pkg.facts,
      {
        kind: "cross-check",
        detail: `Cross-validated on ${pkg.platform} as ${pkg.name}${
          pkg.metrics.downloadsLastMonth !== undefined
            ? ` (${pkg.metrics.downloadsLastMonth} downloads/month)`
            : ""
        }.`,
        url: pkg.url,
      },
    ],
  });

  return {
    ...repository,
    description: repository.description || pkg.description,
    readmeExcerpt: readme,
    license,
    licenseClass: licenseClassOf(license),
    topics: uniqueSorted([...repository.topics, ...pkg.topics]),
    updatedAt: newestDate(repository.updatedAt, pkg.updatedAt),
    latestReleaseAt: newestDate(repository.latestReleaseAt, pkg.latestReleaseAt),
    latestVersion: repository.latestVersion ?? pkg.latestVersion,
    metrics,
    manifestFiles: uniqueSorted([...repository.manifestFiles, ...pkg.manifestFiles]),
    keyFiles,
    signals: {
      ...repository.signals,
      hasManifest: repository.signals.hasManifest || pkg.signals.hasManifest,
      hasTests: repository.signals.hasTests || pkg.signals.hasTests,
      hasCI: repository.signals.hasCI || pkg.signals.hasCI,
      hasDocs: repository.signals.hasDocs || pkg.signals.hasDocs,
      hasReleases: repository.signals.hasReleases || pkg.signals.hasReleases,
      hasExamples: repository.signals.hasExamples || pkg.signals.hasExamples,
      isMonorepo: repository.signals.isMonorepo,
      isArchived: repository.signals.isArchived,
      publishedPackage: repository.signals.publishedPackage ?? pkg.signals.publishedPackage,
      packageEcosystems: uniqueSorted([
        ...repository.signals.packageEcosystems,
        ...pkg.signals.packageEcosystems,
      ]),
      treeFileCount: Math.max(repository.signals.treeFileCount ?? 0, pkg.signals.treeFileCount ?? 0) || undefined,
    },
    facts,
  };
}

export function mergeCandidateList(candidates: Candidate[]): Candidate[] {
  const repositories = new Map<string, Candidate>();
  const packages: Candidate[] = [];

  for (const candidate of candidates) {
    if (candidate.sourceType === "repository" && candidate.repoUrl) {
      const key = normalizeRepoUrl(candidate.repoUrl) ?? candidate.id;
      const existing = repositories.get(key);
      if (existing) {
        repositories.set(key, mergePackageIntoRepository(existing, candidate));
      } else {
        repositories.set(key, candidate);
      }
    } else {
      packages.push(candidate);
    }
  }

  const unmatched: Candidate[] = [];
  for (const pkg of packages) {
    const repoKey = normalizeRepoUrl(pkg.repoUrl);
    const target = repoKey ? repositories.get(repoKey) : undefined;
    if (target && sameRepository(target, pkg)) {
      repositories.set(repoKey as string, mergePackageIntoRepository(target, pkg));
    } else {
      unmatched.push(pkg);
    }
  }

  return [...repositories.values(), ...unmatched];
}
