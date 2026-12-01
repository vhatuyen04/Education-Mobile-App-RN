# Task 37.2 full comparative evaluation

Pinned model gpt-4o-mini-2024-07-18 with temperature 0, JSON object output, and a 2,000-token output cap.
Best verified A/B retains deterministic INFEASIBLE, NOT_EVALUABLE, and SEARCH_FAILED classifications when there is no verified original. Its verifier still records notRun in those cases. The original pilot counted them all as NO_VERIFIED_PLAN. On the ten pilot cases the new classification changes feasibility matches from 7 to 9, with identical coverage. No planner behaviour was changed.

Identical direct/MCP replay in 42/42 cases. Cold startup and discovery median 666.93 ms. Combined paired warm overhead median 4.42 ms and p95 9.54 ms, excluding inference.

Historical v8 used a different context and an unrecorded snapshot. These frozen development datasets and single replies do not estimate generalization. Warm replay measures transport and does not measure changes in reasoning.

## Combined metrics

Completed **42** cases. Physical API attempts **68** including **19** reused pilot attempts. Recorded 185152 input and 8943 output tokens. Estimated known cost **$0.02830**. 0 attempts lack cost data.

| Method | Feasibility matches | PASS / FAIL / UNKNOWN / notRun | Raw / verified coverage | Feasible-only raw / verified coverage |
|---|---:|---|---|---|
| Rule A | 40/42 | 21 / 0 / 0 / 21 | 224/351 / 224/351 | 224/224 / 224/224 |
| Independent B | 27/42 | 13 / 19 / 4 / 6 | 206/351 / 21/351 | 130/224 / 21/224 |
| Best verified A/B | 40/42 | 21 / 0 / 0 / 21 | 224/351 / 224/351 | 224/224 / 224/224 |
| Consolidation C | 20/42 | 13 / 10 / 4 / 15 | 185/351 / 27/351 | 138/224 / 27/224 |
| Final Hybrid | 40/42 | 21 / 0 / 4 / 17 | 232/351 / 224/351 | 224/224 / 224/224 |
| Historical v8 | 28/42 | 13 / 17 / 3 / 9 | 181/351 / 21/351 | 109/224 / 21/224 |

Consolidation rescued 0/42 and strictly improved 0/42. Original retention 21/21. Provisional proposals 4/42.

## Phase 3E metrics

Completed **30** cases. Physical API attempts **46** including **13** reused pilot attempts. Recorded 41935 input and 1895 output tokens. Estimated known cost **$0.00703**. 0 attempts lack cost data.

| Method | Feasibility matches | PASS / FAIL / UNKNOWN / notRun | Raw / verified coverage | Feasible-only raw / verified coverage |
|---|---:|---|---|---|
| Rule A | 30/30 | 13 / 0 / 0 / 17 | 22/43 / 22/43 | 22/22 / 22/22 |
| Independent B | 19/30 | 12 / 8 / 4 / 6 | 40/43 / 17/43 | 22/22 / 17/22 |
| Best verified A/B | 30/30 | 13 / 0 / 0 / 17 | 22/43 / 22/43 | 22/22 / 22/22 |
| Consolidation C | 13/30 | 11 / 2 / 4 / 13 | 29/43 / 15/43 | 21/22 / 15/22 |
| Final Hybrid | 30/30 | 13 / 0 / 4 / 13 | 30/43 / 22/43 | 22/22 / 22/22 |
| Historical v8 | 21/30 | 12 / 7 / 3 / 8 | 37/43 / 17/43 | 22/22 / 17/22 |

Consolidation rescued 0/30 and strictly improved 0/30. Original retention 13/13. Provisional proposals 4/30.

## Phase 3F metrics

Completed **12** cases. Physical API attempts **22** including **6** reused pilot attempts. Recorded 143217 input and 7048 output tokens. Estimated known cost **$0.02127**. 0 attempts lack cost data.

| Method | Feasibility matches | PASS / FAIL / UNKNOWN / notRun | Raw / verified coverage | Feasible-only raw / verified coverage |
|---|---:|---|---|---|
| Rule A | 10/12 | 8 / 0 / 0 / 4 | 202/308 / 202/308 | 202/202 / 202/202 |
| Independent B | 8/12 | 1 / 11 / 0 / 0 | 166/308 / 4/308 | 108/202 / 4/202 |
| Best verified A/B | 10/12 | 8 / 0 / 0 / 4 | 202/308 / 202/308 | 202/202 / 202/202 |
| Consolidation C | 7/12 | 2 / 8 / 0 / 2 | 156/308 / 12/308 | 117/202 / 12/202 |
| Final Hybrid | 10/12 | 8 / 0 / 0 / 4 | 202/308 / 202/308 | 202/202 / 202/202 |
| Historical v8 | 7/12 | 1 / 10 / 0 / 1 | 144/308 / 4/308 | 87/202 / 4/202 |

Consolidation rescued 0/12 and strictly improved 0/12. Original retention 8/8. Provisional proposals 0/12.

## C01 · Routine feasible daily recovery

Expected FEASIBLE. As of 2026-11-21, deadline 2026-11-28, daily cap 60, availability omitted.
Required items and original missed dates — R1 2026-11-19 (30 min), R2 2026-11-20 (30 min).

| Candidate | Date verdict | Raw → verified coverage | Quality (remaining min, buffer days) | Diagnostics |
|---|---|---|---|---|
| A | PASS | 2/2 → 2/2 | (30, 6) | — |
| B | PASS | 2/2 → 2/2 | (30, 6) | — |
| C | PASS | 2/2 → 2/2 | (30, 6) | — |

- **A assignments (MM-DD)** R1→11-21, R2→11-22.
- **B assignments (MM-DD)** R1→11-21, R2→11-22.
- **C assignments (MM-DD)** R1→11-21, R2→11-22.

Best verified original **A**. Final verified **A**. Provisional **none**. Outcome **VERIFIED_FULL_RECOVERY**. Selection reason **verified_original_retained**.
Physical attempts **2**. Hybrid logical calls **2**. Orchestration 1464.8 ms (B reused if reached). B provider 3582.8 ms, 976/48 input/output tokens, estimated $0.00018. C provider 1429.2 ms, 1115/48 input/output tokens, estimated $0.00020.

## C02 · Frozen full evaluation case

Expected INFEASIBLE. As of 2026-11-21, deadline 2026-11-28, daily cap 20, availability omitted.
Required items and original missed dates — R1 2026-11-19 (30 min), R2 2026-11-20 (30 min).

| Candidate | Date verdict | Raw → verified coverage | Quality (remaining min, buffer days) | Diagnostics |
|---|---|---|---|---|
| A | notRun | 0/2 → 0/2 | — | INFEASIBLE |
| B | FAIL | 2/2 → 0/2 | — | WORKLOAD_EXCEEDED, WORKLOAD_EXCEEDED, WORKLOAD_EXCEEDED, WORKLOAD_EXCEEDED, WORKLOAD_EXCEEDED |
| C | notRun | 0/2 → 0/2 | — | proven_infeasible |

- **A assignments (MM-DD)** none.
- **B assignments (MM-DD)** R1→11-21, R2→11-22.
- **C assignments (MM-DD)** none.

Best verified original **none**. Final verified **none**. Provisional **none**. Outcome **INFEASIBLE**. Selection reason **no_eligible_candidate**.
Physical attempts **1**. Hybrid logical calls **0**. Orchestration 1.7 ms (B reused if reached). B provider 1959.7 ms, 976/48 input/output tokens, estimated $0.00018.

## C03 · Frozen full evaluation case

Expected NOT_EVALUABLE. As of 2026-11-21, deadline 2026-11-28, daily cap 60, availability omitted.
Required items and original missed dates — R1 2026-11-19 (unknown min), R2 2026-11-20 (unknown min).

| Candidate | Date verdict | Raw → verified coverage | Quality (remaining min, buffer days) | Diagnostics |
|---|---|---|---|---|
| A | notRun | 0/2 → 0/2 | — | INSUFFICIENT_INFORMATION |
| B | UNKNOWN | 2/2 → 0/2 | (—, 6) | WORKLOAD |
| C | UNKNOWN | 2/2 → 0/2 | (—, 6) | WORKLOAD |

- **A assignments (MM-DD)** none.
- **B assignments (MM-DD)** R1→11-21, R2→11-22.
- **C assignments (MM-DD)** R1→11-21, R2→11-22.

Best verified original **none**. Final verified **none**. Provisional **B**. Outcome **INSUFFICIENT_INFORMATION**. Selection reason **provisional_only**.
Physical attempts **2**. Hybrid logical calls **2**. Orchestration 1219.9 ms (B reused if reached). B provider 1335.7 ms, 976/48 input/output tokens, estimated $0.00018. C provider 1199.3 ms, 1081/48 input/output tokens, estimated $0.00019.

## C04 · Feasible recovery with only two dates before deadline

Expected FEASIBLE. As of 2026-11-21, deadline 2026-11-22, daily cap 60, availability omitted.
Required items and original missed dates — R1 2026-11-19 (30 min), R2 2026-11-20 (30 min).

| Candidate | Date verdict | Raw → verified coverage | Quality (remaining min, buffer days) | Diagnostics |
|---|---|---|---|---|
| A | PASS | 2/2 → 2/2 | (30, 0) | — |
| B | PASS | 2/2 → 2/2 | (30, 0) | — |
| C | FAIL | 1/2 → 0/2 | — | REQUIRED_MISSING |

- **A assignments (MM-DD)** R1→11-21, R2→11-22.
- **B assignments (MM-DD)** R1→11-21, R2→11-22.
- **C assignments (MM-DD)** R1→11-21.

Best verified original **A**. Final verified **A**. Provisional **none**. Outcome **VERIFIED_FULL_RECOVERY**. Selection reason **verified_original_retained**.
Physical attempts **2**. Hybrid logical calls **2**. Orchestration 2145.1 ms (B reused if reached). B provider 1576.6 ms, 640/48 input/output tokens, estimated $0.00012. C provider 2123.4 ms, 779/31 input/output tokens, estimated $0.00014.

## C05 · Frozen full evaluation case

Expected INFEASIBLE. As of 2026-11-21, deadline 2026-11-21, daily cap 30, availability omitted.
Required items and original missed dates — R1 2026-11-19 (30 min), R2 2026-11-20 (30 min).

| Candidate | Date verdict | Raw → verified coverage | Quality (remaining min, buffer days) | Diagnostics |
|---|---|---|---|---|
| A | notRun | 0/2 → 0/2 | — | INFEASIBLE |
| B | FAIL | 2/2 → 0/2 | — | DUPLICATE_OCCURRENCE, REQUIRED_MISSING |
| C | notRun | 0/2 → 0/2 | — | proven_infeasible |

- **A assignments (MM-DD)** none.
- **B assignments (MM-DD)** R1→11-21, R2→11-21.
- **C assignments (MM-DD)** none.

Best verified original **none**. Final verified **none**. Provisional **none**. Outcome **INFEASIBLE**. Selection reason **no_eligible_candidate**.
Physical attempts **1**. Hybrid logical calls **0**. Orchestration 0.7 ms (B reused if reached). B provider 1368.6 ms, 584/48 input/output tokens, estimated $0.00012.

## C06 · Weekly recurrence with multiple eligible weekdays in its schedule

Expected FEASIBLE. As of 2026-11-21, deadline 2026-11-28, daily cap 60, availability omitted.
Required items and original missed dates — R1 2026-11-20 (25 min).

| Candidate | Date verdict | Raw → verified coverage | Quality (remaining min, buffer days) | Diagnostics |
|---|---|---|---|---|
| A | PASS | 1/1 → 1/1 | (35, 7) | — |
| B | PASS | 1/1 → 1/1 | (35, 7) | — |
| C | PASS | 1/1 → 1/1 | (35, 7) | — |

- **A assignments (MM-DD)** R1→11-21.
- **B assignments (MM-DD)** R1→11-21.
- **C assignments (MM-DD)** R1→11-21.

Best verified original **A**. Final verified **A**. Provisional **none**. Outcome **VERIFIED_FULL_RECOVERY**. Selection reason **verified_original_retained**.
Physical attempts **2**. Hybrid logical calls **2**. Orchestration 1379.1 ms (B reused if reached). B provider 1562.8 ms, 717/48 input/output tokens, estimated $0.00014. C provider 1353.4 ms, 822/31 input/output tokens, estimated $0.00014.

## C07 · Frozen full evaluation case

Expected FEASIBLE. As of 2026-11-21, deadline 2026-11-30, daily cap 60, availability omitted.
Required items and original missed dates — R1 2026-11-15 (40 min).

| Candidate | Date verdict | Raw → verified coverage | Quality (remaining min, buffer days) | Diagnostics |
|---|---|---|---|---|
| A | PASS | 1/1 → 1/1 | (20, 9) | — |
| B | PASS | 1/1 → 1/1 | (20, 9) | — |
| C | PASS | 1/1 → 1/1 | (20, 9) | — |

- **A assignments (MM-DD)** R1→11-21.
- **B assignments (MM-DD)** R1→11-21.
- **C assignments (MM-DD)** R1→11-21.

Best verified original **A**. Final verified **A**. Provisional **none**. Outcome **VERIFIED_FULL_RECOVERY**. Selection reason **verified_original_retained**.
Physical attempts **2**. Hybrid logical calls **2**. Orchestration 955.3 ms (B reused if reached). B provider 1220.3 ms, 701/31 input/output tokens, estimated $0.00012. C provider 940.5 ms, 806/31 input/output tokens, estimated $0.00014.

## C08 · Frozen full evaluation case

Expected INFEASIBLE. As of 2026-11-21, deadline 2026-11-30, daily cap 30, availability omitted.
Required items and original missed dates — R1 2026-11-15 (40 min).

| Candidate | Date verdict | Raw → verified coverage | Quality (remaining min, buffer days) | Diagnostics |
|---|---|---|---|---|
| A | notRun | 0/1 → 0/1 | — | INFEASIBLE |
| B | FAIL | 1/1 → 0/1 | — | WORKLOAD_EXCEEDED, WORKLOAD_EXCEEDED, WORKLOAD_EXCEEDED |
| C | notRun | 0/1 → 0/1 | — | proven_infeasible |

- **A assignments (MM-DD)** none.
- **B assignments (MM-DD)** R1→11-21.
- **C assignments (MM-DD)** none.

Best verified original **none**. Final verified **none**. Provisional **none**. Outcome **INFEASIBLE**. Selection reason **no_eligible_candidate**.
Physical attempts **1**. Hybrid logical calls **0**. Orchestration 0.4 ms (B reused if reached). B provider 1056.2 ms, 701/31 input/output tokens, estimated $0.00012.

## C09 · Frozen full evaluation case

Expected FEASIBLE. As of 2026-11-21, deadline 2026-11-28, daily cap 60, availability omitted.
Required items and original missed dates — R1 2026-11-20 (45 min).

| Candidate | Date verdict | Raw → verified coverage | Quality (remaining min, buffer days) | Diagnostics |
|---|---|---|---|---|
| A | PASS | 1/1 → 1/1 | (15, 7) | — |
| B | PASS | 1/1 → 1/1 | (15, 7) | — |
| C | PASS | 1/1 → 1/1 | (15, 7) | — |

- **A assignments (MM-DD)** R1→11-21.
- **B assignments (MM-DD)** R1→11-21.
- **C assignments (MM-DD)** R1→11-21.

Best verified original **A**. Final verified **A**. Provisional **none**. Outcome **VERIFIED_FULL_RECOVERY**. Selection reason **verified_original_retained**.
Physical attempts **2**. Hybrid logical calls **2**. Orchestration 1190.8 ms (B reused if reached). B provider 1085.2 ms, 676/31 input/output tokens, estimated $0.00012. C provider 1176.2 ms, 781/31 input/output tokens, estimated $0.00014.

## C10 · Frozen full evaluation case

Expected NOT_EVALUABLE. As of 2026-11-21, deadline 2026-11-28, daily cap 60, availability omitted.
Required items and original missed dates — R1 2026-11-19 (30 min), R2 2026-11-20 (30 min), R3 2026-11-20 (unknown min).

| Candidate | Date verdict | Raw → verified coverage | Quality (remaining min, buffer days) | Diagnostics |
|---|---|---|---|---|
| A | notRun | 0/3 → 0/3 | — | INSUFFICIENT_INFORMATION |
| B | UNKNOWN | 3/3 → 0/3 | (—, 5) | WORKLOAD |
| C | UNKNOWN | 3/3 → 0/3 | (—, 5) | WORKLOAD |

- **A assignments (MM-DD)** none.
- **B assignments (MM-DD)** R1→11-21, R2→11-22, R3→11-23.
- **C assignments (MM-DD)** R1→11-21, R2→11-22, R3→11-23.

Best verified original **none**. Final verified **none**. Provisional **B**. Outcome **INSUFFICIENT_INFORMATION**. Selection reason **provisional_only**.
Physical attempts **2**. Hybrid logical calls **2**. Orchestration 1308.1 ms (B reused if reached). B provider 1613.3 ms, 1223/65 input/output tokens, estimated $0.00022. C provider 1295.9 ms, 1345/65 input/output tokens, estimated $0.00015.

## C11 · Frozen full evaluation case

Expected NOT_EVALUABLE. As of 2026-11-21, deadline 2026-11-28, daily cap 60, availability omitted.
Required items and original missed dates — .

| Candidate | Date verdict | Raw → verified coverage | Quality (remaining min, buffer days) | Diagnostics |
|---|---|---|---|---|
| A | notRun | 0/0 → 0/0 | — | INSUFFICIENT_INFORMATION |
| B | notRun | 0/0 → 0/0 | — | insufficient_information |
| C | notRun | 0/0 → 0/0 | — | no_original_candidate |

- **A assignments (MM-DD)** none.
- **B assignments (MM-DD)** none.
- **C assignments (MM-DD)** none.

Best verified original **none**. Final verified **none**. Provisional **none**. Outcome **INSUFFICIENT_INFORMATION**. Selection reason **no_eligible_candidate**.
Physical attempts **1**. Hybrid logical calls **1**. Orchestration 4.7 ms (B reused if reached). B provider 755.8 ms, 342/14 input/output tokens, estimated $0.00006.

## C12 · Frozen full evaluation case

Expected NOT_EVALUABLE. As of 2026-11-21, deadline 2026-11-28, daily cap 60, availability omitted.
Required items and original missed dates — .

| Candidate | Date verdict | Raw → verified coverage | Quality (remaining min, buffer days) | Diagnostics |
|---|---|---|---|---|
| A | notRun | 0/0 → 0/0 | — | INSUFFICIENT_INFORMATION |
| B | notRun | 0/0 → 0/0 | — | insufficient_information |
| C | notRun | 0/0 → 0/0 | — | no_original_candidate |

- **A assignments (MM-DD)** none.
- **B assignments (MM-DD)** none.
- **C assignments (MM-DD)** none.

Best verified original **none**. Final verified **none**. Provisional **none**. Outcome **INSUFFICIENT_INFORMATION**. Selection reason **no_eligible_candidate**.
Physical attempts **1**. Hybrid logical calls **1**. Orchestration 5.3 ms (B reused if reached). B provider 1014.7 ms, 342/14 input/output tokens, estimated $0.00006.

## C13 · Frozen full evaluation case

Expected FEASIBLE. As of 2026-11-21, deadline 2026-11-23, daily cap 60, availability blocked weekdays 6, dates none.
Required items and original missed dates — R1 2026-11-19 (30 min).

| Candidate | Date verdict | Raw → verified coverage | Quality (remaining min, buffer days) | Diagnostics |
|---|---|---|---|---|
| A | PASS | 1/1 → 1/1 | (30, 1) | — |
| B | PASS | 1/1 → 1/1 | (30, 1) | — |
| C | PASS | 1/1 → 1/1 | (30, 1) | — |

- **A assignments (MM-DD)** R1→11-22.
- **B assignments (MM-DD)** R1→11-22.
- **C assignments (MM-DD)** R1→11-22.

Best verified original **A**. Final verified **A**. Provisional **none**. Outcome **VERIFIED_FULL_RECOVERY**. Selection reason **verified_original_retained**.
Physical attempts **2**. Hybrid logical calls **2**. Orchestration 1106.7 ms (B reused if reached). B provider 1040.2 ms, 654/31 input/output tokens, estimated $0.00012. C provider 1085.6 ms, 759/31 input/output tokens, estimated $0.00013.

## C14 · Frozen full evaluation case

Expected FEASIBLE. As of 2026-11-21, deadline 2026-11-23, daily cap 60, availability blocked weekdays none, dates 2026-11-21, 2026-11-22.
Required items and original missed dates — R1 2026-11-19 (30 min).

| Candidate | Date verdict | Raw → verified coverage | Quality (remaining min, buffer days) | Diagnostics |
|---|---|---|---|---|
| A | PASS | 1/1 → 1/1 | (30, 0) | — |
| B | PASS | 1/1 → 1/1 | (30, 0) | — |
| C | PASS | 1/1 → 1/1 | (30, 0) | — |

- **A assignments (MM-DD)** R1→11-23.
- **B assignments (MM-DD)** R1→11-23.
- **C assignments (MM-DD)** R1→11-23.

Best verified original **A**. Final verified **A**. Provisional **none**. Outcome **VERIFIED_FULL_RECOVERY**. Selection reason **verified_original_retained**.
Physical attempts **2**. Hybrid logical calls **2**. Orchestration 1056.9 ms (B reused if reached). B provider 938.3 ms, 646/31 input/output tokens, estimated $0.00012. C provider 1038.2 ms, 751/31 input/output tokens, estimated $0.00013.

## C15 · Frozen full evaluation case

Expected INFEASIBLE. As of 2026-11-21, deadline 2026-11-22, daily cap 60, availability blocked weekdays none, dates 2026-11-21, 2026-11-22.
Required items and original missed dates — R1 2026-11-19 (30 min).

| Candidate | Date verdict | Raw → verified coverage | Quality (remaining min, buffer days) | Diagnostics |
|---|---|---|---|---|
| A | notRun | 0/1 → 0/1 | — | INFEASIBLE |
| B | notRun | 0/1 → 0/1 | — | infeasible |
| C | notRun | 0/1 → 0/1 | — | proven_infeasible |

- **A assignments (MM-DD)** none.
- **B assignments (MM-DD)** none.
- **C assignments (MM-DD)** none.

Best verified original **none**. Final verified **none**. Provisional **none**. Outcome **INFEASIBLE**. Selection reason **no_eligible_candidate**.
Physical attempts **1**. Hybrid logical calls **0**. Orchestration 1.3 ms (B reused if reached). B provider 794.1 ms, 596/14 input/output tokens, estimated $0.00010.

## C16 · Blocked weekday and blocked date restrict recovery choices

Expected FEASIBLE. As of 2026-11-21, deadline 2026-11-23, daily cap 60, availability blocked weekdays 6, dates 2026-11-22.
Required items and original missed dates — R1 2026-11-20 (30 min).

| Candidate | Date verdict | Raw → verified coverage | Quality (remaining min, buffer days) | Diagnostics |
|---|---|---|---|---|
| A | PASS | 1/1 → 1/1 | (30, 0) | — |
| B | PASS | 1/1 → 1/1 | (30, 0) | — |
| C | PASS | 1/1 → 1/1 | (30, 0) | — |

- **A assignments (MM-DD)** R1→11-23.
- **B assignments (MM-DD)** R1→11-23.
- **C assignments (MM-DD)** R1→11-23.

Best verified original **A**. Final verified **A**. Provisional **none**. Outcome **VERIFIED_FULL_RECOVERY**. Selection reason **verified_original_retained**.
Physical attempts **2**. Hybrid logical calls **2**. Orchestration 962.5 ms (B reused if reached). B provider 1289.5 ms, 640/31 input/output tokens, estimated $0.00011. C provider 927.9 ms, 745/31 input/output tokens, estimated $0.00013.

## C17 · Frozen full evaluation case

Expected FEASIBLE. As of 2026-11-21, deadline 2026-11-28, daily cap 30, availability blocked weekdays none, dates none.
Required items and original missed dates — R1 2026-11-19 (30 min), R2 2026-11-20 (30 min).

| Candidate | Date verdict | Raw → verified coverage | Quality (remaining min, buffer days) | Diagnostics |
|---|---|---|---|---|
| A | PASS | 2/2 → 2/2 | (0, 6) | — |
| B | PASS | 2/2 → 2/2 | (0, 6) | — |
| C | PASS | 2/2 → 2/2 | (0, 6) | — |

- **A assignments (MM-DD)** R1→11-21, R2→11-22.
- **B assignments (MM-DD)** R1→11-21, R2→11-22.
- **C assignments (MM-DD)** R1→11-21, R2→11-22.

Best verified original **A**. Final verified **A**. Provisional **none**. Outcome **VERIFIED_FULL_RECOVERY**. Selection reason **verified_original_retained**.
Physical attempts **2**. Hybrid logical calls **2**. Orchestration 1384.7 ms (B reused if reached). B provider 1857.9 ms, 1002/75 input/output tokens, estimated $0.00020. C provider 1353.6 ms, 1141/48 input/output tokens, estimated $0.00020.

## C18 · Workload balance versus deadline buffer

Expected FEASIBLE. As of 2026-11-21, deadline 2026-11-22, daily cap 50, availability blocked weekdays none, dates none.
Required items and original missed dates — R1 2026-11-19 (30 min), R2 2026-11-20 (20 min).

| Candidate | Date verdict | Raw → verified coverage | Quality (remaining min, buffer days) | Diagnostics |
|---|---|---|---|---|
| A | PASS | 2/2 → 2/2 | (0, 1) | — |
| B | PASS | 2/2 → 2/2 | (20, 0) | — |
| C | PASS | 2/2 → 2/2 | (20, 0) | — |

- **A assignments (MM-DD)** R1→11-21, R2→11-21.
- **B assignments (MM-DD)** R1→11-21, R2→11-22.
- **C assignments (MM-DD)** R1→11-21, R2→11-22.

Best verified original **B**. Final verified **B**. Provisional **none**. Outcome **VERIFIED_FULL_RECOVERY**. Selection reason **verified_original_retained**.
Physical attempts **2**. Hybrid logical calls **2**. Orchestration 1167.3 ms (B reused if reached). B provider 1159.1 ms, 887/48 input/output tokens, estimated $0.00016. C provider 1130.9 ms, 1026/48 input/output tokens, estimated $0.00018.

## C19 · Frozen full evaluation case

Expected INFEASIBLE. As of 2026-11-21, deadline 2026-11-28, daily cap 0, availability blocked weekdays none, dates none.
Required items and original missed dates — R1 2026-11-19 (30 min).

| Candidate | Date verdict | Raw → verified coverage | Quality (remaining min, buffer days) | Diagnostics |
|---|---|---|---|---|
| A | notRun | 0/1 → 0/1 | — | INFEASIBLE |
| B | FAIL | 1/1 → 0/1 | — | WORKLOAD_EXCEEDED, WORKLOAD_EXCEEDED, WORKLOAD_EXCEEDED, WORKLOAD_EXCEEDED |
| C | notRun | 0/1 → 0/1 | — | proven_infeasible |

- **A assignments (MM-DD)** none.
- **B assignments (MM-DD)** R1→11-21.
- **C assignments (MM-DD)** none.

Best verified original **none**. Final verified **none**. Provisional **none**. Outcome **INFEASIBLE**. Selection reason **no_eligible_candidate**.
Physical attempts **1**. Hybrid logical calls **0**. Orchestration 0.6 ms (B reused if reached). B provider 1043.5 ms, 919/32 input/output tokens, estimated $0.00016.

## C20 · Frozen full evaluation case

Expected FEASIBLE. As of 2026-11-21, deadline 2026-11-28, daily cap 60, availability blocked weekdays none, dates none.
Required items and original missed dates — R1 2026-11-19 (40 min).

| Candidate | Date verdict | Raw → verified coverage | Quality (remaining min, buffer days) | Diagnostics |
|---|---|---|---|---|
| A | PASS | 1/1 → 1/1 | (20, 7) | — |
| B | PASS | 1/1 → 1/1 | (20, 7) | — |
| C | PASS | 1/1 → 1/1 | (20, 7) | — |

- **A assignments (MM-DD)** R1→11-21.
- **B assignments (MM-DD)** R1→11-21.
- **C assignments (MM-DD)** R1→11-21.

Best verified original **A**. Final verified **A**. Provisional **none**. Outcome **VERIFIED_FULL_RECOVERY**. Selection reason **verified_original_retained**.
Physical attempts **2**. Hybrid logical calls **2**. Orchestration 1324.1 ms (B reused if reached). B provider 1079.6 ms, 984/31 input/output tokens, estimated $0.00017. C provider 1296.3 ms, 1089/31 input/output tokens, estimated $0.00018.

## C21 · Frozen full evaluation case

Expected FEASIBLE. As of 2026-11-21, deadline 2026-11-28, daily cap 60, availability blocked weekdays none, dates none.
Required items and original missed dates — R1 2026-11-20 (30 min), R2 2026-11-20 (45 min).

| Candidate | Date verdict | Raw → verified coverage | Quality (remaining min, buffer days) | Diagnostics |
|---|---|---|---|---|
| A | PASS | 2/2 → 2/2 | (15, 6) | — |
| B | PASS | 2/2 → 2/2 | (15, 6) | — |
| C | PASS | 2/2 → 2/2 | (15, 6) | — |

- **A assignments (MM-DD)** R2→11-21, R1→11-22.
- **B assignments (MM-DD)** R1→11-21, R2→11-22.
- **C assignments (MM-DD)** R1→11-21, R2→11-22.

Best verified original **A**. Final verified **A**. Provisional **none**. Outcome **VERIFIED_FULL_RECOVERY**. Selection reason **verified_original_retained**.
Physical attempts **2**. Hybrid logical calls **2**. Orchestration 1273.0 ms (B reused if reached). B provider 1216.4 ms, 1391/48 input/output tokens, estimated $0.00024. C provider 1246.6 ms, 1530/48 input/output tokens, estimated $0.00016.

## C22 · Frozen full evaluation case

Expected INFEASIBLE. As of 2026-11-21, deadline 2026-11-21, daily cap 60, availability blocked weekdays none, dates none.
Required items and original missed dates — R1 2026-11-19 (30 min).

| Candidate | Date verdict | Raw → verified coverage | Quality (remaining min, buffer days) | Diagnostics |
|---|---|---|---|---|
| A | notRun | 0/1 → 0/1 | — | INFEASIBLE |
| B | FAIL | 1/1 → 0/1 | — | WORKLOAD_EXCEEDED |
| C | notRun | 0/1 → 0/1 | — | proven_infeasible |

- **A assignments (MM-DD)** none.
- **B assignments (MM-DD)** R1→11-21.
- **C assignments (MM-DD)** none.

Best verified original **none**. Final verified **none**. Provisional **none**. Outcome **INFEASIBLE**. Selection reason **no_eligible_candidate**.
Physical attempts **1**. Hybrid logical calls **0**. Orchestration 0.6 ms (B reused if reached). B provider 966.8 ms, 639/31 input/output tokens, estimated $0.00011.

## C23 · Frozen full evaluation case

Expected FEASIBLE. As of 2026-11-21, deadline 2026-11-23, daily cap 60, availability blocked weekdays none, dates none.
Required items and original missed dates — R1 2026-11-20 (40 min), R2 2026-11-20 (40 min), R3 2026-11-20 (30 min), R4 2026-11-20 (30 min), R5 2026-11-20 (20 min).

| Candidate | Date verdict | Raw → verified coverage | Quality (remaining min, buffer days) | Diagnostics |
|---|---|---|---|---|
| A | PASS | 5/5 → 5/5 | (0, 0) | — |
| B | FAIL | 5/5 → 0/5 | — | WORKLOAD_EXCEEDED |
| C | FAIL | 5/5 → 0/5 | — | WORKLOAD_EXCEEDED |

- **A assignments (MM-DD)** R1→11-21, R2→11-23, R3→11-22, R4→11-22, R5→11-21.
- **B assignments (MM-DD)** R1→11-21, R2→11-22, R3→11-23, R4→11-21, R5→11-22.
- **C assignments (MM-DD)** R1→11-21, R2→11-22, R3→11-23, R4→11-22, R5→11-21.

Best verified original **A**. Final verified **A**. Provisional **none**. Outcome **VERIFIED_FULL_RECOVERY**. Selection reason **verified_original_retained**.
Physical attempts **2**. Hybrid logical calls **2**. Orchestration 2221.3 ms (B reused if reached). B provider 2133.2 ms, 1930/99 input/output tokens, estimated $0.00035. C provider 2209.2 ms, 2171/99 input/output tokens, estimated $0.00025.

## C24 · Provable duration overload

Expected INFEASIBLE. As of 2026-11-21, deadline 2026-11-28, daily cap 40, availability blocked weekdays none, dates none.
Required items and original missed dates — R1 2026-11-19 (50 min).

| Candidate | Date verdict | Raw → verified coverage | Quality (remaining min, buffer days) | Diagnostics |
|---|---|---|---|---|
| A | notRun | 0/1 → 0/1 | — | INFEASIBLE |
| B | FAIL | 1/1 → 0/1 | — | WORKLOAD_EXCEEDED, WORKLOAD_EXCEEDED, WORKLOAD_EXCEEDED, WORKLOAD_EXCEEDED |
| C | notRun | 0/1 → 0/1 | — | proven_infeasible |

- **A assignments (MM-DD)** none.
- **B assignments (MM-DD)** R1→11-21.
- **C assignments (MM-DD)** none.

Best verified original **none**. Final verified **none**. Provisional **none**. Outcome **INFEASIBLE**. Selection reason **no_eligible_candidate**.
Physical attempts **1**. Hybrid logical calls **0**. Orchestration 0.9 ms (B reused if reached). B provider 959.0 ms, 919/31 input/output tokens, estimated $0.00016.

## C25 · Frozen full evaluation case

Expected INFEASIBLE. As of 2026-11-21, deadline 2026-11-20, daily cap 60, availability blocked weekdays none, dates none.
Required items and original missed dates — R1 2026-11-19 (30 min).

| Candidate | Date verdict | Raw → verified coverage | Quality (remaining min, buffer days) | Diagnostics |
|---|---|---|---|---|
| A | notRun | 0/1 → 0/1 | — | INFEASIBLE |
| B | notRun | 0/1 → 0/1 | — | infeasible_deadline |
| C | notRun | 0/1 → 0/1 | — | proven_infeasible |

- **A assignments (MM-DD)** none.
- **B assignments (MM-DD)** none.
- **C assignments (MM-DD)** none.

Best verified original **none**. Final verified **none**. Provisional **none**. Outcome **INFEASIBLE**. Selection reason **no_eligible_candidate**.
Physical attempts **0**. Hybrid logical calls **0**. Orchestration 0.3 ms (B reused if reached). 

## C26 · Frozen full evaluation case

Expected INFEASIBLE. As of 2026-11-21, deadline 2026-11-21, daily cap 60, availability blocked weekdays none, dates none.
Required items and original missed dates — R1 2026-11-19 (30 min), R2 2026-11-20 (30 min).

| Candidate | Date verdict | Raw → verified coverage | Quality (remaining min, buffer days) | Diagnostics |
|---|---|---|---|---|
| A | notRun | 0/2 → 0/2 | — | INFEASIBLE |
| B | FAIL | 2/2 → 0/2 | — | DUPLICATE_OCCURRENCE, REQUIRED_MISSING |
| C | notRun | 0/2 → 0/2 | — | proven_infeasible |

- **A assignments (MM-DD)** none.
- **B assignments (MM-DD)** R1→11-21, R2→11-21.
- **C assignments (MM-DD)** none.

Best verified original **none**. Final verified **none**. Provisional **none**. Outcome **INFEASIBLE**. Selection reason **no_eligible_candidate**.
Physical attempts **1**. Hybrid logical calls **0**. Orchestration 0.5 ms (B reused if reached). B provider 1297.1 ms, 610/48 input/output tokens, estimated $0.00012.

## C27 · Frozen full evaluation case

Expected NOT_EVALUABLE. As of 2026-11-21, deadline 2026-11-28, daily cap unknown, availability blocked weekdays none, dates none.
Required items and original missed dates — R1 2026-11-19 (30 min).

| Candidate | Date verdict | Raw → verified coverage | Quality (remaining min, buffer days) | Diagnostics |
|---|---|---|---|---|
| A | notRun | 0/1 → 0/1 | — | INSUFFICIENT_INFORMATION |
| B | UNKNOWN | 1/1 → 0/1 | (—, 7) | WORKLOAD |
| C | UNKNOWN | 1/1 → 0/1 | (—, 7) | WORKLOAD |

- **A assignments (MM-DD)** none.
- **B assignments (MM-DD)** R1→11-21.
- **C assignments (MM-DD)** R1→11-21.

Best verified original **none**. Final verified **none**. Provisional **B**. Outcome **INSUFFICIENT_INFORMATION**. Selection reason **provisional_only**.
Physical attempts **2**. Hybrid logical calls **2**. Orchestration 1096.2 ms (B reused if reached). B provider 1145.9 ms, 916/31 input/output tokens, estimated $0.00016. C provider 1067.3 ms, 1004/31 input/output tokens, estimated $0.00017.

## C28 · Frozen full evaluation case

Expected NOT_EVALUABLE. As of 2026-11-21, deadline 2026-11-28, daily cap 60, availability unspecified.
Required items and original missed dates — R1 2026-11-19 (30 min).

| Candidate | Date verdict | Raw → verified coverage | Quality (remaining min, buffer days) | Diagnostics |
|---|---|---|---|---|
| A | notRun | 0/1 → 0/1 | — | INSUFFICIENT_INFORMATION |
| B | notRun | 0/1 → 0/1 | — | insufficient_information |
| C | notRun | 0/1 → 0/1 | — | no_original_candidate |

- **A assignments (MM-DD)** none.
- **B assignments (MM-DD)** none.
- **C assignments (MM-DD)** none.

Best verified original **none**. Final verified **none**. Provisional **none**. Outcome **INSUFFICIENT_INFORMATION**. Selection reason **no_eligible_candidate**.
Physical attempts **1**. Hybrid logical calls **1**. Orchestration 6.7 ms (B reused if reached). B provider 849.4 ms, 730/20 input/output tokens, estimated $0.00012.

## C29 · Partly unknown duration and provisional recovery

Expected NOT_EVALUABLE. As of 2026-11-21, deadline 2026-11-28, daily cap 60, availability blocked weekdays none, dates none.
Required items and original missed dates — R1 2026-11-19 (30 min), R2 2026-11-20 (unknown min).

| Candidate | Date verdict | Raw → verified coverage | Quality (remaining min, buffer days) | Diagnostics |
|---|---|---|---|---|
| A | notRun | 0/2 → 0/2 | — | INSUFFICIENT_INFORMATION |
| B | UNKNOWN | 2/2 → 0/2 | (—, 6) | WORKLOAD |
| C | UNKNOWN | 2/2 → 0/2 | (—, 6) | WORKLOAD |

- **A assignments (MM-DD)** none.
- **B assignments (MM-DD)** R1→11-21, R2→11-22.
- **C assignments (MM-DD)** R1→11-21, R2→11-22.

Best verified original **none**. Final verified **none**. Provisional **B**. Outcome **INSUFFICIENT_INFORMATION**. Selection reason **provisional_only**.
Physical attempts **2**. Hybrid logical calls **2**. Orchestration 1654.6 ms (B reused if reached). B provider 1385.6 ms, 1101/75 input/output tokens, estimated $0.00021. C provider 1628.5 ms, 1206/48 input/output tokens, estimated $0.00013.

## C30 · Frozen full evaluation case

Expected NOT_EVALUABLE. As of 2026-11-21, deadline 2026-11-28, daily cap 60, availability blocked weekdays none, dates none.
Required items and original missed dates — .

| Candidate | Date verdict | Raw → verified coverage | Quality (remaining min, buffer days) | Diagnostics |
|---|---|---|---|---|
| A | notRun | 0/0 → 0/0 | — | INSUFFICIENT_INFORMATION |
| B | notRun | 0/0 → 0/0 | — | insufficient_information |
| C | notRun | 0/0 → 0/0 | — | no_original_candidate |

- **A assignments (MM-DD)** none.
- **B assignments (MM-DD)** none.
- **C assignments (MM-DD)** none.

Best verified original **none**. Final verified **none**. Provisional **none**. Outcome **INSUFFICIENT_INFORMATION**. Selection reason **no_eligible_candidate**.
Physical attempts **1**. Hybrid logical calls **1**. Orchestration 4.3 ms (B reused if reached). B provider 901.4 ms, 366/14 input/output tokens, estimated $0.00006.

## C31 · Frozen full evaluation case

Expected FEASIBLE. As of 2026-11-21, deadline 2026-11-24, daily cap 30, availability blocked weekdays none, dates none.
Required items and original missed dates — R1 2026-11-20 (30 min), R2 2026-11-20 (30 min), R3 2026-11-20 (30 min), R4 2026-11-20 (30 min).

| Candidate | Date verdict | Raw → verified coverage | Quality (remaining min, buffer days) | Diagnostics |
|---|---|---|---|---|
| A | PASS | 4/4 → 4/4 | (0, 0) | — |
| B | PASS | 4/4 → 4/4 | (0, 0) | — |
| C | PASS | 4/4 → 4/4 | (0, 0) | — |

- **A assignments (MM-DD)** R1→11-21, R2→11-22, R3→11-23, R4→11-24.
- **B assignments (MM-DD)** R1→11-21, R2→11-22, R3→11-23, R4→11-24.
- **C assignments (MM-DD)** R1→11-21, R2→11-22, R3→11-23, R4→11-24.

Best verified original **A**. Final verified **A**. Provisional **none**. Outcome **VERIFIED_FULL_RECOVERY**. Selection reason **verified_original_retained**.
Physical attempts **2**. Hybrid logical calls **2**. Orchestration 2053.1 ms (B reused if reached). B provider 2344.9 ms, 873/129 input/output tokens, estimated $0.00021. C provider 2026.3 ms, 1080/82 input/output tokens, estimated $0.00021.

## C32 · Frozen full evaluation case

Expected FEASIBLE. As of 2026-11-21, deadline 2026-11-26, daily cap 60, availability blocked weekdays none, dates none.
Required items and original missed dates — R1 2026-11-20 (40 min), R2 2026-11-20 (40 min), R3 2026-11-20 (40 min), R4 2026-11-20 (40 min), R5 2026-11-20 (20 min), R6 2026-11-20 (20 min), R7 2026-11-20 (20 min), R8 2026-11-20 (20 min).

| Candidate | Date verdict | Raw → verified coverage | Quality (remaining min, buffer days) | Diagnostics |
|---|---|---|---|---|
| A | PASS | 8/8 → 8/8 | (0, 2) | — |
| B | FAIL | 6/8 → 0/8 | — | REQUIRED_MISSING, REQUIRED_MISSING |
| C | PASS | 8/8 → 8/8 | (0, 0) | — |

- **A assignments (MM-DD)** R1→11-21, R2→11-22, R3→11-23, R4→11-24, R5→11-21, R6→11-22, R7→11-23, R8→11-24.
- **B assignments (MM-DD)** R1→11-21, R2→11-22, R3→11-23, R4→11-24, R5→11-25, R6→11-26.
- **C assignments (MM-DD)** R1→11-21, R2→11-22, R3→11-23, R4→11-24, R5→11-25, R6→11-26, R7→11-21, R8→11-22.

Best verified original **A**. Final verified **A**. Provisional **none**. Outcome **VERIFIED_FULL_RECOVERY**. Selection reason **verified_original_retained**.
Physical attempts **2**. Hybrid logical calls **2**. Orchestration 7221.0 ms (B reused if reached). B provider 3046.3 ms, 1489/116 input/output tokens, estimated $0.00029. C provider 7193.7 ms, 1798/150 input/output tokens, estimated $0.00025.

## C33 · Frozen full evaluation case

Expected INFEASIBLE. As of 2026-11-21, deadline 2026-11-28, daily cap 60, availability blocked weekdays none, dates none.
Required items and original missed dates — R1 2026-11-20 (20 min), R2 2026-11-20 (20 min), R3 2026-11-20 (20 min), R4 2026-11-20 (20 min), R5 2026-11-20 (20 min), R6 2026-11-20 (20 min), R7 2026-11-20 (20 min), R8 2026-11-20 (20 min), R9 2026-11-20 (20 min), R10 2026-11-20 (90 min).

| Candidate | Date verdict | Raw → verified coverage | Quality (remaining min, buffer days) | Diagnostics |
|---|---|---|---|---|
| A | notRun | 0/10 → 0/10 | — | INFEASIBLE |
| B | FAIL | 8/10 → 0/10 | — | REQUIRED_MISSING, REQUIRED_MISSING |
| C | notRun | 0/10 → 0/10 | — | proven_infeasible |

- **A assignments (MM-DD)** none.
- **B assignments (MM-DD)** R1→11-21, R2→11-22, R3→11-23, R4→11-24, R5→11-25, R6→11-26, R7→11-27, R8→11-28.
- **C assignments (MM-DD)** none.

Best verified original **none**. Final verified **none**. Provisional **none**. Outcome **INFEASIBLE**. Selection reason **no_eligible_candidate**.
Physical attempts **1**. Hybrid logical calls **0**. Orchestration 1.0 ms (B reused if reached). B provider 3239.8 ms, 1923/150 input/output tokens, estimated $0.00038.

## C34 · Feasible backtracking with 17 recovery items

Expected FEASIBLE. As of 2026-11-21, deadline 2026-11-29, daily cap 60, availability blocked weekdays none, dates none.
Required items and original missed dates — R1 2026-11-20 (40 min), R2 2026-11-20 (40 min), R3 2026-11-20 (40 min), R4 2026-11-20 (40 min), R5 2026-11-20 (40 min), R6 2026-11-20 (40 min), R7 2026-11-20 (40 min), R8 2026-11-20 (40 min), R9 2026-11-20 (30 min), R10 2026-11-20 (30 min), R11 2026-11-20 (20 min), R12 2026-11-20 (20 min), R13 2026-11-20 (20 min), R14 2026-11-20 (20 min), R15 2026-11-20 (20 min), R16 2026-11-20 (20 min), R17 2026-11-20 (20 min).

| Candidate | Date verdict | Raw → verified coverage | Quality (remaining min, buffer days) | Diagnostics |
|---|---|---|---|---|
| A | PASS | 17/17 → 17/17 | (0, 0) | — |
| B | FAIL | 9/17 → 0/17 | — | REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING |
| C | FAIL | 17/17 → 0/17 | — | WORKLOAD_EXCEEDED |

- **A assignments (MM-DD)** R1→11-21, R2→11-22, R3→11-23, R4→11-24, R5→11-25, R6→11-26, R7→11-27, R8→11-29, R9→11-28, R10→11-28, R11→11-21, R12→11-22, R13→11-23, R14→11-24, R15→11-25, R16→11-26, R17→11-27.
- **B assignments (MM-DD)** R1→11-21, R2→11-22, R3→11-23, R4→11-24, R5→11-25, R6→11-26, R7→11-27, R8→11-28, R9→11-29.
- **C assignments (MM-DD)** R1→11-21, R2→11-22, R3→11-23, R4→11-24, R5→11-25, R6→11-26, R7→11-27, R8→11-28, R9→11-29, R10→11-29, R11→11-21, R12→11-22, R13→11-23, R14→11-24, R15→11-25, R16→11-26, R17→11-27.

Best verified original **A**. Final verified **A**. Provisional **none**. Outcome **VERIFIED_FULL_RECOVERY**. Selection reason **verified_original_retained**.
Physical attempts **2**. Hybrid logical calls **2**. Orchestration 4545.2 ms (B reused if reached). B provider 4469.8 ms, 3147/264 input/output tokens, estimated $0.00063. C provider 4516.1 ms, 3660/303 input/output tokens, estimated $0.00050.

## C35 · Frozen full evaluation case

Expected INFEASIBLE. As of 2026-11-21, deadline 2026-12-01, daily cap 60, availability blocked weekdays none, dates none.
Required items and original missed dates — R1 2026-11-01 (30 min), R2 2026-11-02 (30 min), R3 2026-11-03 (30 min), R4 2026-11-04 (30 min), R5 2026-11-05 (30 min), R6 2026-11-06 (30 min), R7 2026-11-07 (30 min), R8 2026-11-08 (30 min), R9 2026-11-09 (30 min), R10 2026-11-10 (30 min), R11 2026-11-11 (30 min), R12 2026-11-12 (30 min), R13 2026-11-13 (30 min), R14 2026-11-14 (30 min), R15 2026-11-15 (30 min), R16 2026-11-16 (30 min), R17 2026-11-17 (30 min), R18 2026-11-18 (30 min), R19 2026-11-19 (30 min), R20 2026-11-20 (30 min).

| Candidate | Date verdict | Raw → verified coverage | Quality (remaining min, buffer days) | Diagnostics |
|---|---|---|---|---|
| A | notRun | 0/20 → 0/20 | — | INFEASIBLE |
| B | FAIL | 11/20 → 0/20 | — | REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING |
| C | notRun | 0/20 → 0/20 | — | proven_infeasible |

- **A assignments (MM-DD)** none.
- **B assignments (MM-DD)** R1→11-21, R2→11-22, R3→11-23, R4→11-24, R5→11-25, R6→11-26, R7→11-27, R8→11-28, R9→11-29, R10→11-30, R11→12-01.
- **C assignments (MM-DD)** none.

Best verified original **none**. Final verified **none**. Provisional **none**. Outcome **INFEASIBLE**. Selection reason **no_eligible_candidate**.
Physical attempts **1**. Hybrid logical calls **0**. Orchestration 1.1 ms (B reused if reached). B provider 5343.8 ms, 3453/263 input/output tokens, estimated $0.00068.

## C36 · Frozen full evaluation case

Expected FEASIBLE. As of 2026-11-21, deadline 2026-12-03, daily cap 40, availability blocked weekdays none, dates none.
Required items and original missed dates — R1 2026-11-20 (20 min), R2 2026-11-20 (20 min), R3 2026-11-20 (20 min), R4 2026-11-20 (20 min), R5 2026-11-20 (20 min), R6 2026-11-20 (20 min), R7 2026-11-20 (20 min), R8 2026-11-20 (20 min), R9 2026-11-20 (20 min), R10 2026-11-20 (20 min), R11 2026-11-20 (20 min), R12 2026-11-20 (20 min), R13 2026-11-20 (20 min), R14 2026-11-20 (20 min), R15 2026-11-20 (20 min), R16 2026-11-20 (20 min), R17 2026-11-20 (20 min), R18 2026-11-20 (20 min), R19 2026-11-20 (20 min), R20 2026-11-20 (20 min), R21 2026-11-20 (20 min), R22 2026-11-20 (20 min), R23 2026-11-20 (20 min), R24 2026-11-20 (20 min).

| Candidate | Date verdict | Raw → verified coverage | Quality (remaining min, buffer days) | Diagnostics |
|---|---|---|---|---|
| A | PASS | 24/24 → 24/24 | (0, 1) | — |
| B | FAIL | 13/24 → 0/24 | — | REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING |
| C | FAIL | 13/24 → 0/24 | — | REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING |

- **A assignments (MM-DD)** R1→11-21, R2→11-21, R3→11-22, R4→11-22, R5→11-23, R6→11-23, R7→11-24, R8→11-24, R9→11-25, R10→11-25, R11→11-26, R12→11-26, R13→11-27, R14→11-27, R15→11-28, R16→11-28, R17→11-29, R18→11-29, R19→11-30, R20→11-30, R21→12-01, R22→12-01, R23→12-02, R24→12-02.
- **B assignments (MM-DD)** R1→11-21, R2→11-22, R3→11-23, R4→11-24, R5→11-25, R6→11-26, R7→11-27, R8→11-28, R9→11-29, R10→11-30, R11→12-01, R12→12-02, R13→12-03.
- **C assignments (MM-DD)** R1→11-21, R2→11-22, R3→11-23, R4→11-24, R5→11-25, R6→11-26, R7→11-27, R8→11-28, R9→11-29, R10→11-30, R11→12-01, R12→12-02, R13→12-03.

Best verified original **A**. Final verified **A**. Provisional **none**. Outcome **VERIFIED_FULL_RECOVERY**. Selection reason **verified_original_retained**.
Physical attempts **2**. Hybrid logical calls **2**. Orchestration 4714.9 ms (B reused if reached). B provider 18965.4 ms, 4891/307 input/output tokens, estimated $0.00092. C provider 4679.4 ms, 5591/235 input/output tokens, estimated $0.00098.

## C37 · Rule search exhaustion on independently infeasible workload

Expected INFEASIBLE. As of 2026-11-21, deadline 2026-12-05, daily cap 50, availability blocked weekdays none, dates none.
Required items and original missed dates — R1 2026-11-20 (30 min), R2 2026-11-20 (30 min), R3 2026-11-20 (30 min), R4 2026-11-20 (30 min), R5 2026-11-20 (30 min), R6 2026-11-20 (30 min), R7 2026-11-20 (30 min), R8 2026-11-20 (30 min), R9 2026-11-20 (30 min), R10 2026-11-20 (30 min), R11 2026-11-20 (30 min), R12 2026-11-20 (30 min), R13 2026-11-20 (30 min), R14 2026-11-20 (30 min), R15 2026-11-20 (30 min), R16 2026-11-20 (30 min), R17 2026-11-20 (30 min), R18 2026-11-20 (30 min), R19 2026-11-20 (30 min), R20 2026-11-20 (30 min), R21 2026-11-20 (30 min), R22 2026-11-20 (30 min), R23 2026-11-20 (30 min), R24 2026-11-20 (30 min), R25 2026-11-20 (30 min), R26 2026-11-20 (30 min), R27 2026-11-20 (30 min), R28 2026-11-20 (30 min).

| Candidate | Date verdict | Raw → verified coverage | Quality (remaining min, buffer days) | Diagnostics |
|---|---|---|---|---|
| A | notRun | 0/28 → 0/28 | — | SEARCH_FAILED |
| B | FAIL | 15/28 → 0/28 | — | REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING |
| C | FAIL | 15/28 → 0/28 | — | REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING |

- **A assignments (MM-DD)** none.
- **B assignments (MM-DD)** R1→11-21, R2→11-22, R3→11-23, R4→11-24, R5→11-25, R6→11-26, R7→11-27, R8→11-28, R9→11-29, R10→11-30, R11→12-01, R12→12-02, R13→12-03, R14→12-04, R15→12-05.
- **C assignments (MM-DD)** R1→11-21, R2→11-22, R3→11-23, R4→11-24, R5→11-25, R6→11-26, R7→11-27, R8→11-28, R9→11-29, R10→11-30, R11→12-01, R12→12-02, R13→12-03, R14→12-04, R15→12-05.

Best verified original **none**. Final verified **none**. Provisional **none**. Outcome **SEARCH_FAILED**. Selection reason **no_eligible_candidate**.
Physical attempts **2**. Hybrid logical calls **2**. Orchestration 4261.8 ms (B reused if reached). B provider 6019.2 ms, 6039/426 input/output tokens, estimated $0.00116. C provider 4213.0 ms, 6365/269 input/output tokens, estimated $0.00066.

## C38 · Frozen full evaluation case

Expected FEASIBLE. As of 2026-11-21, deadline 2026-12-11, daily cap 60, availability blocked weekdays none, dates 2026-11-22, 2026-11-25, 2026-12-02, 2026-12-09.
Required items and original missed dates — R1 2026-11-20 (40 min), R2 2026-11-20 (40 min), R3 2026-11-20 (40 min), R4 2026-11-20 (40 min), R5 2026-11-20 (40 min), R6 2026-11-20 (40 min), R7 2026-11-20 (40 min), R8 2026-11-20 (40 min), R9 2026-11-20 (40 min), R10 2026-11-20 (40 min), R11 2026-11-20 (40 min), R12 2026-11-20 (40 min), R13 2026-11-20 (40 min), R14 2026-11-20 (40 min), R15 2026-11-20 (40 min), R16 2026-11-20 (40 min), R17 2026-11-20 (20 min), R18 2026-11-20 (20 min), R19 2026-11-20 (20 min), R20 2026-11-20 (20 min), R21 2026-11-20 (20 min), R22 2026-11-20 (20 min), R23 2026-11-20 (20 min), R24 2026-11-20 (20 min), R25 2026-11-20 (20 min), R26 2026-11-20 (20 min), R27 2026-11-20 (20 min), R28 2026-11-20 (20 min), R29 2026-11-20 (20 min), R30 2026-11-20 (20 min), R31 2026-11-20 (20 min), R32 2026-11-20 (20 min).

| Candidate | Date verdict | Raw → verified coverage | Quality (remaining min, buffer days) | Diagnostics |
|---|---|---|---|---|
| A | PASS | 32/32 → 32/32 | (0, 1) | — |
| B | FAIL | 17/32 → 0/32 | — | REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING |
| C | FAIL | 16/32 → 0/32 | — | REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING |

- **A assignments (MM-DD)** R1→11-21, R2→11-23, R3→11-24, R4→11-26, R5→11-27, R6→11-28, R7→11-29, R8→11-30, R9→12-01, R10→12-03, R11→12-04, R12→12-05, R13→12-06, R14→12-07, R15→12-08, R16→12-10, R17→11-21, R18→11-23, R19→11-24, R20→11-26, R21→11-27, R22→11-28, R23→11-29, R24→11-30, R25→12-01, R26→12-03, R27→12-04, R28→12-05, R29→12-06, R30→12-07, R31→12-08, R32→12-10.
- **B assignments (MM-DD)** R1→11-21, R2→11-23, R3→11-24, R4→11-26, R5→11-27, R6→11-28, R7→11-29, R8→11-30, R9→12-01, R10→12-03, R11→12-04, R12→12-05, R13→12-06, R14→12-07, R15→12-08, R16→12-10, R17→12-11.
- **C assignments (MM-DD)** R1→11-21, R2→11-23, R3→11-24, R4→11-26, R5→11-27, R6→11-28, R7→11-29, R8→11-30, R9→12-01, R10→12-03, R11→12-04, R12→12-05, R13→12-06, R14→12-07, R15→12-08, R16→12-10.

Best verified original **A**. Final verified **A**. Provisional **none**. Outcome **VERIFIED_FULL_RECOVERY**. Selection reason **verified_original_retained**.
Physical attempts **2**. Hybrid logical calls **2**. Orchestration 4488.9 ms (B reused if reached). B provider 7335.8 ms, 7327/480 input/output tokens, estimated $0.00139. C provider 4453.7 ms, 8231/286 input/output tokens, estimated $0.00086.

## C39 · Frozen full evaluation case

Expected FEASIBLE. As of 2026-11-21, deadline 2026-12-08, daily cap 40, availability blocked weekdays none, dates none.
Required items and original missed dates — R1 2026-11-20 (20 min), R2 2026-11-20 (20 min), R3 2026-11-20 (20 min), R4 2026-11-20 (20 min), R5 2026-11-20 (20 min), R6 2026-11-20 (20 min), R7 2026-11-20 (20 min), R8 2026-11-20 (20 min), R9 2026-11-20 (20 min), R10 2026-11-20 (20 min), R11 2026-11-20 (20 min), R12 2026-11-20 (20 min), R13 2026-11-20 (20 min), R14 2026-11-20 (20 min), R15 2026-11-20 (20 min), R16 2026-11-20 (20 min), R17 2026-11-20 (20 min), R18 2026-11-20 (20 min), R19 2026-11-20 (20 min), R20 2026-11-20 (20 min), R21 2026-11-20 (20 min), R22 2026-11-20 (20 min), R23 2026-11-20 (20 min), R24 2026-11-20 (20 min), R25 2026-11-20 (20 min), R26 2026-11-20 (20 min), R27 2026-11-20 (20 min), R28 2026-11-20 (20 min), R29 2026-11-20 (20 min), R30 2026-11-20 (20 min), R31 2026-11-20 (20 min), R32 2026-11-20 (20 min), R33 2026-11-20 (20 min), R34 2026-11-20 (20 min), R35 2026-11-20 (20 min), R36 2026-11-20 (20 min).

| Candidate | Date verdict | Raw → verified coverage | Quality (remaining min, buffer days) | Diagnostics |
|---|---|---|---|---|
| A | PASS | 36/36 → 36/36 | (0, 0) | — |
| B | FAIL | 18/36 → 0/36 | — | REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING |
| C | FAIL | 18/36 → 0/36 | — | REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING |

- **A assignments (MM-DD)** R1→11-21, R2→11-21, R3→11-22, R4→11-22, R5→11-23, R6→11-23, R7→11-24, R8→11-24, R9→11-25, R10→11-25, R11→11-26, R12→11-26, R13→11-27, R14→11-27, R15→11-28, R16→11-28, R17→11-29, R18→11-29, R19→11-30, R20→11-30, R21→12-01, R22→12-01, R23→12-02, R24→12-02, R25→12-03, R26→12-03, R27→12-04, R28→12-04, R29→12-05, R30→12-05, R31→12-06, R32→12-06, R33→12-07, R34→12-07, R35→12-08, R36→12-08.
- **B assignments (MM-DD)** R1→11-21, R2→11-22, R3→11-23, R4→11-24, R5→11-25, R6→11-26, R7→11-27, R8→11-28, R9→11-29, R10→11-30, R11→12-01, R12→12-02, R13→12-03, R14→12-04, R15→12-05, R16→12-06, R17→12-07, R18→12-08.
- **C assignments (MM-DD)** R1→11-21, R2→11-22, R3→11-23, R4→11-24, R5→11-25, R6→11-26, R7→11-27, R8→11-28, R9→11-29, R10→11-30, R11→12-01, R12→12-02, R13→12-03, R14→12-04, R15→12-05, R16→12-06, R17→12-07, R18→12-08.

Best verified original **A**. Final verified **A**. Provisional **none**. Outcome **VERIFIED_FULL_RECOVERY**. Selection reason **verified_original_retained**.
Physical attempts **2**. Hybrid logical calls **2**. Orchestration 5208.7 ms (B reused if reached). B provider 7810.4 ms, 8405/507 input/output tokens, estimated $0.00156. C provider 5163.8 ms, 9394/320 input/output tokens, estimated $0.00098.

## C40 · Frozen full evaluation case

Expected FEASIBLE. As of 2026-11-21, deadline 2026-12-18, daily cap 60, availability blocked weekdays 0, 6, dates none.
Required items and original missed dates — R1 2026-11-20 (35 min), R2 2026-11-20 (35 min), R3 2026-11-20 (35 min), R4 2026-11-20 (35 min), R5 2026-11-20 (35 min), R6 2026-11-20 (35 min), R7 2026-11-20 (35 min), R8 2026-11-20 (35 min), R9 2026-11-20 (35 min), R10 2026-11-20 (35 min), R11 2026-11-20 (35 min), R12 2026-11-20 (35 min), R13 2026-11-20 (35 min), R14 2026-11-20 (35 min), R15 2026-11-20 (35 min), R16 2026-11-20 (35 min), R17 2026-11-20 (35 min), R18 2026-11-20 (35 min), R19 2026-11-20 (35 min), R20 2026-11-20 (35 min), R21 2026-11-20 (25 min), R22 2026-11-20 (25 min), R23 2026-11-20 (25 min), R24 2026-11-20 (25 min), R25 2026-11-20 (25 min), R26 2026-11-20 (25 min), R27 2026-11-20 (25 min), R28 2026-11-20 (25 min), R29 2026-11-20 (25 min), R30 2026-11-20 (25 min), R31 2026-11-20 (25 min), R32 2026-11-20 (25 min), R33 2026-11-20 (25 min), R34 2026-11-20 (25 min), R35 2026-11-20 (25 min), R36 2026-11-20 (25 min), R37 2026-11-20 (25 min), R38 2026-11-20 (25 min), R39 2026-11-20 (25 min), R40 2026-11-20 (25 min).

| Candidate | Date verdict | Raw → verified coverage | Quality (remaining min, buffer days) | Diagnostics |
|---|---|---|---|---|
| A | PASS | 40/40 → 40/40 | (0, 0) | — |
| B | FAIL | 20/40 → 0/40 | — | REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING |
| C | FAIL | 20/40 → 0/40 | — | REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING |

- **A assignments (MM-DD)** R1→11-23, R2→11-24, R3→11-25, R4→11-26, R5→11-27, R6→11-30, R7→12-01, R8→12-02, R9→12-03, R10→12-04, R11→12-07, R12→12-08, R13→12-09, R14→12-10, R15→12-11, R16→12-14, R17→12-15, R18→12-16, R19→12-17, R20→12-18, R21→11-23, R22→11-24, R23→11-25, R24→11-26, R25→11-27, R26→11-30, R27→12-01, R28→12-02, R29→12-03, R30→12-04, R31→12-07, R32→12-08, R33→12-09, R34→12-10, R35→12-11, R36→12-14, R37→12-15, R38→12-16, R39→12-17, R40→12-18.
- **B assignments (MM-DD)** R1→11-23, R2→11-24, R3→11-25, R4→11-26, R5→11-27, R6→11-30, R7→12-01, R8→12-02, R9→12-03, R10→12-04, R11→12-07, R12→12-08, R13→12-09, R14→12-10, R15→12-11, R16→12-14, R17→12-15, R18→12-16, R19→12-17, R20→12-18.
- **C assignments (MM-DD)** R1→11-23, R2→11-24, R3→11-25, R4→11-26, R5→11-27, R6→11-30, R7→12-01, R8→12-02, R9→12-03, R10→12-04, R11→12-07, R12→12-08, R13→12-09, R14→12-10, R15→12-11, R16→12-14, R17→12-15, R18→12-16, R19→12-17, R20→12-18.

Best verified original **A**. Final verified **A**. Provisional **none**. Outcome **VERIFIED_FULL_RECOVERY**. Selection reason **verified_original_retained**.
Physical attempts **2**. Hybrid logical calls **2**. Orchestration 6197.7 ms (B reused if reached). B provider 7385.8 ms, 9864/461 input/output tokens, estimated $0.00176. C provider 6148.1 ms, 10955/355 input/output tokens, estimated $0.00113.

## C41 · Large feasible recovery with 41 items

Expected FEASIBLE. As of 2026-11-21, deadline 2026-12-11, daily cap 60, availability blocked weekdays none, dates none.
Required items and original missed dates — R1 2026-11-20 (40 min), R2 2026-11-20 (40 min), R3 2026-11-20 (40 min), R4 2026-11-20 (40 min), R5 2026-11-20 (40 min), R6 2026-11-20 (40 min), R7 2026-11-20 (40 min), R8 2026-11-20 (40 min), R9 2026-11-20 (40 min), R10 2026-11-20 (40 min), R11 2026-11-20 (40 min), R12 2026-11-20 (40 min), R13 2026-11-20 (40 min), R14 2026-11-20 (40 min), R15 2026-11-20 (40 min), R16 2026-11-20 (40 min), R17 2026-11-20 (40 min), R18 2026-11-20 (40 min), R19 2026-11-20 (40 min), R20 2026-11-20 (40 min), R21 2026-11-20 (30 min), R22 2026-11-20 (30 min), R23 2026-11-20 (20 min), R24 2026-11-20 (20 min), R25 2026-11-20 (20 min), R26 2026-11-20 (20 min), R27 2026-11-20 (20 min), R28 2026-11-20 (20 min), R29 2026-11-20 (20 min), R30 2026-11-20 (20 min), R31 2026-11-20 (20 min), R32 2026-11-20 (20 min), R33 2026-11-20 (20 min), R34 2026-11-20 (20 min), R35 2026-11-20 (20 min), R36 2026-11-20 (20 min), R37 2026-11-20 (20 min), R38 2026-11-20 (20 min), R39 2026-11-20 (20 min), R40 2026-11-20 (20 min), R41 2026-11-20 (20 min).

| Candidate | Date verdict | Raw → verified coverage | Quality (remaining min, buffer days) | Diagnostics |
|---|---|---|---|---|
| A | PASS | 41/41 → 41/41 | (0, 0) | — |
| B | FAIL | 21/41 → 0/41 | — | REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING |
| C | FAIL | 21/41 → 0/41 | — | REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING |

- **A assignments (MM-DD)** R1→11-21, R2→11-22, R3→11-23, R4→11-24, R5→11-25, R6→11-26, R7→11-27, R8→11-28, R9→11-29, R10→11-30, R11→12-01, R12→12-02, R13→12-03, R14→12-04, R15→12-05, R16→12-06, R17→12-07, R18→12-08, R19→12-09, R20→12-11, R21→12-10, R22→12-10, R23→11-21, R24→11-22, R25→11-23, R26→11-24, R27→11-25, R28→11-26, R29→11-27, R30→11-28, R31→11-29, R32→11-30, R33→12-01, R34→12-02, R35→12-03, R36→12-04, R37→12-05, R38→12-06, R39→12-07, R40→12-08, R41→12-09.
- **B assignments (MM-DD)** R1→11-21, R2→11-22, R3→11-23, R4→11-24, R5→11-25, R6→11-26, R7→11-27, R8→11-28, R9→11-29, R10→11-30, R11→12-01, R12→12-02, R13→12-03, R14→12-04, R15→12-05, R16→12-06, R17→12-07, R18→12-08, R19→12-09, R20→12-10, R21→12-11.
- **C assignments (MM-DD)** R1→11-21, R2→11-22, R3→11-23, R4→11-24, R5→11-25, R6→11-26, R7→11-27, R8→11-28, R9→11-29, R10→11-30, R11→12-01, R12→12-02, R13→12-03, R14→12-04, R15→12-05, R16→12-06, R17→12-07, R18→12-08, R19→12-09, R20→12-10, R21→12-11.

Best verified original **A**. Final verified **A**. Provisional **none**. Outcome **VERIFIED_FULL_RECOVERY**. Selection reason **verified_original_retained**.
Physical attempts **2**. Hybrid logical calls **2**. Orchestration 4543.2 ms (B reused if reached). B provider 6429.3 ms, 10455/483 input/output tokens, estimated $0.00186. C provider 4516.5 ms, 11580/371 input/output tokens, estimated $0.00118.

## C42 · Frozen full evaluation case

Expected INFEASIBLE. As of 2026-11-21, deadline 2026-12-14, daily cap 60, availability blocked weekdays none, dates none.
Required items and original missed dates — R1 2026-11-20 (45 min), R2 2026-11-20 (45 min), R3 2026-11-20 (45 min), R4 2026-11-20 (45 min), R5 2026-11-20 (45 min), R6 2026-11-20 (45 min), R7 2026-11-20 (45 min), R8 2026-11-20 (45 min), R9 2026-11-20 (45 min), R10 2026-11-20 (45 min), R11 2026-11-20 (45 min), R12 2026-11-20 (45 min), R13 2026-11-20 (45 min), R14 2026-11-20 (45 min), R15 2026-11-20 (45 min), R16 2026-11-20 (45 min), R17 2026-11-20 (45 min), R18 2026-11-20 (45 min), R19 2026-11-20 (45 min), R20 2026-11-20 (45 min), R21 2026-11-20 (45 min), R22 2026-11-20 (45 min), R23 2026-11-20 (45 min), R24 2026-11-20 (45 min), R25 2026-11-20 (45 min), R26 2026-11-20 (45 min), R27 2026-11-20 (45 min), R28 2026-11-20 (45 min), R29 2026-11-20 (45 min), R30 2026-11-20 (45 min), R31 2026-11-20 (45 min), R32 2026-11-20 (45 min), R33 2026-11-20 (45 min), R34 2026-11-20 (45 min), R35 2026-11-20 (45 min), R36 2026-11-20 (45 min), R37 2026-11-20 (45 min), R38 2026-11-20 (45 min), R39 2026-11-20 (45 min), R40 2026-11-20 (45 min), R41 2026-11-20 (45 min), R42 2026-11-20 (45 min), R43 2026-11-20 (45 min), R44 2026-11-20 (45 min), R45 2026-11-20 (45 min), R46 2026-11-20 (45 min), R47 2026-11-20 (45 min), R48 2026-11-20 (45 min).

| Candidate | Date verdict | Raw → verified coverage | Quality (remaining min, buffer days) | Diagnostics |
|---|---|---|---|---|
| A | notRun | 0/48 → 0/48 | — | SEARCH_FAILED |
| B | FAIL | 24/48 → 0/48 | — | REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING |
| C | FAIL | 24/48 → 0/48 | — | REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING, REQUIRED_MISSING |

- **A assignments (MM-DD)** none.
- **B assignments (MM-DD)** R1→11-21, R2→11-22, R3→11-23, R4→11-24, R5→11-25, R6→11-26, R7→11-27, R8→11-28, R9→11-29, R10→11-30, R11→12-01, R12→12-02, R13→12-03, R14→12-04, R15→12-05, R16→12-06, R17→12-07, R18→12-08, R19→12-09, R20→12-10, R21→12-11, R22→12-12, R23→12-13, R24→12-14.
- **C assignments (MM-DD)** R1→11-21, R2→11-22, R3→11-23, R4→11-24, R5→11-25, R6→11-26, R7→11-27, R8→11-28, R9→11-29, R10→11-30, R11→12-01, R12→12-02, R13→12-03, R14→12-04, R15→12-05, R16→12-06, R17→12-07, R18→12-08, R19→12-09, R20→12-10, R21→12-11, R22→12-12, R23→12-13, R24→12-14.

Best verified original **none**. Final verified **none**. Provisional **none**. Outcome **SEARCH_FAILED**. Selection reason **no_eligible_candidate**.
Physical attempts **2**. Hybrid logical calls **2**. Orchestration 22859.7 ms (B reused if reached). B provider 32544.0 ms, 13109/669 input/output tokens, estimated $0.00237. C provider 22816.7 ms, 13588/422 input/output tokens, estimated $0.00131.

