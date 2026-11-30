# TDK research decisions

Labels match `EXPERIMENT_HISTORY.md`. This file does not add measurements.

## Scope

**git** `d805b17` places the recovery pipeline under `backend/src/research` and the frozen Phase 3A–3C outputs under `backend/research-output`. Ranking, proof, and the mobile UI are outside those paths. **reconstruction** Later product commits changed step calendars and durations, so Phase 3D was a new dataset rather than an edit of Phase 3A.

## Snapshot and datasets

**file** Phase 3A tasks are the 13 manual scenarios (`phase3a-manual.tasks.json`). Phase 3B and the Phase 3C mock run use that frozen set (`datasetId` `frozen-phase3a-scenarios` on the 3C summaries).

**file** Phase 3D (`phase3d-scenarios`, 12 scenarios, asOf `2026-11-21`) states that its workload bound is a count over step durations and remaining days, not a planner result. A null duration or null limit is `NOT_EVALUABLE`. Phase 3A–3C files were left in place (`preservedResults` in the 3D document).

**file** Phase 3E copies those 12 and adds 18. Every task has `requiredRecovery` and `expectedFeasibility`. Omitted or null availability is listed in `unverified` and is not recorded as unrestricted. One scenario, `backtrack-mixed-load`, sets `requiresBacktracking` true. The expected label is written on the scenario. It is not a stored planner output.

## Verifier

The research record uses the date-level verdict as its only verdict and date-level verified coverage as its only verified coverage. A missing date constraint stays `UNKNOWN`. Overlap is not a recorded metric. Phase 3E does not supply `availabilityStartMinute`. **file** After standardisation, `phase3e-rule-v3.summary.json` has date PASS 13, FAIL 0, UNKNOWN 0, notRun 17, and verified coverage 22/43. Rows that did not store enough evidence to separate a date verdict are marked `unavailable`; none of the stored rows needed that mark. Combined-era expected comparisons are `unavailable`.

**file** Phase 3B and Phase 3D summaries show date PASS 2, both on empty required sets. Those planner runs were not repeated.

**file** `requiredRecovery.ts` now says the list can be passed as `constraints.requiredRecovery`. The Phase 3B runner (`ruleExperiment.ts`) still copies only `dailyWorkloadLimitMinutes`. **reconstruction** Phase 3E therefore calls the planner and verifier directly so availability and `requiredRecovery` are not dropped. That is why `runPhase3eRule.ts` exists beside `runPhase3dRule.ts`.

## Rule planner

**git** `d805b17` introduces `rulePlanner.ts`.

**file** The Phase 3D rule summary sets `durationReadFromSnapshot` false and names nine scenarios `planner_ignores_taskDurationMinutes`, with reasons `missing_activity_duration` and `missing_availability_start`. Dataset bounds included 3 `INFEASIBLE` and 5 `FEASIBLE`, but the planner outcome counts are INFEASIBLE 0 and INSUFFICIENT_INFORMATION 10.

**reconstruction** The current `rulePlanner.ts` comments describe a later planner: read step `taskDurationMinutes`, do not invent a duration or a start, treat availability blocks as explicit, search earliest date first, backtrack, and prune on remaining minutes. `SEARCH_FAILED` is the node cap. `INFEASIBLE` is only a proven miss or a finished search. Phase 3E is the stored run of that later planner. Phase 3D was not rerun, so the two files are different planner states. No version string for the planner is stored in either summary. This note calls the 3E artifacts rule-v1 only because they were copied to `phase3e-rule-v1.*`.

The Phase 3E rule-v1 summary records five mismatches. The planner was then changed. That summary was not rerun.

- An ambiguous or conflicting step now returns `INSUFFICIENT_INFORMATION` even when `requiredRecovery` is empty.
- `availability: null` returns `unspecified_availability`. An omitted field is still the older call shape and is not read as an empty block list. An object with empty block lists remains explicit unrestricted availability.
- TODO and FUTURE occurrences of steps that are not being recovered count on every candidate date. A date over the cap is `existing_workload` even when no recovery is placed there.
- When the full required set cannot be placed, the outcome is `INFEASIBLE`, `plan` is null, and `placed` and `unplaced` still record the feasible subset. `SEARCH_FAILED` remains the node-cap outcome. Phase 3E rule-v2 was not rerun after this change.

## LLM planner

**file** Phase 3C compares `DIRECT_CONTEXT_LLM` and `DIRECT_CONTEXT_LLM_VERIFIED` at temperature 0. The mock source returns an empty plan. The live source is `gpt-4o-mini` on two scenarios only. The verified loop is what reaches the one stored `VERIFIED_FULL_RECOVERY`. Token accounting says the shared first completion is copied into both methods, so adding the method totals double-counts that call. `modelCalls` is the client completion count.

**file** The live and mock summaries name prompt `tdk-recovery-prompt-v2`. The direct planner sends one request per attempt with the snapshot, `availability`, step `taskDurationMinutes`, workload limit, and `requiredRecovery`. The model returns `feasibility` plus a date-level plan and must not fill a null duration, deadline, weekday, or availability. The shared date-level verifier scores the plan. Phase 3E llm-v1 used `tdk-recovery-prompt-v4` and was not rerun.

- Source prompt `tdk-recovery-prompt-v5`. An omitted `availability` field stays omitted and is not a reason for `NOT_EVALUABLE`. Explicit `null` stays unspecified. This matches the rule planner: only explicit null is `unspecified_availability`.
- A deterministic pre-request `INFEASIBLE` is stored on `feasibility`, including `infeasible_deadline`. That label is part of the 30-scenario comparison. Phase 3E llm-v1 was not recomputed.
- Source prompt `tdk-recovery-prompt-v6`. The model returns `feasibility` and assignments of `stepId`, `missedDate`, and `recoveryDate`. It does not copy completed history. The backend merges DONE dates of assigned steps and occurrences of steps that are neither required nor assigned. Unknown ids, duplicate assignments, and invalid dates reject the response. The verifier is unchanged and invalid assignments are not repaired. Phase 3E llm-v3 is the stored v6 run: `DONE_DROPPED` 0, `REQUIRED_MISSING` 18, verified coverage 10/43, and no rejected response. The v5 omitted-versus-null mapping remains. llm-v1 and llm-v2 were not rerun.
- An `INFEASIBLE` or `NOT_EVALUABLE` reply with no assignments has `plan: null` and is not verified. The model label is kept. A `FEASIBLE` reply with missing assignments, and any labelled reply that still contains assignments, is still verified. Phase 3E llm-v3 was not recomputed.
- Source prompt `tdk-recovery-prompt-v7`. Each required item receives eligible dates after the deadline and availability filters, plus remaining minutes on each candidate date after existing workload. A null date list or null remaining minutes means the deadline, availability, limit, or a duration is unknown and is not invented. The list does not select a recovery date. Phase 3E llm-v4 is the stored v7 run: feasibility matches 22 of 30, date PASS 11, verified coverage 15/43. Nine notRun rows are empty `INFEASIBLE` or `NOT_EVALUABLE` replies under the Task 30 rule, not new plans. llm-v1, llm-v2, and llm-v3 were not rerun.
- A separate Phase 3E run used `gpt-4.1` with prompt v7, temperature 0, and one request. `gpt-5.4` was not used: the existing client sends `max_tokens`, which that model rejects. The production `OPENAI_MODEL` default stays `gpt-4o-mini`. Results are `phase3e-llm-gpt-4.1`. Cost is null. llm-v4 was not rerun.
- The research client sends `max_completion_tokens` and `reasoning_effort` for `gpt-5` and newer and for `o`-series models. The completion budget is at least 16000 tokens. The default effort is `medium` and can be set to `none`, `minimal`, `low`, `high`, or `xhigh`. `gpt-5.4` accepts only the default temperature, so that parameter is omitted for these models. `gpt-4o-mini` and `gpt-4.1` still send temperature 0 and `max_tokens`. Phase 3E `phase3e-llm-gpt-5.4` stores the medium-effort run: 26 of 30 feasibility matches, verified coverage 18/43, reasoning tokens 9062, cost null. Earlier runs were not recomputed.
- Source prompt `tdk-recovery-prompt-v8`. Required items are numbered `R1`, `R2`, and so on. The model returns `itemId` and `recoveryDate` only. The backend maps those ids back to `stepId` and `missedDate`. Full recovery assigns each item once. An ambiguous schedule is `NOT_EVALUABLE`, and the same step cannot occur twice on one date. Unknown ids are rejected and not repaired. Phase 3E v8 runs, one request and no repair, are `phase3e-llm-v8-gpt-4o-mini` (21/30, verified 17/43), `phase3e-llm-v8-gpt-4.1` (24/30, verified 7/43, two rejected dates), and `phase3e-llm-v8-gpt-5.4` (17/30, verified 3/43, reasoning tokens 8099). Cost is null. The v7 runs were not recomputed. The production model stays `gpt-4o-mini`.
- Phase 3F is a separate 12-scenario scalability set, `phase3f-scenarios`, recordedAt `2026-11-28T05:04:07.163Z`, asOf `2026-11-21`. Required counts and open-date counts both increase across the set. Expected feasibility comes from constructed assignments or from a counting proof, not from a planner run. Assignments and impossibility counts are in `phase3f-scenarios.references.json` and are not planner inputs. Phase 3A–3E were not changed. No planner was run.

## Assumptions that the artifacts state

- Civil dates, asOf `2026-11-21` for Phase 3D and 3E. Weekday 0 is Sunday (Phase 3D and 3E file headers).
- DONE in the snapshot is a self-report. The verifier returns `progressMeaning` `self_report_not_verified_achievement`.
- UNKNOWN is never counted as PASS.

## Unavailable

- A written decision record from before `d805b17`.
- Why the live run used two scenarios rather than thirteen, beyond the file containing only those two ids.
- An authoritative planner version id for the code between Phase 3D and Phase 3E.

## Future Hybrid duration estimation

In a separate task, an LLM may propose estimates for activities with unknown duration using activity semantics, complexity and available workload. Users may adjust estimates. Estimated durations must be explicitly distinguished from confirmed durations.

A mathematically valid schedule may still be semantically unrealistic. Implementing a Java application in one minute is an example of an unrealistic full recovery. Reducing the original activity scope cannot count as complete recovery. Task 34.1 leaves semantic estimation for that separate task.
