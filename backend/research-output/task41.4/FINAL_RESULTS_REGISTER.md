# Final results register

Numbers below were checked against `task41.3D/data/statistical-results.json`, `task41.3D/data/hypothesis-tests.json`, the Phase 3F summaries, and `task37/full-v1/report.md`. A scenario mean is not a pooled occurrence ratio. Populations are named on every row.

## Phase 3G execution

| Quantity | Value | Population |
|---|---|---|
| Scenarios | 100 | Holdout |
| Development fixtures | 12 | Runner check only; not in the tests |
| Completed trial slots | 500 | 100 scenarios × 5 slots |
| Direct LLM logical calls | 410 | Slots that were not skipped |
| Consolidation logical calls | 390 | Called only when B was called and a candidate path continued |
| Logical calls | 800 | B + C |
| Physical attempts | 801 | Includes one retry |
| Provider timeout then retry | 1 | Same logical slot; not a second scenario |
| Exhausted provider failures | 0 | |
| Invalid responses | 6 | Inside the 410, verified coverage 0 |
| `NOT_EVALUABLE`, no candidate | 16 | Inside the 410, verified coverage 0 |
| Date verdicts | 388 | 410 − 6 − 16 |
| Logical skips | 90 | 70 proved infeasible, 20 verified empty |
| Estimated cost | USD 0.3411141 | Successful-response usage; one timeout charged USD 0 |
| Input / cached / output tokens | 3,020,666 / 2,283,776 / 98,829 | |
| Output-cap hits at 2,000 tokens | 0 | Do not attribute truncation |
| Model | `gpt-4o-mini-2024-07-18` | Temperature 0, no seed |
| Price card | USD 0.15 / 0.075 / 0.60 per million | Input, cached input, output; checked 2026-12-03 |

Five hundred completed slots are not 500 model responses.

## Track F populations

| Population | Count |
|---|---:|
| Nonempty reference-feasible (`OPTIMAL`, required > 0) | 69 |
| Proved infeasible | 14 |
| Domain information unknown | 13 |
| Empty required set | 4 |
| Primary F, nonempty | 96 |
| Paired analysis, B received a response | 82 |
| Excluded from pairs | 18: 4 empty and 14 infeasible skips |

Rule verified occurrences: 624/859 on the 96 nonempty scenarios, and 624/624 on the 69 nonempty feasible scenarios. The 14 infeasible scenarios contribute 0 by the reference, and the 13 unknown scenarios are not in the 859.

## Confirmatory and secondary results

Bootstrap: 10,000 scenario resamples, seed `20261203`, pairing preserved, percentile interval. Signed-rank: two-sided, Pratt zeros. Significant only if the Holm-adjusted \(p\)-value is below 0.05 and the interval excludes zero. Missing provider responses: none, so the zero-scoring sensitivity matches the primary analysis. Logical skips are not scored as zero in the primary pairs.

| Test | Estimand | \(n\) | Estimate | Interval | Raw \(p\) | Adjusted \(p\) | Conclusion the report may state |
|---|---|---:|---|---|---:|---:|---|
| H1 | Scenario-mean fraction, B minus Rule | 82 | \(-0.1049\) | \([-0.1732, -0.0463]\) | 0.001573 | 0.003146 | This configuration is lower than Rule. Family size 2 |
| H2 | Scenario-mean fraction, Hybrid minus Rule | 82 | 0 on every scenario | \([0, 0]\) | undefined | none | Observed equality. Not equivalence. Not a conventional negative test |
| H3 | Best A/B minus Rule, minimum remaining minutes, matched coverage | 66 | \(+7.74\) min | \([4.42, 11.38]\) | \(3.98\times10^{-5}\) | \(1.19\times10^{-4}\) | Secondary, significant for that selector. Not independent-B superiority |
| H3 buffer | Deadline buffer, same 66 | 66 | \(-1.02\) days | \([-1.83, -0.42]\) | none | none | Exploratory trade-off. No confirmatory test |
| H4 | Hybrid fraction minus Best A/B fraction | 82 | 0 on every scenario | \([0, 0]\) | undefined | none | Consolidation adds no coverage after A/B selection |
| H4b | Rule full-recovery indicator versus solver satisfiability | 87 | table 69 / 0 / 4 / 14 | proportion difference \([-0.092, -0.011]\) | 0.125 | 0.25 | No significance claim. Interval and test disagree |
| H4b nonempty | Same indicators, required > 0 | 83 | 69 / 0 / 0 / 14 | none | none | none | Supplementary descriptive. Not a second test |
| H5 | Calls, tokens, cost, latency versus Rule | 82 | about 1.95 calls; USD 0.000832 per paired trial; about 7.9 s above Rule | reported in 41.3D | none | none | Estimation only. Extra verified occurrences: 0. Cost per extra occurrence is undefined |
| H6 | Occurrence gap to an exact Track F reference | 83 Rule; 69 B | Rule 0; B mean 4.68, median 0, max 126 | B \([0.64, 10.15]\) | none | none | Exact only where status is `OPTIMAL` or `INFEASIBLE` |

H1 components, kept separate:

- Rule scenario mean: 69/82.
- Direct LLM scenario mean: 302/410.
- Paired difference of those means: about \(-0.105\).
- Pooled occurrence companion: Rule 624/642, Direct LLM 301.4/642. The pooled ratio is descriptive. It is not the test statistic.

Trial-level Direct LLM raw mean fraction on the 410 responses: 0.911. Verified trial mean: 0.737. Stability on the 82 scenarios: full recovery on all five trials in 59, on three in 1, on two in 2, on none in 20.

## Track P

| Outcome | Count |
|---|---:|
| Full recovery | 20 |
| Partial recovery | 24 |
| Product infeasible | 50 |
| No eligible misses | 4 |
| Scope rejected, not truncated | 2 (`P3G-073` 112, `P3G-074` 126) |
| Primary P pooled verified coverage | 91/641 |

Positive proved optima, \(1 \le m_s \le 100\) and \(c^\star > 0\): 44/44 exact matches. Zero proved optima with a nonempty eligible set: 37/37 exact matches. These are two rows. 81/81 is not a headline rate. 91/641 is overall verified coverage. It is not the ratio of achieved coverage to the proved maximum.

Quality reference: 44/44 defined comparisons match on minimum remaining minutes and deadline buffer. Thirty-eight further optimal rows have coverage 0 and no schedule to score. `P3G-074` Track F quality remains `FEASIBLE`, objective 2874, bound 3060. Coverage optimality and quality optimality stay separate. No product count exceeds a proved maximum.

The 13 CP-SAT `UNKNOWN` scenarios are outside exact gaps. A product `INFEASIBLE` from an empty eligible-date set, including `step_exceeds_available_days` while a duration is missing, is not the same statement as the solver's `UNKNOWN`.

## MCP

| Evidence | Result | What it is not |
|---|---|---|
| Task 37 fixture replay | 42/42 payload match | A Phase 3G result |
| Task 37 warm overhead | Median 4.42 ms, p95 9.54 ms, inference excluded | A product HTTP benchmark |
| Task 37 cold start | Median 666.93 ms, five samples | |
| Phase 3G research stdio | 100/100 match on context, rule, and verify | A model call or a latency study |
| Negotiated revision | `2025-11-25` on both servers | An inference from the allowed-revision list |
| Frozen fixture server | Rejects `P3G-001` | A coverage zero |
| Product write path | One applied mathematics confirmation, later HTTP 409 | An isolated external plan. The plan came from the rule planner |
| Push-up session | 8 proposed, verified 0, `UNKNOWN`, nothing written | A success |

SDK versions recorded in Phase 3G: client 2.4.0, server 2.4.0, node 2.1.2. Transport: stdio.

## Historical headline figures that must not be pooled

| Stage | Figure | Scope |
|---|---|---|
| Phase 3A | 9/19 verified; PASS 4, FAIL 6, UNKNOWN 3 | 13 manual proposals |
| Phase 3B | 0/19 | Early planner, 13 tasks |
| Phase 3E best one-shot | `gpt-5.4` v7, 18/43; rule 22/43 | Development set, one call |
| Phase 3E v8 | `gpt-4o-mini` 17/43; `gpt-5.4` 3/43 | Same development set |
| Phase 3F rule | 202/308 | 12 scenarios |
| Phase 3F `gpt-5.4` v7 | 202/308 | Different prompt and token budget from the mini row |
| Phase 3F `gpt-4o-mini` v8 | 4/308 | Not every historical model |
| Task 37 | Rule and Final Hybrid 224/351 verified; raw hybrid 232/351 | 42 fixtures, one model call each |

## Exploratory size bands

These are not a new hypothesis. Direct LLM denominators omit scenarios that were not called. Search-stress is not folded into the 21–40 band.

| Band | Scenarios | Required | Feasible references | Rule pooled | Direct LLM pooled |
|---|---:|---:|---:|---|---|
| 1–5 | 70 | 175 | 53 | 146/175 | 135/164 on 66 called |
| 6–20 | 16 | 174 | 10 | 116/174 | 99.2/116 on 10 called |
| 21–40 | 4 | 124 | 4 | 124/124 | 67.2/124 |
| Above 40 | 2 | 238 | 2 | 238/238 | 0/238 |
| Search-stress | 4 | 148 | 0 | 0/148 | not called |

On the 10 medium scenarios that were called, Rule's pooled coverage is 116/116. The medium Rule mean of 0.625 includes the six infeasible scenarios that were not offered to the model. That band does not show the model beating the rule.

`P3G-073`: required 112, Track F `OPTIMAL`, Rule nodes 113, verified 112, model input tokens 291,359 and output 4,054 across five trials, product scope rejected. `P3G-074`: required 126, Rule nodes 127, verified 126, input 407,943, output 4,646, product scope rejected, Track F quality unproved. Search-stress node counts are 17, 19, 29, and 25. Phase 3F `weekend-40` and `backtrack-41` were verified by the rule. `overflow-28` and `halfcap-48` stopped at 256 nodes and were constructed as infeasible.

Rescue list, reference feasible and Rule failed and B or C verified: empty.
