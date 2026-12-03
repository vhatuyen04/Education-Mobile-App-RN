# Claims and evidence register

Each row is a sentence the later report may use only at the strength given here. Historical Task 37 and Phase 3F numbers are not Phase 3G results.

| Id | Proposed wording | Strength | Evidence | Limitation |
|---|---|---|---|---|
| C1 | On the 82 paired holdout scenarios, Direct LLM B has a lower mean verified-coverage fraction than Rule A. | Supported | \(\bar d=-0.105\), interval \([-0.173,-0.046]\), adjusted \(p=0.00315\), 410 responses. `data/hypothesis-tests.json` | One pinned model and prompt. Not a claim about all models |
| C2 | Final Hybrid verifies more occurrences than Rule A. | Unsupported | Difference 0 on 82/82 scenarios. H2 interval \([0,0]\). No rescue | Do not replace this with "Hybrid is equivalent" |
| C3 | The methods are equivalent. | Unsupported | A zero difference on this sample is not an equivalence test. No margin was declared | Say "no coverage difference was observed" |
| C4 | Best Verified A/B leaves more spare minutes than Rule at matched coverage. | Supported, secondary | 66 scenarios, \(+7.74\) minutes, interval \([4.42,11.38]\), adjusted \(p=1.19\times10^{-4}\) | Does not raise coverage. Buffer is shorter |
| C5 | That minutes gain improves every quality dimension. | Unsupported | Exploratory buffer difference \(-1.02\) days, interval entirely below zero. Example `P3G-029` | Lexicographic order prefers minutes first |
| C6 | Consolidation adds verified coverage after A/B selection. | Unsupported | H4 difference 0 on 82/82. Nine C selections are quality ties at equal coverage | C still emits invalid and unknown plans |
| C7 | Rule A recovers every nonempty scenario that CP-SAT proves feasible, and it does not verify a proved infeasible scenario. | Supported | Nonempty resolved table 69 / 0 / 0 / 14. `MODEL_INVALID` count 0 | 13 `UNKNOWN` scenarios are outside this claim |
| C8 | The four McNemar discordances show that the rule missed feasible plans. | Unsupported | All four are empty required sets with a verified empty plan. `P3G-001`–`P3G-004` | Full-recovery indicator is defined to be 0 when \(n_s=0\) |
| C9 | H4b is statistically significant. | Unsupported | Adjusted \(p=0.25\), while the interval excludes zero. The dual rule forbids the claim | Report both and stop |
| C10 | The product partial procedure matches the proved Track P maximum on every positive optimum in scope. | Supported | 44/44, absolute gap 0. `data/trackp-gaps.json` | Separate from the 37 zero optima |
| C11 | Matching a zero optimum is a recovery success. | Unsupported | 37/37 gaps are 0 because both sides recover nothing | Report as correct refusal |
| C12 | `P3G-073` and `P3G-074` were solved by truncating to 100 misses. | Unsupported | Both are `PRODUCT_SCOPE_REJECTED`. Track F still has 112 and 126 | Do not merge the tracks |
| C13 | `P3G-074` has a proved quality-optimal Track F schedule. | Unsupported | Coverage is `OPTIMAL` at 126. Quality is `FEASIBLE`, objective 2874, bound 3060 | Do not raise the budget to remove the bound |
| C14 | Date-level `PASS` establishes freedom from clock-time conflict. | Unsupported | Combined `PASS` on 0/1143 replayed plans. `TIME_CONFLICT` unevaluated | State the unevaluated check |
| C15 | The model output cap caused the large-instance failures. | Unsupported | No response has 2,000 output tokens. Failures are `REQUIRED_MISSING` and invalid JSON or schema | Input prompts are large; that is a different fact |
| C16 | An LLM plan was required for a feasible instance the rule could not solve. | Unsupported | Rescue list is empty in Phase 3G. Phase 3F search failures were constructed as infeasible and the model also failed verification | Do not generalise from size alone |
| C17 | MCP improved model reasoning. | Unsupported | Acceptance checks replay tools and make no model call | Report payload parity and revision `2025-11-25` only |
| C18 | The frozen fixture server accepts the holdout identifiers. | Unsupported | `P3G-001` returns `INVALID_INPUT`. The research-only transport matched 100/100 | Distinguish the two servers |
| C19 | These rates estimate recovery for real users. | Unsupported | The interval is over 100 synthetic scenarios and one provider | No longitudinal user study |
| C20 | Temperature 0 made the model deterministic. | Unsupported | 3 of 82 scenarios are not constant across five trials | 59 are constant successes and 20 are constant failures |
| C21 | Provider failures explain the coverage gap. | Unsupported | 0 logical provider failures. 6 invalid responses are inside the denominator at coverage 0 | Sensitivity analysis is identical to the primary |
| C22 | Phase 3F and Phase 3G may be added into one coverage rate. | Unsupported | Different scenario sets, call counts, and, for Phase 3F, no CP-SAT table of this form | Compare patterns, not pooled percentages |
| C23 | The additional model cost purchased extra verified occurrences. | Unsupported | Additional verified occurrences: 0. Cost USD 0.3411141. Cost per extra occurrence is undefined | H5 reporting rule: cost without a coverage gain |
| C24 | Rule search failed on the Phase 3G stress instances. | Unsupported | I03 outcomes are `INFEASIBLE` at 17–29 nodes. Phase 3F `SEARCH_FAILED` is a different archive | Keep the statuses distinct |

Positive findings to keep visible are C1, C4, C7, and C10. Negative findings to keep visible are C2, C6, C16, and C23.
