# Task 41.3C descriptive results

These figures describe the archived run. They are not hypothesis tests, confidence intervals, or a claim that one arm is significantly better than another. Repetitions stay nested inside scenario identifiers. The analysis-ready rows are `data/analysis-ready/scenarios.jsonl` and `data/analysis-ready/trials.jsonl`.

Primary F is the 96 scenarios whose Track F required count is positive. The required counts sum to 859. Empty F is `P3G-001` through `P3G-004`, reported separately. Solver-feasible nonempty F is the 69 scenarios whose Track F reference is `OPTIMAL` and whose required count is positive. Those 69 required counts sum to 624. The 14 `INFEASIBLE` and 13 `UNKNOWN` scenarios stay in Primary F and contribute zero verified coverage. They are not treated as feasible.

A date verdict of `PASS` supplies the verified count. `FAIL`, `UNKNOWN`, a skipped arm, and a missing candidate contribute zero when the trial is observed. Provider failures would have been missing in this primary table and zero in a sensitivity table. No logical call ended as a provider failure, so the two representations are the same for this run.

## Rule A

Rule A ran once per scenario. Workload scope `all_dates`.

| Outcome | Scenarios |
|---|---:|
| `PLAN_GENERATED`, date `PASS` | 73 |
| `INFEASIBLE` | 14 |
| `INSUFFICIENT_INFORMATION` | 13 |
| `SEARCH_FAILED` | 0 |

The 73 passing plans are the 4 empty plans plus 69 nonempty full recoveries. On Primary F the full-recovery rate is 69/96. The pooled companion is 624/859. On the 69 solver-feasible nonempty scenarios the rate is 69/69 and the pooled companion is 624/624. The rule search used 917 nodes in total, with a maximum of 127 against the limit of 256. No search stopped on the node cap. Total rule runtime was 108.3 ms. No Rule candidate carried a date-level violation code. The 14 infeasible outcomes were produced by the rule search itself. They were not copied from the CP-SAT status.

## Direct LLM B

Five trials were stored for every scenario. B was skipped for the 14 proved Rule infeasible scenarios (70 trials) and the 4 verified empty plans (20 trials). The other 410 trials called the model.

| Date verdict | Trials, of 500 |
|---|---:|
| `PASS` | 302 |
| `FAIL` | 41 |
| `UNKNOWN` | 45 |
| Not run | 112 |

All 302 passing trials assign the whole required set. On Primary F, 302/480 trials are full recoveries. The unweighted mean of the 96 scenario fractions is 302/480. The pooled companion, using the trial-mean verified count of each scenario, is 301.4/859. On the 69 feasible nonempty scenarios the unweighted full-recovery rate is 0.875 and the pooled companion is 301.4/624. Every verified B occurrence lies in that feasible set. B did not verify a scenario the rule had left unverified.

Six trials are `invalid_response`. They remain in the coverage denominator with verified count 0. Forty-one trials have date verdict `FAIL`, and 45 have `UNKNOWN`. The `UNKNOWN` trials are the provisional outcomes. Their verified coverage is zero.

Recorded date-level violation entries, and the number of scenarios in which the code appears at least once, with Primary F as the denominator:

| Code | Scenarios | Entries across trial records |
|---|---:|---:|
| `REQUIRED_MISSING` | 6/96 | 1,024 |
| `WORKLOAD_EXCEEDED` | 4/96 | 20 |

Among resolved solver scenarios, the model's feasibility field matched the solver class on 340/345 trials that stated a claim. The five disagreements are all five trials of `P3G-090`: the field says `NOT_EVALUABLE`, the date verdict is `PASS`, and the Track F reference is `OPTIMAL`. The label disagrees. The verified coverage does not.

## Best Verified A/B and Consolidation C

Best Verified A/B is a derived arm. It makes no extra call. Its Primary F rate is 69/96 and its pooled coverage is 624/859, the same as Rule A. B was the better verified original on 80 trials, all by the frozen quality order at equal full coverage. B rescued a failed A on 0 trials.

C was skipped for proved infeasibility (70), a verified empty plan (20), and the absence of an assignment list on both A and B (20). The other 390 trials called C. Date verdicts are `PASS` 325, `FAIL` 23, `UNKNOWN` 42, and not run 110. On Primary F the full-recovery rate is 325/480. The pooled companion is 393.0/859. On the feasible nonempty set the unweighted rate is 0.942 and the pooled companion is 393.0/624.

C violation entries:

| Code | Scenarios | Entries across trial records |
|---|---:|---:|
| `REQUIRED_MISSING` | 4/96 | 954 |
| `WORKLOAD_EXCEEDED` | 2/96 | 8 |
| `AFTER_DEADLINE` | 1/96 | 8 |

C improved quality, at equal verified coverage, on 9 trials. C rescued coverage on 0 trials.

## Final Hybrid

Final Hybrid is derived from the same A, B, and C records. On Primary F its full-recovery rate is 69/96 and its pooled coverage is 624/859. That is the same coverage as Rule A. The arm does not add verified occurrences beyond the rule.

Selected source across 500 trials:

| Selected source | Trials | Selection reason |
|---|---:|---|
| A | 276 | `verified_original_retained` |
| B | 80 | `verified_original_retained` |
| C | 9 | `consolidation_improved_quality` |
| None | 135 | `no_eligible_candidate` 90, `provisional_only` 45 |

The 80 B selections and 9 C selections keep full coverage and prefer a later source on the frozen quality order. Provisional trials contribute zero verified coverage. Empty scenarios are `NOT_REQUIRED` and are outside Primary F.

## Track P product

The product procedure ran once on each of the 100 scenarios. No partial language-model arm was added.

| Outcome | Scenarios |
|---|---:|
| `FULL_RECOVERY` | 20 |
| `PARTIAL_RECOVERY` | 24 |
| `INFEASIBLE` | 50 |
| `NO_ELIGIBLE_MISSES` | 4 |
| `PRODUCT_SCOPE_REJECTED` | 2 |

The full probe returned `PLAN_GENERATED` on 20 scenarios and `INFEASIBLE` on 74. Partial search ran only after that infeasible probe: 74 attempts, of which 24 produced a verified subset and 50 did not. Probe counts were 0 on 70 scenarios, 1 on 22, and 2 on 2. No product search set `budgetReached`. Total product runtime was 36.0 ms.

Primary P contains the 94 scenarios with 1 to 100 eligible occurrences. Verified coverage sums to 91 and the eligible counts sum to 641. The unweighted mean of \(c_s / m_s\) is 0.307. The pooled companion is 91/641. Date verdict `PASS` on 44 scenarios and not run on 56. The four empty scenarios and two scope rejections are outside this denominator.

`P3G-073` has 112 eligible occurrences and `P3G-074` has 126. Both are `PRODUCT_SCOPE_REJECTED`. They were not cut down to 100.

For the 13 insufficient-information scenarios the product full probe returns `INFEASIBLE` with `step_exceeds_available_days` when the step has no free date. The CP-SAT reference remains `UNKNOWN` because the missing fact was not invented. Both statuses are kept. No exact gap is reported for those 13 scenarios.

## CP-SAT comparisons and quality

On the 81 Track P scenarios whose frozen status is `OPTIMAL` and whose eligible count is between 1 and 100, the absolute gap between the proved maximum and the product verified count is 0 on every scenario. The four empty optima are outside that set; their product count is also 0. `P3G-088`, `P3G-089`, and `P3G-090` are unrestricted: the proved maximum is 0, the product verified count is 0, and the secondary quality status is `UNDEFINED` because minimum remaining minutes is undefined.

The lexicographic quality model was solved only where the product count equalled a proved maximum. Status counts are `OPTIMAL` 82, `NOT_COMPARED` 15, and `UNDEFINED` 3. Of the 82 `OPTIMAL` rows, 38 have coverage 0 and therefore no schedule to score. The other 44 have defined minimum remaining minutes and deadline buffer on both the product plan and the reference. All 44 match on both metrics. A higher-coverage solver score was not compared with a lower-coverage product plan.

Track F quality for `P3G-074` remains the frozen `FEASIBLE` result. Exact quality optimality is not claimed for it.

## Combined verdicts

Replay reconstructed 1,143 archived plans. Date verdicts were `PASS` 992, `FAIL` 64, and `UNKNOWN` 87, with no mismatch against the stored records. Combined verdicts were `PASS` 0, `FAIL` 64, and `UNKNOWN` 1,079. `TIME_CONFLICT` was unevaluated on all 1,143 plans. A date-level pass does not establish freedom from clock-time conflict.

## Cost, tokens, and latency

| Quantity | Value |
|---|---|
| Logical calls | 800 |
| Physical attempts | 801 |
| Successful HTTP 200 | 800 |
| Transient timeout | 1, retried inside the same slot |
| HTTP 429 or 5xx | 0 |
| Input tokens | 3,020,666 |
| Cached input tokens | 2,283,776 |
| Output tokens | 98,829 |
| Missing usage on a successful response | 0 |
| Estimated cost | USD 0.3411141 |
| Spending cap | USD 7.20, not reached |
| Trial latency minimum | 0.40 ms |
| Trial latency median | 3,627 ms |
| Trial latency 90th percentile | 16,474 ms |
| Trial latency maximum | 99,722 ms |

The cost is \((3020666 - 2283776) \times 0.15 + 2283776 \times 0.075 + 98829 \times 0.60\), divided by one million. Skipped trials account for the sub-millisecond latency. The long tail is provider time on the larger prompts, including the one timeout.
