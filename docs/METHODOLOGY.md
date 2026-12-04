# Methodology

This document describes how nrtw turns search results into a verdict. The goal is not to predict what a human would choose; it is to make every step inspectable and repeatable.

## 1. Idea framing

`parseIdea` lowercases and tokenizes the request, removes generic words ("build", "platform", "self-hosted", "my"), and produces:

- **keywords**: content tokens, in order, capped at 16. Generic plumbing words such as `json`, `schema`, `file`, `format`, and `internal` receive weight 1 instead of 3, so a proprietary-format idea is not satisfied by a generic converter.
- **synonym groups**: each primary keyword owns a set of aliases. A synonym is assigned to exactly one primary term, so a single token cannot satisfy multiple capabilities.
- **capabilities**: the idea split on "and", "with", "plus", "including", and semicolons. Used for gap analysis and compose detection.
- **exclusions**: phrases after "without", "no", "avoid", "excluding". Matching candidates receive a fit penalty.

Type (`software`, `ai`, `mixed`) and kind (`library`, `cli`, `app`, `service`, `any`) are inferred unless the user overrides them.

## 2. Retrieval

GitHub is mandatory and first. The search plan is:

1. A narrow text query: `(keyword1 OR keyword2 OR ...) in:name,description`.
2. A synonym-expanded text query. GitHub rejects more than five AND/OR/NOT operators, so this is capped at six terms; specific terms get their synonyms first.
3. Up to four `topic:` queries for topic-shaped keywords, ordered by a curated priority list.
4. Up to two **anchor queries**: reviewed domain terms such as `sam2`, `whisper`, `keycloak`, `bullmq`, or `tiptap`. The top result of each anchor query is guaranteed a comparison slot even if its metadata is sparse; otherwise `facebookresearch/sam2` (no GitHub topics) would be ranked out before inspection.
5. Capability-phrase topics such as `topic:image-segmentation` or `topic:markdown-editor`.
6. Common filters: `stars:>=N pushed:>=date archived:false`.

Each query returns up to 30 repositories. Results are merged by full name and filtered to those with at least one metadata term match. Remaining candidates are ranked by **metadata coverage** — the same coverage model used for final fit, restricted to name, description, and topics. This replaced a star-sorted ranking after it consistently surfaced "awesome" lists and mega-repositories for niche queries.

The anchor vocabulary is intentionally small and versioned in code. It is a recall aid, not a scoring shortcut: an anchored candidate still has to pass every fit and evidence gate.

The top `limit` candidates are kept. The top `inspect-limit` are inspected in depth. Individual query failures are tolerated; the collector only fails if no query succeeds.

## 3. Source inspection

For each inspected repository:

| Signal | How it is derived |
| --- | --- |
| Structure | Recursive tree, root-level manifests, source-file count, monorepo markers |
| Tests | Test/spec paths (`test/`, `__tests__/`, `*_test.go`, `test_*.py`, `*.test.ts`, ...) |
| CI | `.github/workflows/*.yml`, GitLab CI, Travis, Azure Pipelines, Jenkins |
| Releases | Up to 10 GitHub releases, latest tag and date |
| Documentation | `docs/` directory or README longer than 1,500 characters |
| Implementation | Up to three source files selected by entrypoint shape and capability-term matches in the path; content is fetched and matched against the idea's terms |
| Registry | `package.json`, `pyproject.toml`, `setup.py`, `Cargo.toml`; npm/PyPI names are extracted only from non-private manifests |

Registry packages are inspected through published artifacts: jsDelivr file lists and the unpkg entry file. A package without an inspected entry file stays at `structure` evidence.

## 4. Evidence model

The original five-level ladder is implemented as a three-level capability scale plus two orthogonal signals:

```text
capability:  none → claim → structure → implementation
runnable:    tests+CI, release, or published artifact
adopted:     stars, downloads, likes, or dataset images above a floor
```

`execution` is displayed when capability is `implementation` **and** the candidate is runnable. Adoption is never used as proof of capability. This prevents the two classic errors: a polished README treated as implementation, and a popular project treated as a fit.

Adoption requires `implementation` + runnable. A `structure`-only candidate can at most reach fork/compose.

## 5. Fit score

Fit is weighted keyword coverage:

1. For each primary keyword, choose the strongest matching field across the keyword and its owned synonyms.
2. Field strengths: name `1.0`, topics `0.85`, description `0.65`, inspected key files `0.6`, README `0.35`.
3. `coverage = Σ(keyword weight × best strength) / Σ(keyword weight)`, where generic plumbing terms carry weight 1 and capability terms carry weight 3.
4. `fit = 100 × clamp(coverage^1.25 × 1.05 + phrase bonus + implementation bonus − penalties)`.

Penalties cover tutorial/list/template patterns, archived repositories, excluded terms, library-for-service mismatches, missing descriptions, and AI assets for software ideas. The exponent is intentionally above 1: matching one of four capabilities should not clear the reuse bar.

## 6. Maturity score

| Component | Max | Inputs |
| --- | ---: | --- |
| Maintenance | 40 | Days since last push/release, release cadence |
| Adoption | 25 | Log-bucketed stars, downloads, likes, dataset images |
| Completeness | 20 | License, manifest, tests, CI, docs, releases |
| Ecosystem | 15 | Published package, homepage, topics, multi-registry presence |
| Penalties | — | Archived, missing license, stale >2 years, tiny tree, tutorial pattern |

Maturity is a quality prior, not a fit signal.

## 7. Integration cost

Cost starts at 3 (1 = easy, 5 = expensive). It decreases for a documented install path, a mainstream language or published package, and examples. It increases for huge trees, monorepos, source-only integration, restrictive licenses, and AI runtime setup.

## 8. Decision gates

| Gate | Threshold |
| --- | --- |
| Adoption fit | ≥ 70 |
| Adoption maturity | ≥ 60 |
| Adoption integration | ≤ 3/5 |
| Implementation evidence | required |
| Runnable evidence | required |
| License | permissive or weak copyleft |
| Reuse (fork/compose) fit | ≥ 52 |
| Reuse maturity | ≥ 40 |
| Credible fit (otherwise build) | ≥ 45 |

All adoption gates must pass. When several candidates pass, the winner maximizes `0.6 × fit + 0.4 × maturity`, not raw fit. A higher-fit candidate that fails a gate (for example, an unknown license) is reported as a risk instead of becoming the recommendation.

Verdicts:

- **adopt**: an adoptable candidate exists.
- **fork_compose**: reuse pressure is real but no candidate is adoptable; `compose` is selected when two strong candidates cover complementary capability blocks.
- **build**: the best fit is below the reuse bar.
- **insufficient_evidence**: no candidates, all collectors failed, or high fit without implementation/runnable evidence. Abstaining is intentional.

## 9. Confidence

Confidence starts at 0.82 and is reduced for unauthenticated GitHub access, platform failures, fewer than three inspected candidates, non-implementation evidence, missing runnable evidence, fit below 60, a close runner-up, fewer than three scored candidates, or low maturity. It is bounded to 0.20–0.95 and reported with every deduction.

## 10. Benchmark

The benchmark uses labeled cases with an **acceptable set** rather than a single canonical answer. Multiple upstreams can be correct for "authentication" or "job queue"; scoring only one of them would measure name recall, not decision quality.

Metrics:

- **verdict accuracy**: exact match between expected and produced verdict.
- **top-1 acceptable**: the recommended candidate is in the acceptable set.
- **hit@3**: at least one acceptable candidate appears in the top three.
- **abstention rate**: how often the tool pauses.

Candidate matching is exact by repository full name or basename. Substring matching was removed because it let any repository mentioning `segment-anything` count as the SAM repository. Cases with no acceptable upstream (bespoke build cases) count only toward verdict accuracy.

The current 13-case benchmark reports 100% verdict accuracy, 63.6% top-1 acceptable, and 90.9% hit@3 over the 11 retrieval cases. The gap between verdict accuracy and top-1 recall is intentional: multiple upstreams are valid, and the benchmark rewards finding any of them rather than one preferred brand.

Recorded snapshots pin the search results at a date. The benchmark measures the decision layer reproducibly; it does not claim that the live ecosystem is static.

## 11. Known limitations

- Lexical fit cannot fully separate an OAuth client library from an identity platform; a shape penalty narrows the gap but does not eliminate it.
- GitHub search ranking changes over time. Snapshots make results reproducible, not timeless.
- PyPI keyword discovery is disabled because pypi.org serves a bot challenge; package validation relies on manifests and explicit `--pypi` names.
- License classification uses SPDX identifiers. "Other"/NOASSERTION is treated as unknown, which blocks automatic adoption.
- The tool does not perform a security review, dependency audit, or legal review.
