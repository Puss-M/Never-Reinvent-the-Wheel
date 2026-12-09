# nrtw — Never Reinvent the Wheel

**Build-vs-buy audits for AI coding agents and humans.** GitHub-first evidence, source inspection, deterministic scoring, and an auditable `adopt` / `fork` / `build` verdict.

[![CI](https://github.com/Puss-M/Never-Reinvent-the-Wheel/actions/workflows/ci.yml/badge.svg)](https://github.com/Puss-M/Never-Reinvent-the-Wheel/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/nrtw.svg)](https://www.npmjs.com/package/nrtw)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Node](https://img.shields.io/badge/node-%3E%3D20-brightgreen.svg)](package.json)

Coding agents are very good at writing code from scratch and very bad at checking whether they should. `nrtw` turns that check into a reproducible CLI: it searches the ecosystem, inspects real source code, scores candidates, and emits a decision record with every gate and every piece of evidence exposed.

It is not a prompt. The decision layer is a tested, deterministic function of a recorded evidence snapshot.

## Try a recorded decision (no token)

From a checkout with Node 20+, install the CLI's dependencies and build once.
The replay itself makes no network requests and runs no candidate code.

```sh
npm ci
npm run build
node dist/cli.js audit --replay benchmark/snapshots/markdown-editor.json
```

**What to look for:** the capture from 2026-12-04 yields `fork_compose` for
a collaborative Markdown editor. Read the rule trace before the leaderboard:
a high fit score alone isn't evidence that a library is safe to adopt.
Replay freezes the scoring clock at capture time. It reproduces a historical
decision, not the current state of those repositories.

### Does it beat sorting by stars?

Not on these development fixtures. On the same captured GitHub candidates,
the leaderboard returned an acceptable top result in **7/11** labelled cases
versus **8/11** for star count; top-three hits were **10/11** versus **11/11**.
It won the top spot for collaborative Markdown editors but lost billing and
segmentation. This is a ranking comparison, not a test of GitHub Best Match
or of nrtw’s build-vs-buy verdicts.

[Inspect every case and both lists](docs/CAPTURED_COMPARISON.md) or read the
[billing and segmentation failure analysis](docs/RANKING_FAILURES.md). Regenerate
the same report after building: `node scripts/compare-captured.mjs`.

### Run a fresh search instead

```bash
export GITHUB_TOKEN=$(gh auth token)
npx nrtw audit "self-hosted authentication with OAuth, SSO and RBAC" --type software
```

```text
ADOPT — Adopt logto-io/logto — 91 fit, 79 maturity, execution evidence.
fit 91 · maturity 79 · integration 3/5 · evidence execution · confidence high (0.75)
16 scored · 2/3 platforms ok · 16 inspected
```

## What it does

1. **Reframes the idea** into capabilities, keywords, synonym groups, exclusions, and a product shape (library, CLI, app, service).
2. **Searches GitHub first** with a query plan: narrow text query, synonym-expanded query, topic queries, capability-phrase topics, and a small reviewed anchor vocabulary.
3. **Inspects source**, not just READMEs: recursive tree, root manifests, releases, tests/CI signals, and up to three key implementation files per repository.
4. **Cross-validates registries**: npm search + downloads + published entry file, PyPI exact-name validation, Hugging Face models/datasets/spaces.
5. **Grades evidence** as `claim → structure → implementation`, with `runnable` and `adopted` tracked as separate signals.
6. **Emits one verdict** — `adopt`, `fork_compose`, `build`, or `insufficient_evidence` — plus confidence, rule trace, capability gaps, risks, and next actions.

## Why not just ask an LLM?

Because a prompt cannot show you why it chose a repository, and it cannot be regression-tested. nrtw's decision layer:

- has no network and no model calls;
- produces the same verdict from the same snapshot;
- exposes every gate (`fit ≥ 70`, `maturity ≥ 60`, `integration ≤ 3/5`, implementation evidence, runnable evidence, license);
- abstains when evidence is weak instead of inventing confidence;
- is covered by unit and benchmark tests in CI.

## Sample output

```markdown
# Build vs Buy: self-hosted authentication with OAuth, SSO and RBAC

> **Verdict: ADOPT** — Adopt logto-io/logto — 91 fit, 79 maturity, execution evidence.

## Candidate comparison

| # | Candidate | Fit | Maturity | Evidence | Integration | Adoption |
| --- | --- | ---: | ---: | --- | ---: | --- |
| 1 | goauthentik/authentik | 95 | 74 | execution | 3/5 | 26.6k stars |
| 2 | a466350665/smart-sso | 95 | 65 | execution | 1/5 | 2.3k stars |
| 3 | logto-io/logto | 91 | 79 | execution | 3/5 | 15k stars |
| 4 | apereo/cas | 91 | 76 | execution | 2/5 | 11.4k stars |

## Why this verdict

| Gate | Result | Actual | Expected |
| --- | --- | --- | --- |
| Capability verified in code | pass | implementation | implementation |
| Runnable or shipped artifact | pass | true | true |
| Integration cost acceptable | pass | 3/5 | ≤ 3/5 |
| License allows adoption | pass | weak-copyleft | permissive or weak-copyleft |
```

The full report adds an evidence ledger with inspected file paths, the confidence audit, uncovered capabilities, risks, and concrete next actions. See [`docs/EXAMPLE_REPORT.md`](docs/EXAMPLE_REPORT.md).

## Install

```bash
npm install -g nrtw
# or run without installing
npx nrtw audit "<idea>"
```

Node 20 or newer. No API keys are required, but `GITHUB_TOKEN` raises the GitHub limit from 60 to 5,000 requests/hour and enables deeper inspection of every candidate.

## Try a recorded decision (no token)

From a checkout with Node 20+, install the CLI's dependencies and build once.
The replay itself makes no network requests and runs no candidate code.

```sh
npm ci
npm run build
node dist/cli.js audit --replay benchmark/snapshots/markdown-editor.json
```

**What to look for:** the capture from 2026-12-04 yields `fork_compose` for
a collaborative Markdown editor. Read the rule trace before the leaderboard:
a high fit score alone isn't evidence that a library is safe to adopt.
Replay freezes the scoring clock at capture time. It reproduces a historical
decision, not the current state of those repositories.

### Does it beat sorting by stars?

Not on these development fixtures. On the same captured GitHub candidates,
the leaderboard returned an acceptable top result in **7/11** labelled cases
versus **8/11** for star count; top-three hits were **10/11** versus **11/11**.
It won the top spot for collaborative Markdown editors but lost billing and
segmentation. This is a ranking comparison, not a test of GitHub Best Match
or of nrtw’s build-vs-buy verdicts.

[Inspect every case and both lists](docs/CAPTURED_COMPARISON.md) or read the
[billing and segmentation failure analysis](docs/RANKING_FAILURES.md). Regenerate
the same report after building: `node scripts/compare-captured.mjs`.

### Run a fresh search instead

```bash
export GITHUB_TOKEN=$(gh auth token)     # recommended
export ROBOFLOW_API_KEY=...             # optional, only with --roboflow
```

## Commands

| Command | Purpose |
| --- | --- |
| `nrtw audit "<idea>"` | Collect, score, decide, and print a Markdown report. |
| `nrtw audit "<idea>" --format both --out reports/auth` | Write `reports/auth.md` and `reports/auth.json`. |
| `nrtw audit --replay snapshot.json` | Re-run the decision offline from a recorded snapshot. |
| `nrtw audit "<idea>" --record snapshot.json` | Save the evidence snapshot for replay and regression tests. |
| `nrtw search "<idea>"` | Collect candidates without scoring (debugging). |
| `nrtw benchmark` | Run the labeled benchmark and enforce accuracy gates. |
| `nrtw doctor` | Check tokens, platform reachability, and cache. |
| `nrtw schema` | Emit JSON Schema for the report and snapshot contracts. |

Useful flags: `--type auto|software|ai|mixed`, `--limit`, `--min-stars`, `--inspect-limit`, `--max-age-days`, `--pypi pkg1,pkg2`, `--no-cache`, `--quiet`.

## Verdict model

| Gate | Threshold |
| --- | --- |
| Adoption fit | ≥ 70 |
| Adoption maturity | ≥ 60 |
| Adoption integration cost | ≤ 3/5 |
| Capability evidence | implementation |
| Runnable evidence | tests+CI, release, or published artifact |
| License | permissive or weak copyleft |
| Reuse fit (fork/compose) | ≥ 52 |
| Credible fit (otherwise build) | ≥ 45 |

All adoption gates must pass. When several candidates pass, the winner maximizes `0.6 × fit + 0.4 × maturity`, not raw lexical fit. A higher-fit candidate that fails a gate — an unknown license, for example — is reported as a risk instead of becoming the recommendation.

`fork_compose` is selected when reuse pressure is real but no candidate is adoptable. It switches to **compose** when two strong candidates cover complementary capability blocks. `build` means the best fit is below the reuse bar. `insufficient_evidence` means the tool will not guess.

Read the full scoring and evidence model in [`docs/METHODOLOGY.md`](docs/METHODOLOGY.md).

## Benchmark

13 labeled cases across auth, billing, feature flags, job queues, search, editors, vector databases, rate limiting, document AI, segmentation, speech, and two bespoke build-only cases.

| Metric | Result |
| --- | ---: |
| Verdict accuracy | **100%** (13/13) |
| Top-1 acceptable | **63.6%** (7/11 retrieval cases) |
| Hit@3 acceptable | **90.9%** (10/11 retrieval cases) |
| Abstention rate | 0% |
| Average decision time | 15 ms |

The benchmark deliberately uses an **acceptable set** per case, not a single canonical answer: "authentication" has many valid upstreams. Build-only cases have no acceptable set and count only toward verdict accuracy. Snapshots pin search results at a date, so CI measures the decision layer without depending on live indexes.

Run it yourself:

```bash
nrtw benchmark
nrtw benchmark --json --out benchmark/latest.json
```

## Why snapshots

`--record` stores normalized evidence, not raw HTTP dumps: metrics, signals, inspected file paths, matched terms, facts, and platform status. This keeps the repository small, avoids redistributing third-party READMEs, and makes the verdict reproducible.

## Project layout

```text
src/
  cli.ts              audit / search / benchmark / doctor / schema
  collect/            GitHub, npm, PyPI, Hugging Face, Roboflow, entity resolution
  score/              fit, maturity, integration, evidence ladder
  decide.ts           gates, adoptable-winner selection, fork/compose, abstention
  report/             Markdown and console renderers
  benchmark/          snapshot-replay runner and metrics
benchmark/            13 cases + recorded snapshots
legacy/scripts/       v1 search scripts (kept for one release)
schema/               JSON Schema for report and snapshot
```

Architecture: [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) · Methodology: [`docs/METHODOLOGY.md`](docs/METHODOLOGY.md) · v1 migration: [`docs/MIGRATION.md`](docs/MIGRATION.md).

## Agent integration

The original instruction pack is still here:

- [`SKILL.md`](SKILL.md) — activation check, evidence standards, and the CLI-first workflow for skill-based agents.
- [`CLAUDE.md`](CLAUDE.md) — the same behavior for instruction-file clients.
- `nrtw audit --format json` — machine-readable report validated by [`schema/report.schema.json`](schema/report.schema.json).

## Development

```bash
npm ci
npm run validate      # typecheck + lint + tests + build
npm run benchmark     # offline benchmark from committed snapshots
```

See [`CONTRIBUTING.md`](CONTRIBUTING.md) for design invariants and how to add a benchmark case.

## Limitations

- Lexical fit cannot fully separate an annotation tool from a segmentation library; the tool reports this uncertainty instead of hiding it.
- GitHub ranking changes over time. Snapshots make decisions reproducible, not timeless.
- PyPI keyword discovery is disabled because pypi.org serves a bot challenge; package names are validated from manifests and `--pypi`.
- License classification is SPDX-based. "Other"/NOASSERTION is unknown and blocks automatic adoption.
- No security, dependency, or legal review is performed.

## License

MIT
