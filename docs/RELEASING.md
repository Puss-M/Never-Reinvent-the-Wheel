# Releasing nrtw

Releases are tag-driven. A `v*` tag runs validation, checks that the tag matches `package.json`, publishes to npm with provenance, and creates a GitHub release.

## One-time setup

1. **npm ownership**: confirm the package name is still available or owned.
   ```bash
   npm view nrtw version
   ```
   If the name is taken, change `name` in `package.json` before the first release.

2. **Automation token**: on npmjs.com, create an **Automation** access token (Account → Access Tokens → Generate New Token → Automation). Automation tokens bypass interactive OTP in CI. Prefer a token scoped to the `nrtw` package if your plan supports granular tokens.

3. **GitHub secret**: add the token as `NPM_TOKEN` in
   `Settings → Secrets and variables → Actions → New repository secret`.

4. **Repository field**: `package.json` must keep a `repository` URL that matches the GitHub repo. npm provenance uses it to link the package to the source commit.

## Versioning

Follow semantic versioning:

- breaking CLI or schema change → major
- new collector, score, or flag → minor
- fixes, docs, dependency updates → patch

Update both `package.json` and `CHANGELOG.md` in a pull request, merge it, and wait for `main` CI to pass.

## Release

From a clean `main` checkout:

```bash
git checkout main
git pull --ff-only
git tag -a v2.0.0 -m "nrtw 2.0.0"
git push origin v2.0.0
```

The `Release` workflow then:

1. installs with `npm ci`
2. runs `npm run validate` (typecheck, lint, tests, build)
3. verifies `GITHUB_REF_NAME` equals `v` + `package.json` version
4. runs `npm publish --access public --provenance`
5. creates a GitHub release with generated notes

`--provenance` requires the `id-token: write` permission already set in the workflow and a public repository. The npm package page will show a "Built and signed on GitHub Actions" badge linked to the exact commit and workflow run.

## Verify

```bash
npm view nrtw version dist.tarball
npx --yes nrtw@2.0.0 --version
npx --yes nrtw@2.0.0 audit --replay benchmark/snapshots/auth.json --format json
```

Check that:

- the GitHub Actions release run is green;
- the npm page shows the provenance badge;
- `npx nrtw@<version> --version` prints the expected version;
- the tarball contains `dist/`, `schema/`, `SKILL.md`, and the README files.

## If something is wrong

- **Do not republish the same version.** npm rejects it.
- Within 72 hours you can unpublish a version, but this is disruptive. Prefer:
  ```bash
  npm deprecate nrtw@2.0.0 "Broken release; use 2.0.1"
  ```
- Fix the issue, bump the patch version, update `CHANGELOG.md`, and repeat the release.
- Edit or delete the GitHub release independently; it does not affect the npm artifact.

## Security

- Never print `NPM_TOKEN` or commit it. The workflow passes it through `NODE_AUTH_TOKEN`.
- Rotate the automation token if it is exposed, and update the GitHub secret.
- nrtw has no install scripts and one runtime dependency (`zod`). Keep it that way unless a dependency is justified in the PR.
- Run `npm audit` before a minor or major release and record the result in the release notes if anything is outstanding.
