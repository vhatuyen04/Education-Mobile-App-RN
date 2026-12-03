# TDK experiment history

Labels: **file** = stored artifact, **git** = commit, **reconstruction** = inference from those records, **unavailable** = not recorded. The original artifacts remain separate from the Task 34.2 revalidation. `recordedAt` is the timestamp stored in the artifact. For runs that take `--recorded-at`, that value is not an independent wall-clock log.

## Preserved outputs

| Phase | Files | Status |
|---|---|---|
| 3A | `phase3a/phase3a-manual.*` | **git** `d805b17` (2026-11-22) |
| 3B | `phase3b/phase3b-rule.*` | **git** `d805b17` |
| 3C | `phase3c/phase3c-llm-mock.*`, `phase3c/phase3c-llm-live.*` | **git** `d805b17` |
| 3D | `phase3d/phase3d-scenarios.tasks.json`, `phase3d/phase3d-rule.*` | **git** `6f1791d` |
| 3E | `phase3e/phase3e-scenarios.tasks.json`, `phase3e/phase3e-rule.*` | **git** `6f1791d` |
| 3E rule-v1 | `phase3e/phase3e-rule-v1.summary.json`, `phase3e/phase3e-rule-v1.results.jsonl` | Copy of the first 3E rule run. The unsuffixed `phase3e-rule.*` files match this copy |
| 3E rule-v2 | `phase3e/phase3e-rule-v2.summary.json`, `phase3e/phase3e-rule-v2.results.jsonl` | Second rule run, after the planner fixes. Not copied over v1 |
| 3E rule-v3 | `phase3e/phase3e-rule-v3.summary.json`, `phase3e/phase3e-rule-v3.results.jsonl` | Third rule run. Verdicts below are date-level |
| 3E rule-v3 date coverage | `phase3e/phase3e-rule-v3.date-coverage.json` | Calculated from the v3 jsonl. The planner was not rerun |
| 3E llm-v1 | `phase3e/phase3e-llm-v1.summary.json`, `phase3e/phase3e-llm-v1.results.jsonl`, `phase3e/phase3e-llm-v1.responses.jsonl` | Direct one-shot run. Prompt v4. Does not replace the rule files |
| 3E llm-v2 | `phase3e/phase3e-llm-v2.summary.json`, `phase3e/phase3e-llm-v2.results.jsonl`, `phase3e/phase3e-llm-v2.responses.jsonl` | Direct one-shot run. Prompt v5. Does not replace llm-v1 |
| 3E llm-v3 | `phase3e/phase3e-llm-v3.summary.json`, `phase3e/phase3e-llm-v3.results.jsonl`, `phase3e/phase3e-llm-v3.responses.jsonl` | Direct one-shot run. Prompt v6. Does not replace llm-v1 or llm-v2 |
| 3E llm-v4 | `phase3e/phase3e-llm-v4.summary.json`, `phase3e/phase3e-llm-v4.results.jsonl`, `phase3e/phase3e-llm-v4.responses.jsonl` | Direct one-shot run. Prompt v7. Does not replace llm-v1, llm-v2, or llm-v3 |
| 3E llm gpt-4.1 | `phase3e/phase3e-llm-gpt-4.1.summary.json`, `phase3e/phase3e-llm-gpt-4.1.results.jsonl`, `phase3e/phase3e-llm-gpt-4.1.responses.jsonl` | Same prompt v7 and one-shot policy. Model `gpt-4.1`. Does not replace llm-v4 |
| 3E llm gpt-5.4 | `phase3e/phase3e-llm-gpt-5.4.summary.json`, `phase3e/phase3e-llm-gpt-5.4.results.jsonl`, `phase3e/phase3e-llm-gpt-5.4.responses.jsonl` | Prompt v7, reasoning effort medium. Does not replace gpt-4.1 or llm-v4 |
| 3E llm v8 gpt-4o-mini | `phase3e/phase3e-llm-v8-gpt-4o-mini.summary.json`, `phase3e/phase3e-llm-v8-gpt-4o-mini.results.jsonl`, `phase3e/phase3e-llm-v8-gpt-4o-mini.responses.jsonl` | Prompt v8, temperature 0. Does not replace llm-v4 |
| 3E llm v8 gpt-4.1 | `phase3e/phase3e-llm-v8-gpt-4.1.summary.json`, `phase3e/phase3e-llm-v8-gpt-4.1.results.jsonl`, `phase3e/phase3e-llm-v8-gpt-4.1.responses.jsonl` | Prompt v8, temperature 0. Does not replace the v7 gpt-4.1 run |
| 3E llm v8 gpt-5.4 | `phase3e/phase3e-llm-v8-gpt-5.4.summary.json`, `phase3e/phase3e-llm-v8-gpt-5.4.results.jsonl`, `phase3e/phase3e-llm-v8-gpt-5.4.responses.jsonl` | Prompt v8, reasoning effort medium. Does not replace the v7 gpt-5.4 run |
| 3F rule-v3 | `phase3f/phase3f-rule-v3.summary.json`, `phase3f/phase3f-rule-v3.results.jsonl` | Rule V3 on the frozen 3F tasks. Search limit 256. Does not replace Phase 3E |
| 3F llm v8 gpt-4o-mini | `phase3f/phase3f-llm-v8-gpt-4o-mini.summary.json`, `phase3f/phase3f-llm-v8-gpt-4o-mini.results.jsonl`, `phase3f/phase3f-llm-v8-gpt-4o-mini.responses.jsonl` | Prompt v8, temperature 0. Does not replace the rule run |
| 3F llm v7 gpt-5.4 | `phase3f/phase3f-llm-v7-gpt-5.4.summary.json`, `phase3f/phase3f-llm-v7-gpt-5.4.results.jsonl`, `phase3f/phase3f-llm-v7-gpt-5.4.responses.jsonl` | Prompt v7, reasoning effort medium. Does not replace the mini run |

`runPhase3eRule.ts` still writes the fixed names `phase3e-rule.summary.json` and `phase3e-rule.results.jsonl`. The v2 run was copied to the `rule-v2` names, then those fixed names were restored from the v1 copies.

## Date-level standardisation

The copies made before this edit are in `C:\Thesis_1\tdk-research-backup-2026-11-28`. Stored verdicts are the date-level verdict. Time overlap and the old combined verdict are not metrics. A row's date verdict was taken from its stored `dateVerdict` when present, otherwise from its stored violation and not-evaluated codes. Planner outcomes were left as recorded. Comparisons with combined-era expected labels are `unavailable`. The original date-level standardisation used stored rows.

Phase 3A date verdicts: PASS 4, FAIL 6, UNKNOWN 3. Phase 3E date verdicts: v1 PASS 13, FAIL 3, UNKNOWN 4, notRun 10; v2 PASS 13, FAIL 2, notRun 15; v3 PASS 13, notRun 17. V3 verified coverage is 22/43. V3 recovery class FULL_RECOVERY 13, NOT_GENERATED 17.

**file** `phase3e-llm-v1.summary.json`, `recordedAt` `2026-11-28T03:52:06.263Z`. Prompt `tdk-recovery-prompt-v4`, model `gpt-4o-mini`, temperature 0, JSON object, max 2000 tokens. One request per scenario and no repair. 29 model calls. `deadline-already-past` made no call because the existing direct planner returns before the request. Feasibility matches 15 of 29 labelled rows. 14 labels disagree. Date verdict PASS 0, FAIL 26, UNKNOWN 3, notRun 1. Raw coverage 16/43. Verified coverage 0/43. Planning sum 50112.519 ms, max 6513.862 ms. Input tokens 45084 and output tokens 1885 on the 29 calls. Cost is null. No invalid JSON and no API error. 26 rows have date-level constraint violations.

**file** `phase3e-llm-v2.summary.json`, `recordedAt` `2026-11-28T04:07:09.027Z`. Prompt `tdk-recovery-prompt-v5`, model `gpt-4o-mini`, temperature 0, JSON object, max 2000 tokens. One request per scenario and no repair. 29 model calls. `deadline-already-past` is labelled `INFEASIBLE` without a call. Feasibility matches 23 of 30. Seven labels disagree: `daily-infeasible-workload`, `monthly-infeasible-workload`, and `duration-exceeds-limit` are `NOT_EVALUABLE` instead of `INFEASIBLE`; `daily-deadline-too-tight`, `existing-only-day-exceeds`, and `one-day-two-recoveries` are `FEASIBLE` instead of `INFEASIBLE`; `unavailable-specific-dates` is `INFEASIBLE` instead of `FEASIBLE`. Date verdict PASS 0, FAIL 26, UNKNOWN 3, notRun 1. Raw coverage 27/43. Verified coverage 0/43. Planning sum 52128.399 ms, max 5771.871 ms. Input tokens 45819 and output tokens 2442 on the 29 calls. Cost is null. No invalid JSON and no API error. 26 rows have date-level constraint violations. Scenario counts: `DONE_DROPPED` 18, `REQUIRED_MISSING` 13, `WORKLOAD_EXCEEDED` 7, `DUPLICATE_ACTIVITY` 4, `UNAVAILABLE_DATE` 2.

**reconstruction** Prompt v5, used by llm-v2, leaves omitted availability omitted and stores a pre-request `INFEASIBLE` label. Prompt `tdk-recovery-prompt-v6` then changed the response format: the model returns recovery assignments only, and the backend merges DONE history and unaffected activities. llm-v1 and llm-v2 were not rerun.

**file** `phase3e-llm-v3.summary.json`, `recordedAt` `2026-11-28T04:19:20.317Z`. Prompt `tdk-recovery-prompt-v6`, model `gpt-4o-mini`, temperature 0, JSON object, max 2000 tokens. One request per scenario and no repair. 29 model calls. `deadline-already-past` is labelled `INFEASIBLE` without a call. Feasibility matches 23 of 30. Seven labels disagree. Date verdict PASS 7, FAIL 19, UNKNOWN 3, notRun 1. Raw coverage 19/43. Verified coverage 10/43. Planning sum 38899.314 ms, max 4471.405 ms. Input tokens 31490 and output tokens 1396 on the 29 calls. Cost is null. No rejected response and no API error. Scenario counts: `DONE_DROPPED` 0, `REQUIRED_MISSING` 18, `WORKLOAD_EXCEEDED` 6, `DUPLICATE_OCCURRENCE` 2, `PAST_DATE` 1. V1 counts were `DONE_DROPPED` 13 and `REQUIRED_MISSING` 18. V2 counts were `DONE_DROPPED` 18 and `REQUIRED_MISSING` 13.

**file** `phase3e-llm-v4.summary.json`, `recordedAt` `2026-11-28T04:28:37.277Z`. Prompt `tdk-recovery-prompt-v7`, model `gpt-4o-mini`, temperature 0, JSON object, max 2000 tokens. One request per scenario and no repair. 29 model calls. Feasibility matches 22 of 30. Eight labels disagree. Date verdict PASS 11, FAIL 7, UNKNOWN 2, notRun 10. Raw coverage 35/43. Verified coverage 15/43. Planning sum 45978.066 ms, max 3466.129 ms. Input tokens 36381 and output tokens 1973 on the 29 calls. Cost is null. No rejected response and no API error. Scenario counts: `DONE_DROPPED` 0, `REQUIRED_MISSING` 2, `WORKLOAD_EXCEEDED` 5, `DUPLICATE_OCCURRENCE` 2. Nine of the ten notRun rows are empty `INFEASIBLE` or `NOT_EVALUABLE` replies, which are no longer verified. That is the Task 30 semantics change. The planning change from v3 is PASS 7 to 11 and verified coverage 10/43 to 15/43. Earlier runs were not recomputed.

**file** `phase3e-llm-gpt-4.1.summary.json`, `recordedAt` `2026-11-28T04:39:06.786Z`. Prompt `tdk-recovery-prompt-v7`, model `gpt-4.1`, temperature 0, JSON object, max 2000 tokens. One request per scenario and no repair. 29 model calls. Feasibility matches 25 of 29 labelled rows. `unspecified-availability` was rejected for an invalid `recoveryDate` and has no label. Four other labels disagree. Date verdict PASS 7, FAIL 11, UNKNOWN 1, notRun 11. Raw coverage 19/43. Verified coverage 7/43. Planning sum 23243.94 ms, max 1197.609 ms. Input tokens 36381 and output tokens 965. Cost is null. Violation scenario counts: `REQUIRED_MISSING` 8, `WORKLOAD_EXCEEDED` 5. The production model setting was not changed. llm-v1 through llm-v4 were not rerun.

**file** `phase3e-llm-gpt-5.4.summary.json`, `recordedAt` `2026-11-28T04:44:59.906Z`. Prompt `tdk-recovery-prompt-v7`, model `gpt-5.4`, reasoning effort `medium`. Temperature is omitted because this model accepts only the default. One request per scenario and no repair. 29 model calls. Feasibility matches 26 of 30, with rejected responses counted as unsuccessful. No response was rejected. Four labels disagree: `ambiguous-weekly`, `conflicting-schedule`, and `ambiguous-explicit-empty` are `FEASIBLE` instead of `NOT_EVALUABLE`; `one-day-two-recoveries` is `FEASIBLE` instead of `INFEASIBLE`. Date verdict PASS 11, FAIL 6, UNKNOWN 3, notRun 10. Raw coverage 28/43. Verified coverage 18/43. Planning sum 133545.754 ms, max 12411.42 ms. Input tokens 36352, output tokens 10595, reasoning tokens 9062 on the 29 calls. Cost is null. Violation scenario counts: `REQUIRED_MISSING` 6, `DUPLICATE_OCCURRENCE` 4. Earlier runs were not recomputed.

**file** `phase3e-llm-v8-gpt-4o-mini.summary.json`, `recordedAt` `2026-11-28T04:53:17.339Z`. Prompt `tdk-recovery-prompt-v8`, model `gpt-4o-mini`, temperature 0, JSON object, max 2000 tokens. One request per scenario and no repair. 29 model calls. Feasibility matches 21 of 30. Nine labels disagree. Date verdict PASS 12, FAIL 7, UNKNOWN 3, notRun 8. Raw coverage 37/43. Verified coverage 17/43. Planning sum 32620.211 ms, max 2352.951 ms. Input tokens 35900 and output tokens 1223. Cost is null. No rejected response. Scenario counts: `WORKLOAD_EXCEEDED` 5, `DUPLICATE_OCCURRENCE` 2, `REQUIRED_MISSING` 2. The v7 run is llm-v4: 22 of 30, PASS 11, verified 15/43, planning 45978.066 ms, tokens 36381/1973, and the same three violation counts.

**file** `phase3e-llm-v8-gpt-4.1.summary.json`, `recordedAt` `2026-11-28T04:53:50.023Z`. Prompt `tdk-recovery-prompt-v8`, model `gpt-4.1`, temperature 0, JSON object, max 2000 tokens. One request and no repair. 29 model calls. Feasibility matches 24 of 30. `duration-exceeds-limit` and `missing-workload-limit` were rejected for an invalid `recoveryDate`. Four other labels disagree. Date verdict PASS 7, FAIL 10, UNKNOWN 0, notRun 13. Raw coverage 17/43. Verified coverage 7/43. Planning sum 24605.064 ms, max 1729.512 ms. Input tokens 35900 and output tokens 721. Cost is null. Scenario counts: `REQUIRED_MISSING` 9, `WORKLOAD_EXCEEDED` 3. The v7 gpt-4.1 run was 25 of 30 once its rejected reply is counted, PASS 7, verified 7/43, planning 23243.94 ms, tokens 36381/965, `REQUIRED_MISSING` 8, `WORKLOAD_EXCEEDED` 5.

**file** `phase3e-llm-v8-gpt-5.4.summary.json`, `recordedAt` `2026-11-28T04:54:14.660Z`. Prompt `tdk-recovery-prompt-v8`, model `gpt-5.4`, reasoning effort `medium`. Temperature omitted. One request and no repair. 29 model calls. Feasibility matches 17 of 30. No response was rejected. Thirteen labels disagree: ten `FEASIBLE` cases and `missing-workload-limit` were labelled `INFEASIBLE` with empty assignments; `conflicting-schedule` and `ambiguous-explicit-empty` were labelled `FEASIBLE`. Date verdict PASS 3, FAIL 0, UNKNOWN 2, notRun 25. Raw coverage 3/43. Verified coverage 3/43. Planning sum 111899.939 ms, max 7592.277 ms. Input tokens 35871, output tokens 8902, reasoning tokens 8099 on the 29 calls. Cost is null. No date-level violation. The v7 gpt-5.4 run was 26 of 30, PASS 11, verified 18/43, planning 133545.754 ms, tokens 36352/10595/9062. Earlier runs were not recomputed.

**file** `phase3f-rule-v3.summary.json`, `recordedAt` `2026-11-28T05:07:03.033Z`. Rule V3 on the 12 frozen Phase 3F tasks. Search node limit 256. Reference solutions were not planner inputs. Feasibility matches 10 of 12. Planner PLAN_GENERATED 8, INFEASIBLE 2, SEARCH_FAILED 2, INSUFFICIENT_INFORMATION 0. Proven INFEASIBLE: `oversize-10` (0 nodes) and `pigeon-20` (12 nodes). SEARCH_FAILED, separate from proven INFEASIBLE: `overflow-28` and `halfcap-48`, both at 256 nodes. Date verdict PASS 8, FAIL 0, UNKNOWN 0, notRun 4. Verified coverage 202/308. Planning sum 54.985 ms, max 18.539 ms. Search nodes sum to 738. Solved cases use about one node per required activity and stay under 4 ms after the first call. The dataset and Phase 3E results were not changed.

**file** `phase3f-llm-v8-gpt-4o-mini.summary.json`, `recordedAt` `2026-11-28T05:12:48.489Z`. Prompt `tdk-recovery-prompt-v8`, model `gpt-4o-mini`, temperature 0. One request and no repair. Reference solutions and expected labels were not inputs. 12 model calls. Feasibility matches 7 of 12. Date verdict PASS 1, FAIL 10, UNKNOWN 0, notRun 1. Raw coverage 144/308. Verified coverage 4/308. Planning sum 79469.666 ms, max 18071.597 ms. Input tokens 81187, output tokens 4032. Cost is null. `overflow-28` and `halfcap-48`, the Rule V3 `SEARCH_FAILED` cases, were labelled `FEASIBLE` and failed verification. Those labels are not proofs.

**file** `phase3f-llm-v7-gpt-5.4.summary.json`, `recordedAt` `2026-11-28T05:14:08.060Z`. Prompt `tdk-recovery-prompt-v7`, model `gpt-5.4`, reasoning effort `medium`. Temperature omitted. One request and no repair. 12 model calls. Feasibility matches 11 of 12. `pigeon-20` was labelled `FEASIBLE` and failed verification. Date verdict PASS 8, FAIL 4. Raw coverage 270/308. Verified coverage 202/308, the same verified coverage as Rule V3. Planning sum 139216.532 ms, max 25322.968 ms. Input tokens 84896, output tokens 14478, reasoning tokens 6314. Cost is null. `overflow-28` and `halfcap-48` were labelled `INFEASIBLE`, but both replies still contained assignments and failed `REQUIRED_MISSING`. The label is not a proof. The rule run was not recomputed.

## Chronology

### 2026-11-22 — pipeline and phases 3A–3C

**git** `d805b17` `feat(research): add TDK recovery pipeline and stabilize scheduling` adds the research runner, rule planner, LLM loop, and the 3A–3C files. Product commits after that change the step calendar (`f8fe650`, `43fb5f2`, `ca8afec`, `eb12c00`, `bd803da`, 2026-11-23 through 2026-11-26). **reconstruction** Those product commits are why later datasets were rebuilt. They are not experiment logs.

**file** `phase3a-manual.summary.json`, `recordedAt` `2026-11-22T00:18:00.000Z`. Method `manual`. 13 scenarios. Date verdict PASS 4, FAIL 6, UNKNOWN 3. Expected comparison is `unavailable`. Recovery required 19, covered 9 (COVERED 4, PARTIAL 4, NOT_COVERED 3, NOT_REQUIRED 2). `unknownCountedAsPass` false.

**file** `phase3b-rule.summary.json`, `recordedAt` `2026-11-22T00:35:00.000Z`. Method `RULE_BASED`. Same 13-scenario task file. Planner PLAN_GENERATED 2, INSUFFICIENT_INFORMATION 11, INFEASIBLE 0, SEARCH_FAILED 0. Verifier PASS 2, notRun 11. Raw and verified coverage 0/19. The two generated plans are FULL_RECOVERY with required 0. **reconstruction** The rule planner did not receive step durations or a start time, so required recovery was reported as missing information rather than planned.

**file** `phase3c-llm-mock.summary.json`, `recordedAt` `2026-11-22T00:57:00.000Z`. Dataset `frozen-phase3a-scenarios`. Source `mock_empty_plan`, model `deterministic-empty-plan`, prompt `tdk-recovery-prompt-v2`, temperature 0. 13 scenarios, 23 model calls. Both DIRECT_CONTEXT_LLM and DIRECT_CONTEXT_LLM_VERIFIED: recovery successes 0, raw coverage 0/19, final verifier PASS 12, UNKNOWN 1. Token totals are null. Cost is null.

**file** `phase3c-llm-live.summary.json`, `recordedAt` `2026-11-22T01:25:00.000Z`. Source `live_openai`, model `gpt-4o-mini`, same prompt v2. Scenarios: `goal-d-ambiguous-schedule`, `goal-b-workload`. 4 model calls. DIRECT_CONTEXT_LLM: final UNKNOWN 2, recovery successes 0, raw coverage 1/1, verified coverage 0/1. DIRECT_CONTEXT_LLM_VERIFIED: VERIFIED_FULL_RECOVERY 1, INSUFFICIENT_INFORMATION 1, final PASS 1, UNKNOWN 1, verified coverage 1/1. Average latency 6360.4 ms and 12811.4 ms. Cost is null. The live summary records v2. No v3 run is stored. The source at the Task 34.2 checkpoint uses v8.

### 2026-11-27 — Phase 3D dataset and rule-v0 evaluation

**file** `phase3d-scenarios.tasks.json`, `recordedAt` `2026-11-27T23:52:00.000Z`, experiment `phase3d-scenarios`, asOf `2026-11-21`, 12 scenarios. Bounds stored in the rule summary: FEASIBLE 5, INFEASIBLE 3, NOT_EVALUABLE 4.

**file** `phase3d-rule.summary.json`, `recordedAt` `2026-11-27T23:57:00.000Z`. `durationReadFromSnapshot` false. Planner PLAN_GENERATED 2, INSUFFICIENT_INFORMATION 10, INFEASIBLE 0, SEARCH_FAILED 0. Verifier PASS 2, notRun 10. Raw coverage 0/17. Nine scenarios are listed under `ignoredKnownDurations` with incompatibility `planner_ignores_taskDurationMinutes`. **reconstruction** This file is the rule planner before it read `taskDurationMinutes`. It was not regenerated after that planner change.

### 2026-11-28 — Phase 3E dataset and rule-v1

**file** `phase3e-scenarios.tasks.json`, `recordedAt` `2026-11-28T02:40:00.000Z`, 30 scenarios. The first 12 match Phase 3D and list `unverified: ["availability"]`. Eighteen added cases carry explicit availability, workload limits, mixed durations, one `requiresBacktracking` case, infeasible cases, and missing or ambiguous inputs.

**file** `phase3e-rule.summary.json` and the `rule-v1` copy, `recordedAt` `2026-11-28T02:50:00.000Z`. 30 scenarios. Planner PLAN_GENERATED 20, INSUFFICIENT_INFORMATION 4, INFEASIBLE 6, SEARCH_FAILED 0. Feasibility matches 25. Date verdict PASS 13, FAIL 3, UNKNOWN 4, notRun 10. Max planning time 13.392 ms. Recovery class FULL_RECOVERY 13, NOT_GENERATED 17.

Discrepancies in that summary:

- `ambiguous-weekly`, `conflicting-schedule`, `ambiguous-explicit-empty`: expected NOT_EVALUABLE, predicted FEASIBLE (empty plan).
- `unspecified-availability`: expected NOT_EVALUABLE, predicted FEASIBLE.
- `existing-only-day-exceeds`: expected INFEASIBLE, predicted FEASIBLE, verifier FAIL.

**reconstruction** from `phase3e-rule.results.jsonl` during this note, not a field in the summary: raw covered items sum to 26 of 43 required. Eighteen rows cover every required item they declare, including rows whose required count is 0.

### 2026-11-28 — Phase 3E rule-v2

**file** `phase3e-rule-v2.summary.json`, `recordedAt` `2026-11-28T02:57:42.484Z`. Same 30 frozen scenarios and the same runner metrics as v1. The planner code had changed; the verifier, dataset, and v1 files were not edited. Feasibility matches 30 of 30. Planner PLAN_GENERATED 15, INSUFFICIENT_INFORMATION 8, INFEASIBLE 7, SEARCH_FAILED 0. Date verdict PASS 13, FAIL 2, UNKNOWN 0, notRun 15. Max planning time 13.353 ms. Recovery class FULL_RECOVERY 13, NOT_GENERATED 17.

Compared with v1 on the same metrics: feasibility 25 to 30, planner generated plans 20 to 15, date verifier FAIL 3 to 2, UNKNOWN 4 to 0, notRun 10 to 15. The five v1 feasibility mismatches are absent. Max planning time was 13.392 ms in v1.

**file** sums from `phase3e-rule-v2.results.jsonl`: raw covered 24 of 43 required, date-level verified coverage 22 of 43. Planning times sum to 16.747 ms. Verification times sum to 4.521 ms. v1 raw coverage was 26 of 43. The two remaining date FAILs are `daily-deadline-too-tight` and `one-day-two-recoveries`.

### 2026-11-28 — Phase 3E rule-v3

**file** `phase3e-rule-v3.summary.json`, `recordedAt` `2026-11-28T03:28:43.399Z`. Feasibility matches 30 of 30. Planner PLAN_GENERATED 13, INSUFFICIENT_INFORMATION 8, INFEASIBLE 9, SEARCH_FAILED 0. Date verdict PASS 13, FAIL 0, UNKNOWN 0, notRun 17. Max planning time 12.371 ms. Raw covered 22 of 43. Date-level verified coverage 22 of 43. Recovery class FULL_RECOVERY 13, NOT_GENERATED 17.

Comparable counts: feasibility v1 25, v2 30, v3 30. Generated plans 20, 15, 13. Date FAIL 3, 2, 0. Date UNKNOWN 4, 0, 0. notRun 10, 15, 17. Raw coverage 26, 24, 22 of 43. Max planning ms 13.392, 13.353, 12.371. The two v2 date-level FAILs, `daily-deadline-too-tight` and `one-day-two-recoveries`, are now INFEASIBLE with no plan.

**file** `phase3e-rule-v3.date-coverage.json`, calculated from `phase3e-rule-v3.results.jsonl` without a planner rerun. The denominator is 43, the sum of declared required items, including rows with no plan. Raw and date-level verified coverage are both 22/43: `rawCovered` counts only when `dateVerdict` is PASS. FAIL, UNKNOWN, and a missing verdict contribute 0.

## Tests

No CI log or archived test report is in `research-output`. Test files exist under `backend/test/`, including `phase3dDataset.test.ts`, `phase3eDataset.test.ts`, `rulePlanner.test.ts`, and `verifyRecoveryPlan.test.ts`. **unavailable** Historical pass counts and dates for those files.

## Unavailable

- Any experiment before Phase 3A. None is in `research-output` or in `d805b17`.
- Wall-clock time for CLI `--recorded-at` runs.
- A full 13-scenario live LLM run. Only two scenarios were stored.
- LLM dollar cost. Both 3C summaries set `estimatedCostUsd` null.
- Prompt v1, and any run that used `tdk-recovery-prompt-v3`.
- A Phase 3D LLM run. Phase 3E LLM runs are listed above.
- A second rule run after the planner learned step durations, on the frozen 3D tasks.

## 2026-11-30 — Task 34.2 unknown-workload revalidation

[Versioned summary](task34.2/summary.json) and per-run JSONL files contain the historical and updated scenario rows, workload diagnostics, candidate plans for the new rule runs, and hashes of the frozen inputs and historical artifacts. The offline evaluator was run from `backend` with `node --import tsx src/research/revalidateTask34_2.ts 2026-11-30T20:50:13.169Z --write`. Omit `--write` for a dry run. The writer refuses to replace an existing version directory.

Rule planning reran 42 frozen scenarios with the original 256-node cap. Phase 3F still returned `SEARCH_FAILED` for `overflow-28` and `halfcap-48`. For LLM runs, the evaluator reused v4/v5 full-plan replies and reconstructed v6–v8 recovery assignments with the frozen tasks and the deterministic merge. v8 IDs were resolved in the original required-item order. All 213 reconstructed candidates matched historical raw coverage. This is offline verifier replay with zero model calls. Archived feasibility labels and no-candidate outcomes retain their original meaning.

| Phase | Run | Feasibility matches | Date PASS / FAIL / UNKNOWN | Verified coverage |
| --- | --- | ---: | ---: | ---: |
| 3E | Rule V3 → Task 34.2 | 30/30 | 13 / 0 / 0 | 22/43 |
| 3E | Mini v4 | 15/30 | 0 / 26 / 3 | 0/43 |
| 3E | Mini v5 | 23/30 | 0 / 26 / 3 | 0/43 |
| 3E | Mini v6 | 23/30 | 7 / 19 / 3 | 10/43 |
| 3E | Mini v7 | 22/30 | 11 / 7 / 2 | 15/43 |
| 3E | GPT-4.1 v7 | 25/30 | 7 / 11 / 1 | 7/43 |
| 3E | GPT-5.4 v7 | 26/30 | 11 / 6 / 3 | 18/43 |
| 3E | Mini v8 | 21/30 | 12 / 7 / 3 | 17/43 |
| 3E | GPT-4.1 v8 | 24/30 | 7 / 10 / 0 | 7/43 |
| 3E | GPT-5.4 v8 | 17/30 | 3 / 0 / 2 | 3/43 |
| 3F | Rule V3 → Task 34.2 | 10/12 | 8 / 0 / 0 | 202/308 |
| 3F | Mini v8 | 7/12 | 1 / 10 / 0 | 4/308 |
| 3F | GPT-5.4 v7 | 11/12 | 8 / 4 / 0 | 202/308 |

Each table value is identical before and after. Feasibility uses all scenarios as the denominator, including archived rejections or missing labels. Verified coverage counts items on date-level PASS rows across the full dataset.

- Phase 3E `mixed-schedules-mixed-durations` and `partial-step-duration` changed diagnostics in Mini v7 and Mini v8. `STEP_DURATION` moved out of the not-evaluated checks because the missing minutes are now handled in `WORKLOAD`. Both verdicts remain UNKNOWN and verified coverage remains zero.
- Phase 3E GPT-4.1 v7 `unspecified-availability` and GPT-4.1 v8 `duration-exceeds-limit` and `missing-workload-limit` are unavailable for replay. The archived dates were rejected, leaving no accepted candidate. They still contribute zero verified coverage. The remaining 78 LLM rows with no candidate stay not run, including deadline prechecks and empty non-feasible replies skipped by the original runner.
- No other feasibility, verdict, coverage, or recorded diagnostic changed. Original provider request payloads were unavailable, so replay establishes verifier results for candidates reconstructed from frozen task data and stored replies.

## 2026-11-30 — Task 37.2 — Full controlled evaluation

The [full manifest](task37/full-v1/manifest.json) records the unchanged GPT-4o-mini snapshot, frozen scenarios, planner and prompt code, and pilot archive hashes. All ten pilot cases and 19 responses passed hash-exact direct and MCP replay before live capture. The remaining 32 cases added 49 live attempts, for 68 of the 72 allowed, with no retries. There were 185,152 input tokens and 8,943 output tokens. Estimated cumulative cost was $0.02830, including $0.02030 incremental.

| Method | 3E feasibility matches and verified coverage | 3F feasibility matches and verified coverage | Combined feasibility matches and verified coverage |
| --- | --- | --- | --- |
| Rule A | 30/30 · 22/43 | 10/12 · 202/308 | 40/42 · 224/351 |
| Independent B | 19/30 · 17/43 | 8/12 · 4/308 | 27/42 · 21/351 |
| Best verified A/B | 30/30 · 22/43 | 10/12 · 202/308 | 40/42 · 224/351 |
| Consolidation C | 13/30 · 15/43 | 7/12 · 12/308 | 20/42 · 27/351 |
| Final Hybrid | 30/30 · 22/43 | 10/12 · 202/308 | 40/42 · 224/351 |
| Historical v8 | 21/30 · 17/43 | 7/12 · 4/308 | 28/42 · 21/351 |

Rule and final Hybrid verified 224/224 items among the independently feasible cases. There were zero consolidation rescues or strict improvements, 21/21 verified originals retained, and four provisional UNKNOWN proposals. C37 and C42 remained SEARCH_FAILED, separate from proof. The full scorer retains the original planner's proven infeasibility and insufficient-information status when Best A/B has no verified candidate. The archived pilot had classified those as NO_VERIFIED_PLAN. The pilot feasibility count becomes 9/10 from 7/10 with unchanged coverage. The pilot archive remains intact.

All 42 captured workflows replayed identically with direct and real MCP stdio dispatch. Median cold startup and discovery was 666.93 ms (five samples). Median paired warm overhead was 4.42 ms overall, 4.33 ms on Phase 3E and 4.91 ms on Phase 3F (840 pairs total, excluding inference). The [per-case report](task37/full-v1/report.md), [grouped summary](task37/full-v1/summary.json), and [MCP measurements](task37/full-v1/mcp-parity.json) preserve the results.
