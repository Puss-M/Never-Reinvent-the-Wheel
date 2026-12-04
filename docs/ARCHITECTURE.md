# Architecture

nrtw is a deterministic pipeline with one boundary that touches the network. Everything after collection is a pure function of a recorded snapshot.

```text
argv
  │
  ▼
parseIdea ──────────────► IdeaSpec (terms, synonym groups, capabilities, exclusions)
  │
  ▼
buildSnapshot
  ├─ GitHub collector ── search → metadata filter → rank → inspect (tree, README, manifests, releases, key files)
  ├─ npm collector ───── registry search → downloads → tarball file list → entry file
  ├─ PyPI collector ──── exact-name validation from manifests and --pypi
  ├─ HF collector ────── models / datasets / spaces
  └─ Roboflow ────────── opt-in, requires an API key
  │
  ▼
mergeCandidateList ───── entity resolution: repository + registry package → one candidate
  │
  ▼
AuditSnapshot ────────── normalized evidence, JSON, versioned
  │
  ▼
scoreCandidates
  ├─ fit           capability coverage × field strength
  ├─ maturity      maintenance + adoption + completeness + ecosystem
  ├─ integration   install path, language, tree size, license
  └─ evidence      claim → structure → implementation, plus executable/adopted
  │
  ▼
decide ───────────────── gate-based verdict + rule trace + confidence + gaps + risks + next actions
  │
  ▼
report ───────────────── Markdown (human) and JSON (agents, CI)
```

## Modules

| Path | Responsibility |
| --- | --- |
| `src/core/idea.ts` | Reframes free text into type, kind, keywords, synonym groups, capabilities, and exclusions. |
| `src/core/options.ts` | Tool version, score weights, decision thresholds, defaults, limitations. |
| `src/http/` | Cache, retries with backoff, timeout, rate-limit detection, stale-cache fallback. |
| `src/collect/github.ts` | Multi-query retrieval, metadata relevance filter, source inspection, key-file evidence. |
| `src/collect/npm.ts` | Registry search, download counts, jsDelivr file list, unpkg entry inspection. |
| `src/collect/pypi.ts` | Exact-name validation (PyPI's web search is bot-protected), pypistats adoption. |
| `src/collect/huggingface.ts` | Model/dataset/space search and detail inspection. |
| `src/collect/merge.ts` | Guards against monorepo and name-collision pollution. |
| `src/score/` | Independent fit, maturity, integration, and evidence assessments. |
| `src/decide.ts` | Gate evaluation, adoptable-winner selection, fork/compose detection, abstention. |
| `src/report/` | Markdown renderer and console summary. |
| `src/benchmark/` | Snapshot-replay benchmark runner and metrics. |

## Why snapshots are normalized evidence

A recording is not a raw HTTP dump. It contains the normalized candidate model: metrics, signals, key-file paths and matched terms, facts, platform status, and the idea specification. This keeps the repository small, avoids storing third-party READMEs wholesale, and makes the decision layer reproducible without network access.

Raw HTTP behavior is tested separately with a mock transport (`test/http.test.ts`): caching, retry, rate-limit errors, and accepted 404s.

## Entity resolution rules

Repository URLs are shared by every package in a monorepo, so URL equality is not identity. A registry package is merged into a repository only when all of these hold:

1. The repository declares the package ecosystem.
2. The package name matches either the repository name or the repository's declared package name.
3. The package clears an adoption floor (npm: ≥1,000 downloads/month; PyPI: ≥2 versions).

The repository always wins for name, description, and README. Registry data contributes metrics, license fallback, version, and a cross-check fact. This prevents a typo-squat or an unrelated monorepo sibling from rewriting the evidence.

## Determinism

- `now` is injected into scoring and decision functions.
- Candidate ranking uses explicit tie-breakers, not locale-dependent comparison.
- The benchmark runs from committed snapshots, so CI does not depend on live search indexes.
- Live audits are reproducible by replaying the snapshot that produced them.

## Extension points

- **New collector**: return `CollectResult` from `src/collect/`, then add it to `PLATFORM_MAP` and the type-to-platform mapping.
- **New score component**: produce a 0–100 assessment and add it to `scoreCandidates` with a documented weight.
- **New gate**: add a `RuleCheck` in `decide.ts` and a threshold in `core/options.ts`; the report renders it automatically.
- **New report format**: consume `AuditReport`; the JSON schema is generated from the same zod contract.
