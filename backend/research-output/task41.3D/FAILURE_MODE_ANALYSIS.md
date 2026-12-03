# Failure-mode analysis

Codes are the frozen verifier codes. A candidate can carry more than one code, so the entry counts are not a partition of the invalid candidates. The scenario denominator for model arms is the 82 scenarios with a Direct LLM response. Primary F, 96 scenarios, is the denominator for Rule.

## Date verdicts and what they do not say

Rule A on Primary F: date `PASS` on 73 scenarios, of which 4 are empty plans, and no date verdict on 27 (14 `INFEASIBLE`, 13 `INSUFFICIENT_INFORMATION`). No Rule candidate carries a violation code. `SEARCH_FAILED` is absent.

Direct LLM, 410 responses: the trial-level mean raw fraction is 0.911 and the verified fraction is 0.737. The difference is proposed coverage that the date verdict does not accept. Across the archived plans that were replayed, the combined verdict is `PASS` on 0 of 1,143 plans, because `TIME_CONFLICT` is unevaluated when the plan has no start time. Date-level success is the coverage metric. It is not freedom from clock-time conflict.

`UNKNOWN` is a verifier or information outcome. It adds nothing to verified coverage. It is not infeasibility. The 13 insufficient-information scenarios are `UNKNOWN` for CP-SAT because a duration, limit, availability value, or schedule was missing and was not invented. Rule returns `INSUFFICIENT_INFORMATION`. The model was still called. Sixteen of its responses are `NOT_EVALUABLE` with no assignment list, and the scenario fraction on all 13 is 0.

## Violation codes

| Arm | Code | Scenarios | Entries |
|---|---|---:|---:|
| B | `REQUIRED_MISSING` | 6/82 | 1,024 |
| B | `WORKLOAD_EXCEEDED` | 4/82 | 20 |
| C | `REQUIRED_MISSING` | 4/82 | 954 |
| C | `WORKLOAD_EXCEEDED` | 2/82 | 8 |
| C | `AFTER_DEADLINE` | 1/82 | 8 |

Rule: no date-level violation code on 96/96. Provider failures after the allowed retry: 0. Invalid responses: 6/410. The output-token field never reached 2,000, so the invalid responses are not documented truncations at the cap.

`REQUIRED_MISSING` is the dominant model failure. It appears in the large and medium feasible scenarios `P3G-024`, `P3G-025`, `P3G-028`, `P3G-030`, `P3G-073`, and `P3G-074`. Workload failures are `P3G-043`–`P3G-046`. The deadline code appears only for Consolidation on `P3G-074`.

## Representative cases

The selection criteria were fixed as the largest coverage gap, the most common violation, a rescue if one existed, a quality change at equal coverage, a search failure on a feasible reference, a partial-recovery comparison, and a missing-information refusal.

`P3G-074` has the largest Direct LLM gap. Track F requires 126 occurrences. CP-SAT and Rule both verify all 126. Rule uses 127 search nodes. All five model trials fail: one invalid response and four date `FAIL` results dominated by `REQUIRED_MISSING`. Final Hybrid selects A on every trial. Product scope rejects the 126 eligible misses. The Track F failure is not the product rejection.

`P3G-029` is the largest minutes difference at matched full coverage: Best Verified A/B is 60 minutes above Rule, and the deadline buffer is 21 days shorter. The lexicographic preference for spare minutes produces an earlier schedule.

No Phase 3G scenario has a feasible CP-SAT reference, a failed Rule plan, and a verified model plan. The rescue list is empty. `P3G-067` is a partial product success that matches the proved maximum of 1 out of 3 eligible occurrences, rather than a gap. `P3G-075` is missing a duration. CP-SAT is `UNKNOWN`, Rule is `INSUFFICIENT_INFORMATION`, and the product date shortfall is a separate label. Missing information was not turned into a proof of infeasibility by the reference.

## Phase 3F, for scale only

Phase 3F is a different 12-scenario set and is not pooled with these tests. Its rule run verified 202/308 occurrences. It returned `SEARCH_FAILED` at 256 nodes on `overflow-28` and `halfcap-48`, both of which were constructed as infeasible. The same prompt family with one `gpt-4o-mini` call verified 4/308 occurrences. Those large infeasible searches are a different event from Phase 3G, where the four search-stress scenarios were proved infeasible by Rule in 17 to 29 nodes and the model was not called.
