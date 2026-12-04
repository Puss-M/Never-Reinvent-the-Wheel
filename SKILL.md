---
name: never-reinvent-the-wheel
description: Evidence-disciplined build-vs-buy review for product, platform, AI, and automation ideas. Use before building a reusable subsystem from scratch. Runs the `nrtw` CLI when available to produce a deterministic adopt/fork/build verdict from GitHub-first evidence, and falls back to a documented manual protocol when the CLI is unavailable.
---

# Never Reinvent The Wheel

Restate a proposed build, search for serious existing projects, inspect what they actually implement, and produce exactly one recommendation: **adopt**, **fork/compose**, or **build**. This is a pre-development architecture review, not an implementation task.

The preferred execution path is the `nrtw` CLI. It implements the same protocol as a deterministic, testable pipeline. Do not re-implement the decision logic in prose when the CLI is available.

## Activation Check

Classify the request before interrupting:

- `must trigger`: greenfield product, platform, reusable subsystem, agent workflow, automation runner, AI/CV pipeline, or explicit "from scratch", "no dependencies", "build our own".
- `may trigger`: architecture planning, vendor/tool selection, package or framework choice, replacing an existing subsystem, or a vague idea that could become a reusable product. Ask one short permission question before starting.
- `do not trigger`: bug fix, narrow code edit, local one-off script, learning exercise, already-selected upstream project, or the user explicitly asks to skip research.

If the idea is sensitive, proprietary, or commercially confidential, ask the user to anonymize it before any public search.

## Core Rules

- GitHub is mandatory and always the first phase.
- Inspect source for serious candidates: repository structure plus 1–3 implementation files. A README is a claim, not proof.
- Never fabricate stars, downloads, licenses, release dates, or capability claims. If evidence is missing, say so.
- Keep every project, package, model, or dataset URL clickable.
- Do not turn popularity into fit. Adoption is not capability.
- Prefer an explicit abstention over a guessed verdict.
- Produce exactly one final recommendation, or state that evidence is insufficient.

## Workflow

### Phase 0: Frame the idea

Write a short restatement: what is being built, for whom, the implied capabilities, and whether it is `software`, `ai`, or `mixed`. If the user's phrasing is broad, split it into capability blocks ("auth", "SSO", "RBAC") before searching.

### Phase 1: Run the auditor

```bash
nrtw audit "<idea>" --type auto --format both --out reports/<slug>
```

If `nrtw` is not installed, run it without a global install:

```bash
npx nrtw audit "<idea>" --type auto --format both --out reports/<slug>
```

Set `GITHUB_TOKEN` when available so more candidates receive source inspection. Use `--pypi` for exact package names the user already knows. Use `--replay` when a snapshot exists; do not repeat live searches for the same idea without a reason.

Save the snapshot (`--record`) when the review will be cited later or turned into a regression case.

### Phase 2: Read the evidence, not the headline

Read the JSON or Markdown report and check, in order:

1. `ruleTrace` — which gates passed or failed, with actual values.
2. `primary.evidence` — capability level (`claim`, `structure`, `implementation`) and whether the artifact is runnable.
3. `primary.candidate.keyFiles` — the inspected files and matched terms. If they do not support the claimed capability, downgrade the conclusion.
4. `fit.penalties` and `confidence.reasons` — what weakened the match.
5. `gaps` — capabilities the top candidate does not cover.
6. `risks` — license, staleness, integration cost, close runner-up.

Do not silently override the verdict. If you disagree, state the specific fact the tool missed and re-run with a corrected idea, `--type`, or a seed candidate.

### Phase 3: Final answer

Return a compact decision report:

1. **Idea restatement**
2. **Verdict**: `adopt`, `fork/compose`, or `build` (or `insufficient_evidence`)
3. **Primary candidate** with URL, fit, maturity, evidence level, license
4. **Why**: the gates that decided it and the inspected evidence
5. **Gaps and risks**
6. **Next actions**: a time-boxed spike, the exact module to reuse, or the cap on glue work
7. **What would change the verdict**

## Evidence Standards

Treat evidence as a ladder. Prefer the strongest level available and label weaker evidence honestly:

1. `claim`: README, docs, landing page, repo description, tags, or model card says the capability exists.
2. `structure`: repository layout, package exports, examples, configs, or adapters show where the capability lives.
3. `implementation`: source files, entrypoints, API handlers, pipelines, or CLI wiring show it is implemented.
4. `execution`: tests, demos, releases, package metadata, or deployment paths show it can run.
5. `adoption`: stars, forks, downloads, likes, issue activity, release cadence, or visible users show traction.

`nrtw` reports levels 1–3 as capability evidence and tracks levels 4–5 as orthogonal `runnable` and `adopted` signals. Adoption must never be used as proof of capability.

## Decision Heuristics

Lean toward **adopt** when a candidate clears fit ≥ 70, maturity ≥ 60, integration ≤ 3/5, has implementation-level capability evidence, is runnable, and has a permissive or weak-copyleft license.

Lean toward **fork/compose** when reuse pressure is real but no candidate is adoptable as a whole: restrictive license, high integration cost, a missing capability block, or two strong candidates covering complementary blocks.

Lean toward **build** when the best fit is below the reuse bar, or when the remaining work is genuinely differentiated and reuse would add more complexity than it removes.

Treat **insufficient evidence** as a valid outcome when collection failed, the top candidate is only a claim, or the idea is too broad to evaluate. Convert the uncertainty into concrete next actions.

## Fallback protocol

If `nrtw` cannot be installed or run:

1. Search GitHub with `site:github.com` queries and `topic:` queries; do not rely on a single broad query.
2. For each serious candidate, read the tree, manifests, release page, and 1–3 implementation files.
3. Search npm/PyPI and Hugging Face only after the GitHub baseline.
4. Apply the same evidence ladder and the same gates; do not substitute vibes for missing facts.
5. Say explicitly which parts were not verified.

## Output Discipline

- Prefer compact summaries over raw dumps.
- Mention only the strongest candidates.
- Distinguish repositories, packages, models, datasets, and end-user products.
- Recent updates and stars are evidence, not guarantees.
- Keep verdict language decisive but bounded: "recommend", "do not recommend", "unverified", "requires spike".
- If the user asks for a deeper pass, continue from the strongest branch instead of restarting.
