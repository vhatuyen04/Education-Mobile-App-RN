# Exact-reference analysis

H6 and H6P are estimates. They have no null hypothesis and no \(p\)-value. A mean gap of zero is the observed value on the scenarios that have an exact gap. It is not an equivalence claim. The bootstrap interval states the precision of that mean under scenario resampling.

## Track F

An exact gap exists when the feasibility model is `OPTIMAL` or `INFEASIBLE`. For `OPTIMAL`, the reference coverage is the required count. For `INFEASIBLE`, the reference coverage is 0. A positive heuristic count on an infeasible model would be `MODEL_INVALID` and would not be given a gap. None occurred. The 13 `UNKNOWN` scenarios have no exact gap.

| Arm | Scenarios with an exact gap | Mean occurrence gap | Interval | Median | Maximum |
|---|---:|---:|---|---:|---:|
| Rule A | 83 | 0 | [0, 0] | 0 | 0 |
| Direct LLM B | 69 | 4.68 | [0.64, 10.15] | 0 | 126 |
| Final Hybrid | 69 | 0 | [0, 0] | 0 | 0 |

Rule's 83 scenarios are the 69 nonempty optima and the 14 infeasible instances. The model's 69 are the nonempty optima on which it was called. The interval for the model lies above zero, so the mean occurrence gap is not zero, even though the median gap is zero. The mean is carried by a few large instances, including `P3G-073` (gap 112) and `P3G-074` (gap 126). Hybrid's gap matches Rule's on the 69.

The CP-SAT satisfaction solution is a feasibility reference. It is not, by that status alone, a globally optimal quality schedule. `P3G-074` proves full recovery of 126 occurrences and leaves the secondary quality model at `FEASIBLE`, objective 2874, bound 3060. Those two statuses stay separate. The budget was not increased.

## Track P

The product procedure is compared only with the Track P maximum-coverage reference. There is no `FEASIBLE` primary model with a bound to report, so the bound table is empty. Scope rejections `P3G-073` (112 eligible) and `P3G-074` (126 eligible) are excluded from the means.

Positive proved optima, \(c^\star > 0\), with \(1 \le m_s \le 100\): 44 scenarios. The product verified count equals the proved maximum on 44/44. The absolute gap is 0 on every scenario, and the gap divided by the eligible count is 0. The interval is [0, 0]. This rate is not inflated by zero-optimum cases.

Zero proved optima with a nonempty eligible set: 37 scenarios. The product verified count is also 0 on 37/37. These are unrecoverable under the product contract, including daily occupancy that leaves no free date and the three unrestricted scenarios `P3G-088`–`P3G-090`, whose quality metric is `UNDEFINED`. Matching a maximum of zero is a correct refusal, not a recovery success.

The 13 domain-unknown scenarios stay `UNKNOWN` in CP-SAT. The product probe can still return `INFEASIBLE` with `step_exceeds_available_days` when no free date exists. That product label is not a solver proof, and no exact gap is computed.

Where both the product plan and the lexicographic model have defined metrics, 44 comparisons match on minimum remaining minutes and on deadline buffer. Thirty-eight further `OPTIMAL` quality rows have coverage 0 and no schedule to score. Spare minutes here are remaining daily capacity after the assigned recoveries. They are not classical RCPSP activity slack.

No product count exceeds a proved maximum.
