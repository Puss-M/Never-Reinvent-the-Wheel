# Changelog

All notable changes to this project are documented here. The format follows Keep a Changelog and the project uses semantic versioning.

## [2.0.0] - 2026-12-04

### Added

- TypeScript CLI (`nrtw`) with `audit`, `search`, `benchmark`, `doctor`, and `schema` commands.
- GitHub-first multi-query retrieval with topic queries and metadata relevance filtering.
- Automatic source inspection: recursive tree, README, manifests, releases, tests/CI signals, and up to three key files per repository.
- npm inspection through jsDelivr file lists and the published entry file.
- PyPI exact-name validation with pypistats adoption signals.
- Hugging Face model/dataset/space collection.
- Evidence model: `claim → structure → implementation` plus orthogonal `runnable` and `adopted` signals.
- Deterministic fit, maturity, and integration scores with component breakdowns.
- Gate-based decision engine with `adopt`, `fork_compose`, `build`, and `insufficient_evidence`, plus rule trace, confidence audit, gaps, risks, and next actions.
- Adoptable-winner selection: a higher-fit candidate that fails a gate does not block a viable alternative.
- Cross-registry entity resolution with monorepo and low-adoption guards.
- HTTP layer with caching, retries, timeouts, rate-limit detection, and stale-cache fallback.
- Evidence snapshots (`--record` / `--replay`) and a labeled benchmark with acceptable-answer sets.
- Markdown and JSON reports, JSON Schema generation, and a 34-test suite.
- CI matrix on Node 20/22/24 with lint, typecheck, tests, build, offline benchmark, and package dry-run.

### Changed

- Repository purpose moved from a prompt pack to a deterministic audit tool. `SKILL.md` and `CLAUDE.md` now wrap the CLI while preserving the activation check and evidence standards.
- The original search scripts moved to `legacy/scripts/` and are no longer part of CI.

### Removed

- PyPI keyword scraping. pypi.org now serves a bot challenge; package discovery is manifest-based.

## [1.0.0] - 2026-04-23

- Initial instruction pack with GitHub-first search scripts for GitHub, npm, PyPI, Hugging Face, and Roboflow.
