# Analysis-input validation

Protocol `41.3A-v1`. This check was completed from the archived Task 41.3C records before the hypothesis tests were interpreted. No new provider call was made. The machine-readable record is `data/analysis-input-validation.json`.

## Execution counts

| Quantity | Archived value |
|---|---:|
| Scenario records, each track | 100 |
| Trial slots | 500, all `complete: true` |
| Direct LLM B logical calls | 410 |
| Consolidation C logical calls | 390 |
| Logical calls | 800 |
| Physical attempts | 801 |
| Successful HTTP 200 responses | 800 |
| Transient attempts | 1 |
| Provider-reported cost estimate | USD 0.3411141 |
| Ledger cost | USD 0.3411141 |
| Missing usage on a successful response | 0 |
| Replay mismatches | 0 |
| Response model | `gpt-4o-mini-2024-07-18` only |

The 500 completed slots are not 500 independent model responses. Ninety Direct LLM slots were logical skips: 70 because Rule A had proved the instance infeasible, and 20 because the required set was empty and the rule plan was a verified empty plan. The 410 executed B calls are the responses. One of the 801 physical attempts is the authorised timeout retry of `P3G-029/trial-2/B`. The estimated cost is the provider token counts multiplied by the price card confirmed on 3 December 2026. It is not a separate invoice.

Of the 410 executed B calls, 388 have a date verdict, 6 are `invalid_response`, and 16 are `no_candidate` with feasibility claim `NOT_EVALUABLE`. The 16 claims are observed responses without an assignment list. They stay in the coverage denominator at verified count 0. The six invalid responses also stay at verified count 0. Four of them have no feasibility claim. Two, `P3G-073` trial 5 and `P3G-074` trial 1, carry a `FEASIBLE` claim that did not become a schema-valid plan. No successful response recorded 2,000 output tokens, so these failures are not attributed to the output cap. The cap's finish reason was not stored.

Direct LLM B is an independently generated candidate under a Rule-conditioned execution policy. Its prompt does not contain Rule A's assignment. The policy does not call it after a proved Rule infeasibility or a verified empty plan. It is not an unrestricted standalone benchmark of the model.

## Freeze

The Task 41.3C execution manifest recorded a match for the protocol hashes, the dataset manifest `7f7d72214c483f5e9bee86296075366479c840352be8d0e125fbed2f140d6e52`, and the frozen planner, verifier, prompt, and product sources. This analysis reads those files and does not rewrite them. OR-Tools `9.14.6206` remains the solver pin recorded in Task 41.3B.

## Reference contracts

The Track F and Track P coverage totals describe different assignment problems. Track F requires every declared occurrence once under `all_dates`, and it blocks only `DONE` dates of an edited step. Track P maximises coverage under `recovery_dates`, blocks every date the original step occupies, and refuses selections above 100. The per-scenario classification in Task 41.3C is unchanged: same proved coverage 24, product occupancy leaves no date 32, product optimum below Track F 26, required sets differ 3, scope rejection 2, and insufficient information 13. No encoding correction was required. The two percentages are not combined.

## Outcome coding used by the tests

The date verdict is the coverage criterion. A combined verdict is not treated as date-level success. Replay found `TIME_CONFLICT` unevaluated on all 1,143 reconstructed plans, and the combined verdict was `PASS` on none of them.

`T_s` is the set of trials in which B received a provider response. A logical skip is not a member of `T_s` and is not scored as a provider failure. If `T_s` is empty, the repeated-arm scenario fraction is missing. The paired tests therefore use 82 scenarios. The excluded scenarios are `P3G-001`–`P3G-004` (empty required set) and the 14 scenarios whose Rule outcome was `INFEASIBLE` (no model call). On those 14, Rule verified coverage is also 0. They are equal only in the sense that the model was not asked. They are not imputed as zeros in the primary test.

`UNKNOWN` contributes no verified coverage. `SEARCH_FAILED` did not occur in Phase 3G and is not relabelled `INFEASIBLE`. The four empty plans are reported on their own row. `P3G-073` and `P3G-074` remain scope rejections on Track P. Their Track F required counts, 112 and 126, are retained. Solver `UNKNOWN` scenarios have no exact gap. `P3G-074` Track F quality remains `FEASIBLE`, objective 2874, bound 3060.

Derived Best Verified A/B and Final Hybrid fractions were recomputed from the stored A, B, and C verdicts. They match the archived selection fields. Provider-failure sensitivity has no affected trial, so it does not change H1 or H2.
