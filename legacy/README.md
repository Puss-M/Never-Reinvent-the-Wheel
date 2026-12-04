# Legacy v1 scripts

These are the original standalone search scripts from v1. They are preserved unchanged for one release so existing workflows can migrate, and they are no longer part of CI.

They return the old `{ platform, status, query, options, items }` shape and do not produce a verdict. The v2 CLI supersedes them.

| v1 script | v2 equivalent |
| --- | --- |
| `github-baseline-search.mjs` | `nrtw search "<idea>" --json` |
| `npm-baseline-search.mjs` | automatic in `nrtw audit "<idea>" --type software` |
| `pypi-baseline-search.mjs` | `nrtw audit "<idea>" --pypi pkg1,pkg2` |
| `hf-baseline-search.mjs` | automatic in `nrtw audit "<idea>" --type ai` |
| `roboflow-baseline-search.mjs` | `nrtw audit "<idea>" --type ai --roboflow` |
| `search-stack.mjs` | `nrtw audit "<idea>" --type mixed` |
| `validate-repo.mjs` | `npm run validate` |

See `docs/MIGRATION.md` for the full migration notes.

Run a legacy script directly if needed:

```bash
node legacy/scripts/github-baseline-search.mjs "feature flag platform" --limit 5
```
