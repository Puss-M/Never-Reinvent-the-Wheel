# Build vs Buy: self-hosted authentication with OAuth, SSO and RBAC

> **Verdict: ADOPT** — Adopt logto-io/logto — 91 fit, 79 maturity, execution evidence.
>
> Confidence: **high** (0.75) · Type: software · Generated: 2026-12-04 · nrtw 2.0.0

## Summary

Searched 2/3 platforms and scored 16 candidates for "self-hosted authentication with OAuth, SSO and RBAC". logto-io/logto clears every gate: fit 91/100, maturity 79/100, integration cost 3/5, and implementation-level capability evidence. The main trade-off is the gaps listed below, not the existence of a viable upstream.

## Candidate comparison

| # | Candidate | Fit | Maturity | Evidence | Integration | Adoption | Activity |
| --- | --- | ---: | ---: | --- | ---: | --- | --- |
| 1 | [goauthentik/authentik](https://github.com/goauthentik/authentik) | 95 | 74 | execution | 3/5 | 26.6k stars | today |
| 2 | [a466350665/smart-sso](https://github.com/a466350665/smart-sso) | 95 | 65 | execution | 1/5 | 2.3k stars | 875d ago |
| 3 | [logto-io/logto](https://github.com/logto-io/logto) | 91 | 79 | execution | 3/5 | 15k stars | 28d ago |
| 4 | [apereo/cas](https://github.com/apereo/cas) | 91 | 76 | execution | 2/5 | 11.4k stars | 13d ago |
| 5 | [ory/hydra](https://github.com/ory/hydra) | 91 | 70 | execution | 3/5 | 17.7k stars | 258d ago |
| 6 | [zitadel/zitadel](https://github.com/zitadel/zitadel) | 86 | 79 | execution | 4/5 | 15.7k stars | 2d ago |
| 7 | [thephpleague/oauth2-client](https://github.com/thephpleague/oauth2-client) | 85 | 74 | execution | 3/5 | 3.8k stars | 13d ago |
| 8 | [apache/casbin](https://github.com/apache/casbin) | 76 | 77 | execution | 2/5 | 20.5k stars | 106d ago |
| 9 | [@aws-sdk/client-sso-oidc](https://www.npmjs.com/package/@aws-sdk/client-sso-oidc) | 69 | 77 | execution | 2/5 | 30.8M dl/mo | 1d ago |
| 10 | [@octokit/oauth-methods](https://www.npmjs.com/package/@octokit/oauth-methods) | 55 | 63 | execution | 2/5 | 44.6M dl/mo | 95d ago |

Scores are 0–100. Fit measures capability match; maturity aggregates maintenance, adoption, completeness, and ecosystem signals; integration cost is 1 (easy) to 5 (expensive). 16 candidates were scored.

## Why this verdict

### Rule trace

| Gate | Result | Actual | Expected |
| --- | --- | --- | --- |
| Candidates found | pass | 16 | ≥ 1 |
| At least one platform responded | pass | 2/3 | ≥ 1 |
| Source inspection performed | pass | 16 candidate(s) | ≥ 1 |
| Best fit clears the reuse bar | pass | 91 | ≥ 52 |
| Best fit clears the adoption bar | pass | 91 | ≥ 70 |
| Maturity clears the adoption bar | pass | 79 | ≥ 60 |
| Capability verified in code | pass | implementation | implementation |
| Runnable or shipped artifact | pass | true | true |
| Integration cost acceptable | pass | 3/5 | ≤ 3/5 |
| License allows adoption | pass | weak-copyleft | permissive or weak-copyleft |

Confidence audit:
- The leading candidate is not clearly separated from the runner-up.

## Evidence ledger

### 3. logto-io/logto — 91/100 fit

- URL: https://github.com/logto-io/logto
- Capability evidence: **implementation** (display level: execution)
- Executable evidence: **yes**
- Adoption signal: **yes**
- Integration cost: **3/5** — baseline 3; -1 documented install/quickstart path; -1 mainstream or packaged integration surface; +1 very large source tree (>3000 files); +1 monorepo layout; +1 no published package; source integration required; -1 examples available
- Matched terms: authentication, oauth, rbac, sso

Evidence facts:
- `adoption` 15020 stars, 1230 forks.
- `license` MPL-2.0
- `structure` Source tree: 8458 files; manifests: package.json, packages/account/package.json.
- `release` Latest release v1.46.0 (2026-11-05).

Top alternatives:

- 1. goauthentik/authentik — fit 95, maturity 74, evidence implementation, integration 3/5. https://github.com/goauthentik/authentik
- 2. a466350665/smart-sso — fit 95, maturity 65, evidence implementation, integration 1/5. https://github.com/a466350665/smart-sso
- 4. apereo/cas — fit 91, maturity 76, evidence implementation, integration 2/5. https://github.com/apereo/cas

## Gaps vs the idea

- No capability gap was detected against the parsed idea.

## Risks and unknowns

- The runner-up goauthentik/authentik is within -4 fit points; the ranking is not decisive.
- goauthentik/authentik has a higher raw fit (95) but fails an adoption gate (license, integration, or evidence); it was not recommended.

## Next actions

1. Run a one-day spike: install logto-io/logto and wire the "authentication oauth sso" path.
2. Verify the top three gaps against logto-io/logto before deleting any internal plan.
3. Record the adoption decision and the license obligations in the architecture decision record.

## Search strategy

- Idea type: `software` (explicit)
- Keywords: authentication, oauth, sso, rbac
- Capability blocks: authentication oauth sso · rbac

Queries:
- `(authentication OR oauth OR sso OR rbac) in:name,description stars:>=50 pushed:>=2024-12-04 archived:false`
- `topic:authentication stars:>=50 pushed:>=2024-12-04 archived:false`
- `topic:oauth stars:>=50 pushed:>=2024-12-04 archived:false`
- `topic:sso stars:>=50 pushed:>=2024-12-04 archived:false`
- `topic:identity stars:>=50 pushed:>=2024-12-04 archived:false`
- `npm search: authentication oauth sso rbac`

| Platform | Status | Items | Note |
| --- | --- | ---: | --- |
| github | ok | 8 | queries=5, candidates=8, inspected=8 |
| npm | ok | 8 | query="authentication oauth sso rbac", candidates=8, inspected=8 |
| pypi | skipped | 0 | PyPI keyword discovery is disabled because pypi.org serves a bot challenge. Package names are validated from GitHub manifests and --pypi flags instead. |

## What would change this verdict

- Adoption stops if fit drops below 70, maturity below 60, implementation evidence disappears, integration cost exceeds 3/5, or the license becomes strong copyleft.
- A second candidate within a few points would also weaken the case for a single winner.

## Methodology

Reuse score = 0.45 × fit + 0.35 × maturity + 0.2 × integration. The verdict is gate-based, not a single composite score. Capability evidence is graded none → claim → structure → implementation; executable evidence and adoption are tracked as orthogonal signals. Adoption requires implementation-level capability evidence plus executable evidence.

Limitations:
- Popularity is treated as an adoption signal, not as proof of fit or quality.
- Capability evidence is verified from repository structure and at most three key files, not from a full security or code audit.
- Search indexes change over time. Recorded snapshots make decisions reproducible, but they are not a live view of the ecosystem.
- Legal review of licenses is out of scope; the tool only classifies common SPDX identifiers.

---
Generated by nrtw 2.0.0 at 2026-12-04T05:26:03.418Z. Machine-readable schema: `schema/report.schema.json`.
