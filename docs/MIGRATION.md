# Migration from v1

v1 was an instruction pack (`SKILL.md`, `CLAUDE.md`) plus seven standalone `.mjs` search scripts. v2 keeps the instructions as a thin workflow layer and moves the actual decisions into a tested TypeScript CLI.

The v1 scripts are preserved unchanged in `legacy/scripts/` for one release. They are no longer part of CI.

## Command mapping

| v1 | v2 |
| --- | --- |
| `node scripts/github-baseline-search.mjs "auth"` | `nrtw search "auth" --json` or `nrtw audit "auth" --format json` |
| `node scripts/npm-baseline-search.mjs "auth"` | `nrtw audit "auth" --type software` (npm runs automatically) |
| `node scripts/pypi-baseline-search.mjs "auth"` | `nrtw audit "auth" --pypi requests,...` (keyword discovery is disabled; see below) |
| `node scripts/hf-baseline-search.mjs "ocr"` | `nrtw audit "ocr extraction" --type ai` |
| `node scripts/roboflow-baseline-search.mjs "defects"` | `nrtw audit "defect detection" --type ai --roboflow` |
| `node scripts/search-stack.mjs "ocr" --type ai` | `nrtw audit "ocr extraction" --type ai --format json` |
| `node scripts/validate-repo.mjs` | `npm run validate` |

## Behavioral changes

1. **The tool now produces a verdict.** v1 stopped at candidate JSON and delegated the decision to the agent. v2 scores candidates and emits `adopt`, `fork_compose`, `build`, or `insufficient_evidence` with a rule trace.
2. **GitHub retrieval is multi-query and relevance-filtered.** v1 ran one star-sorted query per script; v2 runs a text query plus topic queries, filters irrelevant metadata, and ranks by coverage.
3. **Source inspection is automatic.** v2 reads trees, manifests, READMEs, releases, tests/CI signals, and up to three key files per repository.
4. **PyPI keyword discovery is removed.** pypi.org serves a bot challenge to non-browser clients. PyPI is now used to validate exact package names discovered from GitHub manifests or passed with `--pypi`.
5. **JSON output is versioned and schema-backed.** Every report and snapshot validates against a zod contract; `nrtw schema` emits JSON Schema.
6. **The decision layer is offline-testable.** `nrtw audit --replay <snapshot>` reproduces a decision without network access.

## If you depended on the old JSON

The old scripts returned `{platform, status, query, options, items, ...}`. The new `nrtw search --json` returns normalized `Candidate[]`, and `nrtw audit --format json` returns an `AuditReport` with a `schemaVersion`. Use `schema/report.schema.json` for validation.

`legacy/scripts/` keeps the original output shape while you migrate.
