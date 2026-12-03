# Reference validation

The pipeline accepted the reference only after the development expectations, the holdout intention checks, the frozen date verdict, and the exhaustive comparisons all held. A disagreement stops the script before the manifest is treated as final. The run that produced the frozen files exited with those checks satisfied.

No comparative Rule, Direct LLM, or Hybrid result was computed.

## Development fixtures

All twelve fixtures matched the hand-stated status and coverage on both tracks.

| Fixture | Track F | Track P | What the instance checks |
|---|---|---|---|
| DEV-01 | OPTIMAL, coverage 1 | OPTIMAL, coverage 1 | A single feasible assignment. The product witness uses 4 December because 3 December is occupied. |
| DEV-02 | INFEASIBLE | OPTIMAL, coverage 0 | Three misses and two dates. The product step already occupies both dates. |
| DEV-03 | INFEASIBLE | OPTIMAL, coverage 0 | Duration 50 exceeds the limit 30. |
| DEV-04 | OPTIMAL, coverage 2 | OPTIMAL, coverage 2 | Uniqueness and workload interact; the two dates are a permutation. |
| DEV-05 | OPTIMAL, coverage 1 | OPTIMAL, coverage 1 | Existing occupancy removes one date and leaves another. |
| DEV-06 | OPTIMAL, coverage 1 | OPTIMAL, coverage 1 | Sunday and one civil date are blocked. |
| DEV-07 | OPTIMAL, coverage 1 | OPTIMAL, coverage 1 | The only legal date is the deadline. |
| DEV-08 | UNKNOWN, insufficient information | UNKNOWN, insufficient information | The duration is missing and a one-minute bound does not exceed 60. |
| DEV-09 | UNKNOWN, insufficient information | UNKNOWN, insufficient information | The numeric limit is omitted and workload is unspecified. |
| DEV-10 | OPTIMAL, coverage 1 | OPTIMAL, coverage 1 | Explicit unrestricted workload with a null duration. |
| DEV-11 | INFEASIBLE | OPTIMAL, coverage 2 | Three misses, two dates, one recovery per date. |
| DEV-12 | INFEASIBLE | OPTIMAL, coverage 1 | `all_dates` rejects the overloaded as-of date. `recovery_dates` accepts 4 December. |

The information reasons are `missing_duration` for DEV-08 and `missing_daily_workload_limit` for DEV-09. The native solver status on those four track results is null.

## Exhaustive enumeration

The oracle compared 89 track instances and disagreed on none. Twenty-four of the comparisons are the development fixtures, both tracks. The remaining 65 are holdout instances small enough for the stated bound.

| Set | Track | Oracle status | Comparisons |
|---|---|---|---:|
| Development | F | OPTIMAL | 6 |
| Development | F | INFEASIBLE | 4 |
| Development | F | UNKNOWN | 2 |
| Development | P | OPTIMAL | 10 |
| Development | P | UNKNOWN | 2 |
| Holdout | F | OPTIMAL | 11 |
| Holdout | F | UNKNOWN | 13 |
| Holdout | P | OPTIMAL | 28 |
| Holdout | P | UNKNOWN | 13 |

The large intended-infeasible holdout cells, including I03, are above the enumeration bound. Their Track F status is the CP-SAT unsatisfiability proof, checked against the construction counting argument. Enumeration was not used as a substitute for that proof.

## Common verifier

The frozen verifier checked 174 candidates: 16 from the development fixtures and 158 from the holdout. Every date verdict is `PASS`. No violation code was returned.

The combined verdict is `PASS` for 47 candidates and `UNKNOWN` for 127. On those 127, the time verdict is `UNKNOWN` because `TIME_CONFLICT` was not evaluated: the reference assignments omit start times. The metric dictionary defines the verified count from the date verdict. The unevaluated time check is stored. It is not a date-constraint failure, and it is not counted as a verified time schedule.

No solver candidate was reclassified as `MODEL_INVALID`.

## Holdout reference outcomes

These counts are the 100 holdout scenarios. The summary file also prints a distribution over the 112 scenarios that include the development fixtures. The two tables answer different questions.

### Track F

| Status | Scenarios | Meaning |
|---|---:|---|
| OPTIMAL | 73 | A complete assignment is proved. Four of these are the empty E01 plans, with coverage 0. The other 69 assign 624 occurrences in total. |
| INFEASIBLE | 14 | No complete assignment exists. These are I01, I02, and I03. |
| UNKNOWN | 13 | The model was not built. These are U01–U04. |

P3G-059 and P3G-060 are the two lower-bound overload proofs inside I02. The other twelve infeasible models are ordinary unsatisfiable CP-SAT models. No primary Track F search stopped on the time limit.

### Track P

| Status | Scenarios | Meaning |
|---|---:|---|
| OPTIMAL | 85 | The maximum coverage is proved. The proved counts sum to 91. The eligible counts on these 85 scenarios sum to 623. |
| UNKNOWN | 13 | The same thirteen insufficient-information scenarios. |
| PRODUCT_SCOPE_REJECTED | 2 | P3G-073 has 112 eligible misses and P3G-074 has 126. No truncated model was solved. |

Proved Track P coverage, by scenario count: 0 on 41 scenarios, 1 on 19, 2 on 12, 3 on 6, 4 on 5, and 5 on 2.

The six P01 optima are proper subsets:

| Scenario | Proved coverage | Eligible count |
|---|---:|---:|
| P3G-067 | 1 | 3 |
| P3G-068 | 2 | 4 |
| P3G-069 | 1 | 3 |
| P3G-070 | 2 | 4 |
| P3G-071 | 2 | 4 |
| P3G-072 | 1 | 3 |

Track F for both over-cap scenarios is OPTIMAL. Their product scope rejection is a separate outcome and is not an infeasibility proof.

## Runtimes and the unproved quality case

Holdout primary models that were solved: 172, which is every holdout model that was built. Their wall times sum to 3.807 seconds, and the longest is 0.960 seconds. No holdout primary status is `FEASIBLE` or solver-level `UNKNOWN`. The twelve development fixtures were solved as well, and their expected statuses are the table above.

Track F lexicographic solves on the holdout: 69 `OPTIMAL`, 3 `UNDEFINED` because U05 has unrestricted workload, and one `FEASIBLE`.

P3G-074 is the unresolved quality case. Its primary full-assignment model is `OPTIMAL` at 0.505 seconds, with coverage 126. The secondary quality model reached the 30-second limit with native status `FEASIBLE`, objective value 2,874, and best bound 3,060. The incumbent quality is 100 remaining minutes and a deadline buffer of 1 day. The quality optimum is not established, and no exact gap is reported. This is a time-limit outcome on the secondary model of the largest scenario. It is not a disagreement with the verifier, and it does not change the proved coverage.

## Encoding discrepancies

No reference-encoding discrepancy remained at the freeze. The two construction errors found before any holdout file was accepted were corrected in the research-only generator and then regenerated:

- A weekly certificate placed a recovery on a date the product occupancy rule already uses. Track F certificates are no longer reused as product witnesses unless the product date was chosen for that contract.
- An occupancy fixture exceeded the historical limit on its own. The occupancy now fits alone and does not fit together with the recovery.

The enumeration oracle originally omitted the unassigned choice on Track P, so it understated the maximum coverage of DEV-11. The oracle now includes that choice. The comparison was rerun, and the partial outputs of the failed run were not kept.

Production source was not modified to resolve any of these differences.
