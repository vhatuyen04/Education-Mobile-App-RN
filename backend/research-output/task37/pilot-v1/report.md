# Task 37 pilot results

Pinned model gpt-4o-mini-2024-07-18 with temperature 0, JSON object output, and a 2,000-token output cap.
Completed **10/10** cases. Physical API attempts **19/19**, with 19 usable replies.
Recorded tokens were 52819 input and 2682 output. Estimated known cost **$0.00800**. 0 attempts lack cost data.

| Method | Feasibility matches | PASS / FAIL / UNKNOWN / notRun | Raw / verified coverage | Feasible-only raw / verified coverage |
|---|---:|---|---|---|
| Rule A | 9/10 | 7 / 0 / 0 / 3 | 66/97 / 66/97 | 66/66 / 66/66 |
| Independent B | 7/10 | 5 / 4 / 1 / 0 | 56/97 / 8/97 | 38/66 / 8/66 |
| Best verified A/B | 7/10 | 7 / 0 / 0 / 3 | 66/97 / 66/97 | 66/66 / 66/66 |
| Consolidation C | 7/10 | 4 / 4 / 1 / 1 | 62/97 / 6/97 | 45/66 / 6/66 |
| Final Hybrid | 9/10 | 7 / 0 / 1 / 2 | 68/97 / 66/97 | 66/66 / 66/66 |
| Historical v8 | 7/10 | 5 / 4 / 1 / 0 | 55/97 / 8/97 | 37/66 / 8/66 |

Consolidation rescued 0/10 cases and strictly improved 0/10. Original retention was 7/7 among cases with a verified original. Provisional proposals 1/10.

Identical direct/MCP replay in 10/10 cases. Cold startup and discovery median 610.00 ms. Paired warm trace overhead median 3.44 ms and p95 5.32 ms, excluding inference.

Feasibility matches use recorded model labels for B/C and preserve unresolved planner outcomes. An LLM infeasibility claim does not prove impossibility. Historical v8 used a different context and an unrecorded snapshot. These purposive frozen cases and single replies do not estimate generalization. Warm replay isolates transport and does not measure changes in reasoning.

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

