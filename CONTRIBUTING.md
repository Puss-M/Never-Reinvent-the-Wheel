# Contributing

Thanks for considering a contribution. nrtw is a decision tool, so correctness and explainability matter more than adding surface area.

## Development

```bash
npm ci
npm run typecheck
npm run lint
npm test
npm run build
```

Full gate:

```bash
npm run validate
```

Run the CLI from source:

```bash
export GITHUB_TOKEN=$(gh auth token)
npx tsx src/cli.ts audit "self-hosted authentication with OAuth, SSO and RBAC" --type software
```

Releases are tag-driven and publish with npm provenance. See [`docs/RELEASING.md`](docs/RELEASING.md) before bumping a version.

## Design invariants

1. **No LLM and no network in the decision layer.** Collection may touch the network; scoring and decisions must be pure functions of an `AuditSnapshot`.
2. **Every score must be explainable.** If a score cannot be traced to facts in the report, it does not belong in the engine.
3. **Every heuristic needs a test.** Add a unit test that demonstrates the behavior, including the negative case.
4. **Never fabricate metrics.** Missing data stays missing. "unknown" is a valid value; invented stars, downloads, or license claims are not.
5. **Do not weaken entity-resolution guards.** Repository URLs are shared by monorepo siblings, and registry names can be typo-squats. Merging requires identity and adoption evidence.
6. **Benchmark snapshots are recorded, not hand-edited.** Re-run `npx tsx scripts/record-benchmark.ts <case-id>` when a case changes.
7. **Abstention is a feature.** A high fit without implementation or runnable evidence must not become an adoption.

## Adding a benchmark case

1. Add the case to `scripts/record-benchmark.ts`.
2. Define an **acceptable set**, not a single winner, unless only one upstream is defensible.
3. Record it with a GitHub token:

```bash
export GITHUB_TOKEN=$(gh auth token)
npx tsx scripts/record-benchmark.ts <case-id>
```

4. Run `npx tsx src/cli.ts benchmark` and include the result in the pull request.

## Pull request checklist

- [ ] `npm run validate` passes.
- [ ] New behavior is covered by a test.
- [ ] Report output remains valid against `schema/report.schema.json`.
- [ ] Benchmark snapshots are regenerated if the scoring or decision logic changed.
- [ ] No secrets, tokens, or private repository content are committed.
