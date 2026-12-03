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

## Task 35 — Read-only MCP research tools

Run `npm run --silent research:mcp` from the backend for a standalone stdio process. The official MCP server and test client are pinned to 2.4.0 with the existing Zod v4 export. The process opens the two frozen task files and maps Phase 3E, then Phase 3F, in frozen order to opaque IDs `C01`–`C42`. Express startup is independent. A local host supplies the case ID. The tool process uses no model credentials or database.

| Tool | Arguments | Result |
| --- | --- | --- |
| `get_recovery_context` | `{caseId}` | As-of date, deadline, projected step schedules and durations, occurrence history, constraints, eligible dates, and remaining capacity. |
| `generate_rule_recovery_plan` | `{caseId}` | Rule outcome, reasons, search counts, and a projected date-level candidate and verification when available. The cap remains 256 nodes. |
| `verify_recovery_plan` | `{caseId, assignments: [{itemId, recoveryDate}]}` | Date verdict, violation and unevaluated check codes, and verified coverage. The service derives durations and preserves completed history using the existing merge. |

MCP returns one JSON text payload per call. Direct dispatch returns the same payload object. Strict shared validation and fixed error messages keep request values and internal details out of failures. Output projections replace step IDs with aliases and omit original scenario identifiers, free text, expected labels, and scoring metadata. Reference files are never opened. Plans are hypothetical and cannot be applied through these tools.

The fixture-only design supports offline parity and transport timing. It does not establish real-user authorization or model effectiveness. Compare identical direct and MCP call traces, separating startup from warm-call latency. A live evaluation must hold model, prompt, context payloads, and call budgets fixed when varying transport. Evaluate changes in context acquisition separately.

## Task 35.1 — Custom-date workload regression

The custom-date fixture has an unchanged daily occurrence with unknown duration on both the selected date and the proposed alternate date. The proposed activity takes 20 minutes and the daily limit is 60. The known load plus the one-minute lower bound does not prove overload, but the unknown daily duration prevents a workload pass under Task 34.1. The schedule check still passes on both dates, while workload is `NOT_EVALUATED` and the overall verdict is `UNKNOWN`.

The regression now checks both outcomes and retains a positive control on each date. Supplying a confirmed 30-minute daily duration in a copy of the fixture gives a 50-minute workload and `PASS`. The verifier required no changes.

## Task 36 — Hybrid recovery and provisional proposals

The Hybrid runner uses A from the existing Rule planner, B from the one-shot LLM runner, and C from one consolidation request. The direct and MCP dispatch paths use the same frozen-case handlers. B and C receive the same projected context, and C also sees the original assignments and date verdicts. The independent v8 baseline retains its prompt and input path. Hybrid outcomes and prompts use a separate version.

Among fully covered date-level PASS plans, maximise the minimum post-recovery capacity across the same open dates from the snapshot date through the deadline. Remaining capacity includes existing workload from the shared scheduling context. Compare this metric only when all days and required durations are known. Compare deadline buffer second, expressed as civil days between the latest assigned recovery and deadline. Omit a metric if it is unavailable for any candidate in the comparison. Ties prefer A, then B, then C. The score measures peak daily load and schedule slack. It does not estimate task difficulty, semantic realism, or actual completion.

A structurally complete UNKNOWN candidate with no confirmed date-level violations can be retained as a provisional proposal only when no verified plan exists and there is no deterministic infeasibility proof. Proposals remain separate from verified selection and record zero verified coverage. Neither verified nor provisional plans are applied by the research runner.

The runner records A/B/C independently, including raw and verified coverage, quality, latency, attempted model calls, available tokens, and skip or failure reasons. It records the best verified original before consolidation and whether consolidation improved quality, rescued verification, or left the original selected. Deterministic proof and verified empty recovery skip inference. Consolidation is skipped when both originals lack a candidate. Unsupported model infeasibility claims remain evidence about the reply only. No live evaluation was performed.

## Task 37 — Ten-case comparative pilot

The [frozen manifest](task37/pilot-v1/manifest.json) records the six original cases and four additions before live capture. The additions were C04 (tight deadline), C06 (multi-weekday recurrence), C16 (restricted availability), and C41 (large recovery). Selection is purposive and uses frozen Phase 3E/3F cases.

From the backend, `node --import tsx src/research/runTask37.ts` supports `freeze`, `offline`, `capture`, `replay`, and `score`. The current pilot is complete. Started-attempt and completed-case artifacts are persisted individually. An interrupted or failed request is never retried. Reuse requires an exact request hash. Independent B uses the projected Hybrid context; the archived v8 results remain descriptive because their context and recorded model designation differ. Replay makes zero provider calls.

All 10 scenarios completed with 19 attempts and estimated cost of $0.00800. Final Hybrid and Rule both verified 66/97 items overall and 66/66 independently feasible items. Consolidation gave zero verified rescues or strict improvements. One UNKNOWN proposal was recorded separately. Identical replies yielded exact direct and MCP parity on all 10 cases. The [per-case report](task37/pilot-v1/report.md), [summary](task37/pilot-v1/summary.json), and [MCP measurements](task37/pilot-v1/mcp-parity.json) retain the results. The pilot estimates neither generalization nor a reasoning benefit from MCP.

## Task 37.2 — Full evaluation scoring and reuse

The full evaluation uses a separate versioned runner and archive so the ten-case pilot and its source hashes remain reproducible. Offlining and replay precede live capture. A pilot case may only reuse a recorded reply with the same request hash. The full archive imports those 19 attempts verbatim, so the 72-attempt ceiling is cumulative. Each start and reply is persisted separately, and completed cases survive interruption. Neither failures nor interrupted requests are retried.

Best verified A/B is a selection arm and may have no date-level verdict. Its feasibility scorer now retains deterministic INFEASIBLE, NOT_EVALUABLE, or SEARCH_FAILED in that situation. C24 and C29 each gain one correct pilot classification under that rule. C37 remains unresolved. The old 7/10 and revised 9/10 are recorded in [the pilot reuse audit](task37/full-v1/pilot-reuse.json). A model's unsupported infeasibility claim does not change the proof status. Coverage, verifier verdicts, and planner decisions are identical to the captured runs.

Full Hybrid and Rule reached the same verified coverage. Consolidation generated no rescue or strict improvement in this evaluation. UNKNOWN proposals are reported separately and add zero verified coverage. The historical v8 comparator differs in context and snapshot provenance. The study uses development fixtures and one reply per request. MCP replay measures the local transport on identical calls and does not establish a model reasoning effect.

## Task 38.1 — Recovery Backend API

The authenticated routes under `/auth/goals/:goalId/recovery` expose `GET /context`, `POST /plans`, and `POST /apply`. Generation accepts `dailyWorkloadLimitMinutes` and optional structured availability. The response declares goal-only workload, a 14-day missed-occurrence window and a 366-day maximum planning horizon. `VERIFIED_WINDOW_RECOVERY` covers eligible misses in that window. Goals with more than 48 eligible misses or a deadline beyond the planning horizon are rejected for generation. A fully occupied daily schedule has no free same-step date. Recovery of a previously rescheduled occurrence is unsupported at Level 1.

Migration `20261130230000_goal_recovery_moves` adds an occurrence move table with a composite step/goal foreign key and unique source and target dates per step. The ledger records the original miss and new effective date. It preserves the step definition, historical completion rows, and expected obligation count. The dashboard and completion endpoint use the effective date. Step history exposes moved misses separately. Applying or completing a recovery occurrence does not award XP or increment the goal streak. Goal completion retains its existing reward and streak logic.

Distinct verified plans use the existing Hybrid score. Provisional proposals receive no apply token. The 15-minute signed token binds the owner, goal, assignments, constraints, and state. Apply rebuilds that state and verifies it under the goal lock before writing the whole batch. Goal and step edits that would orphan already recorded recovery targets are rejected. The request-scoped adapter sends only scheduling fields and opaque identifiers to the recovery model. It uses `RECOVERY_OPENAI_MODEL` independently of production goal generation. The public MCP process remains fixture-only.

Validation used a disposable PostgreSQL 16 loopback cluster and the named `smartgoal_recovery_381_test` database. The test requires the explicit `SMARTGOAL_ISOLATED_RECOVERY_DB` port to match the supplied loopback database URL. With that isolated URL, apply migrations using `prisma migrate deploy`, then run `node --import tsx --test test/recoveryHttp.integration.ts test/completionHttp.integration.ts test/customDatesHttp.integration.ts`. Model responses were mocked. No frontend or live recovery evaluation was included.

## Task 40.2 — External read-only MCP

The product MCP server is separate from the historical fixture server. `src/research/mcp/server.ts` and `src/research/mcp/service.ts` are unchanged, still named `smartgoal-research`, and still match the Task 37 full-v1 manifest hashes. The product server is named `smartgoal`, is mounted at `/mcp`, and authenticates with revocable `sgmcp_` tokens. It exposes four read-only tools and does not issue apply tokens or write recovery moves. Public access stays off unless `MCP_ALLOW_PUBLIC=true` and `MCP_PUBLIC_ORIGIN` is an HTTPS origin. This is not OAuth.

Task 37 manifests store SHA-256 digests of working-tree bytes, not git blob ids. `sourceCommit` is `6f1791d3b17ce17a76a0eca00e4408f67953ea27`. On this checkout the following manifest entries still match the current files: the research MCP server and service, the LLM client, loop, parser, and merger, and both Task 37 runners. Four files differ from the manifest because commit `72520c4` changed them. After converting that commit's LF blobs to CRLF, their digests match the current files. The manifest digests for those files match earlier commits after the same conversion: `recoveryPrompt.ts`, `schedulingContext.ts`, and `verifyRecoveryPlan.ts` match `6f1791d`; `rulePlanner.ts` matches `8e36a0c`. The manifests were not rewritten.

`src/research/hybridRecovery.ts` is the unresolved provenance case. Git stores blob `8708c8fc6ab499443e911bb1886c5fb588bec951` at `72520c4`, and `git hash-object` of the working tree returns that same id, so Git reports no content change. The raw checkout is not that blob and is not a uniform LF-to-CRLF conversion of it: the disk file has 14,402 bytes, one CRLF line ending and 286 bare LF line endings, SHA-256 `c369cb846d9c75548a2220b0e0a3fa1597e537401d305b70645d13fa33da2731`. The manifest digest is `02a600a8858e6fd002879343af6f4acc1971cb9f04e74b885bb84db9254b1953`. Neither the current disk bytes nor that manifest digest equals the uniform CRLF form of the `72520c4` blob or of the earlier `8e36a0c` blob. The original working-tree bytes recorded by the manifest cannot be recovered from Git. Exact historical reproducibility of that file is not claimed. `package-lock.json` also no longer matches its manifest digest because this task added `@modelcontextprotocol/node@2.1.2`. The manifest was left unchanged.
