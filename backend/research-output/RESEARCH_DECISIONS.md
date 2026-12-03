# Research decisions

This document explains why the important research and engineering decisions were made. The chronological results, dataset inventories, and defence numbers are in [EXPERIMENT_HISTORY.md](EXPERIMENT_HISTORY.md). The byte-level log before that reading copy is [EXPERIMENT_HISTORY_DETAILED.md](EXPERIMENT_HISTORY_DETAILED.md). Paths and line numbers are in [the navigation guide](../../docs/TDK_RESEARCH_NAVIGATION_GUIDE.md).

A decision recorded here is not a new measurement. Counts are the stored counts. Where a later implementation replaced an earlier decision, the original decision remains, and the replacement is a separate decision with its own status.

Where a reason is written in a summary, a runner comment, or this file’s earlier notes, it is a documented fact. Where a reason is inferred from the results after the fact, it is marked as retrospective interpretation. Alternatives that were never written down are not invented.

## Contents

1. [How a decision is recorded](#1-how-a-decision-is-recorded)
2. [Datasets](#2-datasets)
3. [Deterministic verifier](#3-deterministic-verifier)
4. [Rule planner](#4-rule-planner)
5. [LLM planner and prompts](#5-llm-planner-and-prompts)
6. [Hybrid planning](#6-hybrid-planning)
7. [Pilot and full evaluation](#7-pilot-and-full-evaluation)
8. [MCP](#8-mcp)
9. [Product recovery](#9-product-recovery)
10. [Deferred work and provenance](#10-deferred-work-and-provenance)

## 1. How a decision is recorded

Each major decision uses the same questions: what problem existed, what was decided, why, what was observed, and whether the decision is still in force.

| Status | Meaning |
|---|---|
| Active | The current frozen implementation still follows it |
| Historical | It describes a past run or a past contract. It is not the current product rule |
| Superseded | A later decision replaced it. The original text is kept |
| Experimental | It was used for a stored comparison and is not the product default |
| Deferred | It was explicitly left for later work |
| Unresolved | The records disagree, or the bytes cannot be recovered |

The implementation freeze is commit `de511961e91046a1948fc24d95f1199a70535ad6`, tag `tdk-implementation-final-v1`. Task 37 names an earlier `sourceCommit`, `6f1791d3b17ce17a76a0eca00e4408f67953ea27`. Line numbers in the navigation guide belong to the freeze commit, not to that earlier commit.

## 2. Datasets

### Phase 3A — a manual baseline before any planner

**Phase.** 22 November 2026. Commit `d805b17`.

**Problem.** There was no scored record of what a recovery plan is. Ranking, proof review, and the mobile interface were outside the research paths.

**Decision.** Thirteen hand-written scenarios from five fixture goals, method name `manual`. The runner does not call a model or the database. Status: Historical.

**Reason recorded.** The pipeline introduction places the recovery code under `backend/src/research` and the frozen outputs under `backend/research-output`. The manual run is the first scored baseline.

**Observed.** Date PASS 4, FAIL 6, UNKNOWN 3. Required misses 19, covered 9. There is no expected-feasibility field that later summaries treat as comparable.

**Limitation.** The set is small and author-built. It cannot support a generalisation claim.

**Evidence.** [phase3a-manual.summary.json](phase3a/phase3a-manual.summary.json).

### Phases 3B and 3C — reuse the same thirteen scenarios

**Problem.** A new dataset would have mixed a planner change with a task change.

**Decision.** Phase 3B and the Phase 3C mock use the frozen Phase 3A tasks. The live Phase 3C call uses two of those ids, `goal-d-ambiguous-schedule` and `goal-b-workload`. Status: Historical.

**Reason recorded.** The summaries name dataset id `frozen-phase3a-scenarios`. The live runner hardcodes those two ids. Why the live run stopped at two, beyond that file containing only those ids, is not recorded.

**Observed.** Phase 3B verified coverage 0/19. The verified Phase 3C loop stores one `VERIFIED_FULL_RECOVERY`. The mock stores none.

**Evidence.** [phase3b-rule.summary.json](phase3b/phase3b-rule.summary.json), [phase3c-llm-live.summary.json](phase3c/phase3c-llm-live.summary.json).

### Phase 3D — a new labelled set, not an edit of Phase 3A

**Problem.** Later product commits changed step calendars and durations. Editing Phase 3A would have destroyed the baseline. Retrospective interpretation: the early planner also needed tasks whose durations and limits were known, because Phase 3B had not been given them.

**Decision.** Twelve new scenarios, as of 21 November 2026. Phase 3A–3C files stay in place (`preservedResults` in the Phase 3D document). Status: Historical.

**How the label is made.** `workloadBoundFor` in [phase3dScenarios.ts](../src/research/fixtures/phase3dScenarios.ts) returns `NOT_EVALUABLE` when the required set is empty, the limit is null, or a duration is null. It returns `INFEASIBLE` when one activity is longer than the limit or the total minutes cannot fit the remaining days. Otherwise it returns `FEASIBLE`. The file comment says this bound is not a planner result.

**Why a workload bound is not a feasibility proof.** An aggregate minute count can be small enough for the remaining days and still have no legal assignment. Two occurrences of one step cannot share a date. A date can be unavailable. An existing activity can already occupy the only day that had spare minutes. Satisfying the minute total does not, by itself, prove that a complete assignment exists. The author label `FEASIBLE` on Phase 3D and Phase 3E is the author’s class. It is not a stored enumeration.

**Evidence.** [phase3d-rule.summary.json](phase3d/phase3d-rule.summary.json).

### Phase 3E — twelve reused scenarios plus eighteen new ones

**Problem.** The Phase 3D planner run ignored durations. New constraints, including availability, backtracking, and ambiguous schedules, were not in those twelve tasks.

**Decision.** Copy the twelve Phase 3D scenarios and add eighteen. Every task has `requiredRecovery` and `expectedFeasibility`. Omitted or null availability is listed in `unverified` and is not recorded as unrestricted. `backtrack-mixed-load` sets `requiresBacktracking` true. The expected label is written on the scenario. It is not a planner output. `validatePhase3eDataset` checks that a not-evaluable case names a gap. Status: Historical, and it is the development set.

**Why it became the tuning set.** Documented fact: every later prompt revision and rule revision V1–V3 was stored on these same thirty scenarios. Retrospective interpretation: that makes Phase 3E a development set. It is not an independent holdout, and it cannot establish generalisation to goals that were not used to edit the planner or the prompts.

**Evidence.** [phase3eScenarios.ts](../src/research/fixtures/phase3eScenarios.ts).

### Phase 3F — twelve larger constructed scenarios

**Problem.** Phase 3E has 43 required misses. It does not show what the same rule does when the required count and the open-date count both grow.

**Decision.** A separate twelve-scenario set, recorded at `2026-11-28T05:04:07.163Z`, as of 21 November 2026. Required misses 308. Phase 3A–3E were not edited. Status: Historical.

**Labels.** Eight scenarios are `FEASIBLE` because the author stored a concrete assignment. Four are `INFEASIBLE` because of a counting argument: one item longer than the daily cap (`oversize-10`), more misses of one step than open dates (`pigeon-20`), or more mutually exclusive long items than open dates (`overflow-28`, `halfcap-48`). Those references are in [phase3f-scenarios.references.json](phase3f/phase3f-scenarios.references.json). The freeze sets `excludedFromPlannerInputs: true`. The planner does not receive the answer.

**What this does not show.** The same authors built the references and the planner. The set is not external user data. A result on these twelve scenarios is not a general scalability law. Phase 3G, which has not been started, needs scenarios that were not used to tune the planner or the prompts.

### Phase 3G

**Status.** Deferred. No dataset, protocol, or result exists. The reason it must be new is the limitation above, not a claim that a protocol has been written.

## 3. Deterministic verifier

**Decision.** A candidate is accepted only when fixed checks return `PASS`. A model’s own word `FEASIBLE` is not the verdict. Status: Active for the frozen verifier. The research metric is the date-level verdict.

### Progress-aware verification

The checks read the progress snapshot: which occurrences are DONE, MISSED, TODO, or FUTURE, plus durations, the deadline, availability, and the limit. DONE is a self-report. The verifier returns `progressMeaning` `self_report_not_verified_achievement`. The planner is not given a title and asked to invent a timetable.

### Date level, not clock time

Overlap of clock times is not a recorded research metric. `dateLevelRecord` in [experimentRunner.ts](../src/research/experiment/experimentRunner.ts) drops `TIME_CONFLICT` before the research rollup. A missing start time does not, by itself, make the date verdict `UNKNOWN`. Phase 3E does not supply `availabilityStartMinute`.

### Completed occurrences, deadline, availability, and uniqueness

Completed dates of a step that the plan edits must remain. A recovery date must be on or after as-of and, when a deadline exists, on or before it. An explicitly unavailable date is closed. One step has at most one occurrence on one date, so a recovery cannot land on a date that step already occupies.

### Required coverage, and why FAIL precedes UNKNOWN

Under the historical full-recovery contract, every declared required item must be assigned once. A missing item is `REQUIRED_MISSING`, which is `FAIL`. The rollup is fail if any relevant check fails, otherwise `UNKNOWN` if any relevant check is `NOT_EVALUATED`, otherwise `PASS`. An unevaluated workload check does not rescue a missing required item. `UNKNOWN` is excluded from verified coverage. Verified coverage counts placements only when the date verdict is `PASS`.

Candidate validity is not global optimality. A `PASS` says this candidate satisfied the checks that were evaluated. It does not say no other date would also pass, and it does not say the search found the best subset.

### Workload, unknown duration, and unrestricted workload

If a numeric daily limit is set, known minutes on the checked dates must not exceed it. A null duration is not invented. Under that numeric limit the workload check stays `NOT_EVALUATED`, so the verdict is `UNKNOWN`, unless the one-minute lower bound already exceeds the limit. That bound can prove overload. It cannot prove that the true duration fits.

Explicit unrestricted workload is a different input. If availability says workload status `UNRESTRICTED` and no numeric limit is set, the minute inequality is not applied. Null durations do not by themselves leave that check unevaluated. Omitting the limit is not the unrestricted setting. An omitted limit leaves workload `NOT_EVALUATED`.

An omitted availability field is not the same as explicit null. Explicit null is unspecified. An object with empty block lists is explicit unrestricted availability. This distinction is shared with the later rule planner.

### Ambiguous steps and the goal-wide schedule check

A step with no definite schedule is not given a weekday. When a required-recovery list is present, `SCHEDULE_KNOWN` examines every step, not only the steps named in the plan. One unscheduled or ambiguous step makes the check `NOT_EVALUATED`. That is why a blank step can block an otherwise definite goal. It does not mean the scheduled steps lost their recurrence.

### Historical workload scope

The historical research check applies the limit on its workload scope. The current product default is `recovery_dates`: the limit is required on dates that receive an assignment. Do not score one contract with the other’s denominator.

### Task 34.1 and Task 34.2

**Task 34.1.** A missing limit or a missing duration is not a pass. A mathematically valid schedule may still be semantically absurd. Estimating durations with a model was left for a separate task. That estimation was not built. Status: Active as a verifier rule. The estimation task is Deferred.

**Task 35.1**, which is the regression of the unknown-duration case, is not a model evaluation. A custom-date fixture has an existing daily occurrence of unknown duration. The proposal is 20 minutes and the limit is 60. The schedule check passes. Workload stays `NOT_EVALUATED`. The verdict is `UNKNOWN`. A copy with a 30-minute existing duration yields 50 minutes and `PASS`. The verifier was not changed for that regression.

**Task 34.2.** Stored candidates were replayed after the workload rule. The rule planner was run again on the 42 frozen scenarios, cap 256. Model replies were reconstructed from stored text. Original provider request bodies were not available. Model calls: 0. All 213 reconstructed candidates matched their historical raw coverage. Headline feasibility, PASS / FAIL / UNKNOWN, and verified coverage were unchanged, including rule V3 at 22/43 and 202/308.

**What the unchanged headlines do not prove.** Replay checks reconstructed candidates. It does not show that the original HTTP request was byte-identical. Status: Historical evidence about the verifier, not a new model sample.

**Illustrative examples.** The PASS, FAIL, and UNKNOWN rows in section 8 of [EXPERIMENT_HISTORY.md](EXPERIMENT_HISTORY.md) state the required set and the contract. They are not frozen rows.

**Evidence.** [task34.2/summary.json](task34.2/summary.json).

## 4. Rule planner

The names V0, V1, V2, and V3 are archive names. No summary stores a planner version string. Git does not contain a commit per version. `taskDurationMinutes` first appears in `rulePlanner.ts` at `6f1791d`, which is after the 28 November runs were frozen as files. Behaviour of V1–V3 is the summaries plus the change list below. It is not a diff of four source files. Pseudocode in the history is labelled reconstruction.

The current file [rulePlanner.ts](../src/research/rulePlanner.ts) is one later revision. Its header states: do not invent a duration, a limit, a start time, or a weekday; search the earliest date and backtrack; prune a branch that cannot fit the remaining minutes; `SEARCH_FAILED` is the node cap of 256; `INFEASIBLE` is only a finished bound or a finished search; missing inputs stay `INSUFFICIENT_INFORMATION`. Do not attribute those features to Phase 3B or Phase 3D.

The roles, for the current file and for the revisions that record them:

| Mechanism | Role |
|---|---|
| Candidate dates | Dates on or after as-of, on or before the deadline, not blocked, and not already occupied by the same step |
| Greedy ordering | Fewest feasible dates, then longer duration, then missed date, then step id. Recorded for the current file, not for Phase 3B |
| Earliest-date selection | Try the earliest open date first |
| Backtracking | If that choice blocks a later item, try the next date |
| Pruning | Abandon a branch whose remaining minutes cannot hold the rest |
| Existing workload | TODO and FUTURE of steps that are not being recovered still occupy minutes |
| Full required set | Historical success is every required item placed. A subset is not a successful plan |
| Missing information | `INSUFFICIENT_INFORMATION`. The value is not invented |
| 256-node limit | `SEARCH_FAILED`, plan null. Not a proof |
| Deterministic infeasibility | A finished bound or a finished search with no complete placement. `INFEASIBLE`, plan null |

### Phase 3B initial planner

**Problem.** There was no automatic placer.

**What the evidence establishes.** Inputs copied by the runner are the Phase 3A tasks and `dailyWorkloadLimitMinutes` only. Outputs are PLAN_GENERATED 2, both on empty required sets, INSUFFICIENT_INFORMATION 11, INFEASIBLE 0, coverage 0/19. Durations and availability are not passed. Backtracking, the 256-node cap, and pruning are not evidenced for this binary. `SEARCH_FAILED` is 0 because the run stopped in `INSUFFICIENT_INFORMATION`, not because a cap was proved absent.

**Status.** Historical. These thirteen rows were not rerun.

**Evidence.** [phase3b-rule.summary.json](phase3b/phase3b-rule.summary.json). The Phase 3B runner still copies only the limit. Phase 3E calls the planner directly so availability and `requiredRecovery` are not dropped. That is why [runPhase3eRule.ts](../src/research/runPhase3eRule.ts) exists beside [runPhase3dRule.ts](../src/research/runPhase3dRule.ts).

### Phase 3D rule-v0

**Problem.** The new scenarios contained durations. The stored planner did not read them.

**Evidence.** The summary sets `durationReadFromSnapshot` false and names nine scenarios `planner_ignores_taskDurationMinutes`, reasons `missing_activity_duration` and `missing_availability_start`. Dataset bounds included 3 `INFEASIBLE` and 5 `FEASIBLE`. Planner outcomes were INFEASIBLE 0 and INSUFFICIENT_INFORMATION 10.

**Change.** Not applied to these rows. The later planner reads `taskDurationMinutes` and does not invent one. Phase 3D was not rerun, so these twelve rows remain the record of the old behaviour.

**Status.** Historical.

### Phase 3E rule-v1

**Problem.** Phase 3D had not exercised duration-aware search, availability, or ambiguous schedules.

**Evidence.** Label match 25/30. PLAN_GENERATED 20, INSUFFICIENT_INFORMATION 4, INFEASIBLE 6, SEARCH_FAILED 0. Date PASS 13, FAIL 3, UNKNOWN 4, not run 10. Raw coverage reconstructed from the JSONL is 26/43. A separate verified-coverage total in the later sense is not stored. Five mismatches are recorded, including ambiguous or conflicting schedules predicted feasible and `existing-only-day-exceeds` predicted feasible while the verifier failed.

**Status.** Historical. That summary was not rerun.

**Evidence.** [phase3e-rule-v1.summary.json](phase3e/phase3e-rule-v1.summary.json).

### Phase 3E rule-v2

**Problem.** V1 treated some ambiguous schedules as planned, and it treated explicit null availability differently from an omitted field.

**Recorded changes.**

- An ambiguous or conflicting step returns `INSUFFICIENT_INFORMATION` even when `requiredRecovery` is empty.
- `availability: null` returns `unspecified_availability`. An omitted field is a different call shape. An object with empty block lists remains explicit unrestricted availability.
- TODO and FUTURE occurrences of steps that are not being recovered count on every candidate date. A date over the cap is `existing_workload` even when no recovery is placed there.

**Observed.** Label match 30/30. PLAN_GENERATED 15, INSUFFICIENT_INFORMATION 8, INFEASIBLE 7, SEARCH_FAILED 0. Date PASS 13, FAIL 2, UNKNOWN 0, not run 15. Raw 24/43. Verified 22/43. The five V1 mismatches are gone. Two date failures remain: `daily-deadline-too-tight` and `one-day-two-recoveries`. A label match of 30/30 is not a statement that every generated plan passed.

**Status.** Historical. V2 was not rerun after the next change.

**Evidence.** [phase3e-rule-v2.summary.json](phase3e/phase3e-rule-v2.summary.json).

### Phase 3E rule-v3

**Problem.** V2 still emitted two full-recovery candidates that the verifier rejected.

**Decision.** If the full required set cannot be placed, the outcome is `INFEASIBLE`, `plan` is null, and `placed` / `unplaced` still record the subset found. `SEARCH_FAILED` remains the node cap.

**Observed.** Label match 30/30. PLAN_GENERATED 13, INSUFFICIENT_INFORMATION 8, INFEASIBLE 9, SEARCH_FAILED 0. Date PASS 13, FAIL 0, UNKNOWN 0, not run 17. Raw 22/43. Verified 22/43. The two V2 failures are now infeasible with no plan.

**Why fewer plans are an improvement.** V1 generated 20 plans and verified fewer of them. V3 generates 13, and every plan that still exists passes. Verified coverage did not rise, because the removed plans had not been verified successes. The improvement is that the planner stopped emitting invalid or incomplete full-recovery candidates. It is not a bookkeeping change that recounts the same rejected plans as verified. The later file [phase3e-rule-v3.date-coverage.json](phase3e/phase3e-rule-v3.date-coverage.json) counts raw only on `PASS`. That convention describes the file. It is not the planner change.

**Status.** Historical for the Phase 3E artefact. The current source still refuses to return a partial set as a successful full plan. Product partial recovery is a later, separate contract.

**Evidence.** [phase3e-rule-v3.summary.json](phase3e/phase3e-rule-v3.summary.json).

### Phase 3F search failures

On `overflow-28` and `halfcap-48` the reference argument says full recovery is impossible, because mutually exclusive long items need more days than exist. The rule planner does not receive that argument. It searches, reaches 256 nodes, and returns `SEARCH_FAILED`. Those two rows are why the label match is 10/12 rather than 12/12. `SEARCH_FAILED` does not prove that a plan exists, and it is not the counting proof that none exists. The counting proof is the reference file. On the eight author-feasible scenarios the same run verified 202 of 202 required misses. The stored planning sum is 55.0 ms. That is an observation about these twelve scenarios, not a general scalability result.

`oversize-10` returns `INFEASIBLE` at 0 nodes, and `pigeon-20` at 12 nodes. Those two are finished bounds.

## 5. LLM planner and prompts

The model proposes. The same date-level verifier scores the proposal. One-shot planning sends one request and does not repair the reply. Verification-feedback planning is the Phase 3C loop `DIRECT_CONTEXT_LLM_VERIFIED`, which may send a revision after a verdict. Phase 3E one-shot runs do not use that loop.

Empty `INFEASIBLE` or `NOT_EVALUABLE` replies, after Task 30, have `plan: null` and are not verified. The model’s label is kept. A `FEASIBLE` reply that is missing assignments, and any labelled reply that still contains assignments, is still verified. Invalid ids, duplicate assignments, and invalid dates reject the response. They are not repaired.

A deterministic pre-request `INFEASIBLE` is stored for `infeasible_deadline`, which is why `deadline-already-past` can be labelled without a call.

### What text can be quoted

| Version | Text | Status of the wording |
|---|---|---|
| v1 | Not in Git and not in a summary | Unresolved. No stored run |
| v2 | Complete system-prompt constant in commit `d805b17`, quoted in the history | Historical. Used by Phase 3C |
| v3 | Identifier only. The 28 November backup says the source then exported `tdk-recovery-prompt-v3`. The body is not in that backup or in Git | Unresolved. No stored run |
| v4–v7 | Documented behaviour only. Not recovered prompt text | Experimental records of Phase 3E |
| v8 | Complete `RECOVERY_SYSTEM_PROMPT` in [recoveryPrompt.ts](../src/research/llm/recoveryPrompt.ts), quoted in full in the history. The same identifier is at `6f1791d` | Active source prompt. Experimental on Phase 3E and Phase 3F |

The notes below for v4–v7 are documented behaviour from this file and the archive. They are not the model’s instructions.

### v2 — full-plan generation

**Problem.** Phase 3C needed a first live comparison of an unverified call and a verified loop.

**Decision.** The model returns one JSON object with `goalId` and `activities`. It must copy ids, must not invent a limit, a deadline, a weekday, or a preference, and must not treat a plan that only repeats DONE dates as recovery. Temperature 0. The mock returns an empty plan and does not call a provider.

**Observed.** The verified loop is what reaches the one stored `VERIFIED_FULL_RECOVERY`. Token totals for the mock are null. Cost is null for both. Adding the two method totals double-counts the shared first completion. `modelCalls` is the client completion count.

**Status.** Historical.

### v4 and v5 — zero verified coverage

**v4 (`tdk-recovery-prompt-v4`, archive llm-v1).** The recorded violation profile is dominated by dropped DONE dates and missing required items: `DONE_DROPPED` 13, `REQUIRED_MISSING` 18. Verified coverage 0/43. No response was invalid JSON. The model can emit JSON and still fail every date check.

**v5.** Documented change: an omitted `availability` field stays omitted and is not itself a reason for `NOT_EVALUABLE`. Explicit null stays unspecified. Raw coverage rises to 27/43. Verified coverage stays 0. `DONE_DROPPED` rises to 18. llm-v1 was not recomputed.

**Status.** Experimental. Negative results. They are kept.

### v6 — assignment-only generation and deterministic merge

**Problem.** Full-plan replies were dropping DONE history.

**Decision.** The model returns `feasibility` and assignments of `stepId`, `missedDate`, and `recoveryDate`. It does not copy completed history. The backend merges DONE dates of assigned steps and occurrences of steps that are neither required nor assigned. The verifier is unchanged.

**Observed.** Phase 3E llm-v3: `DONE_DROPPED` 0, `REQUIRED_MISSING` 18, verified coverage 10/43, no rejected response. This is the first one-shot run with any verified coverage. Earlier prompt runs were not rerun.

**Status.** Experimental. The merge remains in [mergeRecoveryAssignments.ts](../src/research/llm/mergeRecoveryAssignments.ts).

### v7 — eligible dates and remaining minutes

**Problem.** The model was not shown which dates survived the deadline and availability filters, or how many minutes were already taken.

**Decision.** Each required item is shown eligible dates and remaining minutes after existing work. A null list means a deadline, a limit, or a duration is unknown. The list does not choose the date. The current projection is [buildSchedulingContext](../src/research/llm/schedulingContext.ts).

**Observed.** `gpt-4o-mini` verified coverage rises from 10/43 to 15/43. Raw coverage rises to 35/43, so many proposals still fail. Nine of the ten not-run rows in llm-v4 are empty infeasible or not-evaluable replies under Task 30. `gpt-4.1` verifies 7/43. `gpt-5.4` with medium reasoning effort verifies 18/43, the highest stored one-shot figure on this set, and still labels three not-evaluable schedules and `one-day-two-recoveries` as feasible.

**Status.** Experimental. v7 text is not recovered.

### Provider settings, which changed

The early client sent `max_tokens`. `gpt-5.4` was not used in the first `gpt-4.1` comparison because that client parameter was rejected. That limitation belongs to the client of that run. It is not a current universal provider rule.

The later research client sends `max_completion_tokens` and `reasoning_effort` for `gpt-5` and newer and for `o`-series models. The completion budget is at least 16000 tokens. The default effort is `medium`. `gpt-5.4` accepts only the default temperature, so temperature is omitted for those models. `gpt-4o-mini` and `gpt-4.1` still send temperature 0 and `max_tokens` in the runs that record those settings. Cost on the November one-shot runs is null.

The production goal-suggestion default stays `gpt-4o-mini`. Task 37 later pinned `gpt-4o-mini-2024-07-18`. Do not treat the undated Phase 3E name as that snapshot.

### v8 — required-item identifiers

**Decision.** Required items are numbered `R1`, `R2`, and so on. The model returns `itemId` and `recoveryDate` only. The backend maps those ids back to `stepId` and `missedDate` in required-item order. Unknown ids are rejected. The complete system string is quoted in the history. It tells the model to assign each required item once, not to invent a null duration or an explicit null availability, not to treat an omitted availability field as unspecified, and not to schedule the same step twice on one date.

**Observed, one request and no repair.**

| Configuration | Verified on Phase 3E | Reading |
|---|---:|---|
| `gpt-4o-mini` v7 to v8 | 15/43 to 17/43 | Coverage rose on this set for this configuration |
| `gpt-4.1` v7 to v8 | 7/43 to 7/43 | No coverage change. Two further dates were rejected |
| `gpt-5.4` v7 to v8 | 18/43 to 3/43 | Coverage fell on this set for this configuration |

The `gpt-5.4` drop is a negative prompt result for that one recorded configuration. Thirteen labels disagree. It does not establish that one model is stronger or weaker than another. The prompts were edited on the same development set, each configuration once. No causal mechanism beyond the stored replies is claimed.

On the twelve Phase 3F scenarios, `gpt-4o-mini` v8 verified 4/308 and `gpt-5.4` v7 verified 202/308. Those are observations about that set.

**Status.** v8 is the active source prompt. The Phase 3E and Phase 3F rows are Experimental.

## 6. Hybrid planning

**Problem.** A one-shot model and the rule planner can both return a plan. The research question was whether a third consolidation request, or a choice between the two originals, would verify more misses or a looser schedule.

**Decision.** Status: Experimental for Task 37. The product later reused the score for distinct verified plans. The hybrid prompt id is `tdk-hybrid-v1`.

The operational path is not the same thing as “ask a model”.

- **A** is the rule planner.
- **B** is one independent one-shot call on the projected context.
- **C** is one consolidation request that also sees the original assignments and the date verdicts.
- Each candidate is verified with the same date-level verifier.
- Among verified originals, the selector keeps the best score. Ties prefer A, then B, then C.
- If the rule outcome is `INFEASIBLE`, or a verified empty recovery needs no model, the operational path sets B and C to that skip reason and does not call the model for them. [hybridRecovery.ts](../src/research/hybridRecovery.ts) records this as `proven_infeasible` or `verified_empty_recovery`.
- Consolidation is also skipped when both originals lack a candidate.
- A model’s unsupported infeasibility claim remains evidence about the reply only.
- A structurally complete `UNKNOWN` candidate with no confirmed date violation can be kept as a provisional proposal only when no verified plan exists and there is no deterministic infeasibility proof. It records zero verified coverage. The research runner does not apply it.

**Score.** Maximise the minimum remaining minutes on the open dates, but only when every compared candidate has the metric. Then maximise deadline buffer, in civil days from the latest assigned recovery to the deadline. Omit a metric that any candidate in the comparison lacks. The score is peak daily load and schedule slack. It does not estimate difficulty, semantic realism, or actual completion.

**Worked example, case C18.** Verified against both the [pilot report](task37/pilot-v1/report.md) and the [full report](task37/full-v1/report.md). The numbers match. Expected class `FEASIBLE`. As of 21 November 2026, deadline 22 November 2026, daily cap 50. R1 is 30 minutes and R2 is 20 minutes.

| Candidate | Assignment | Verdict | Coverage | Minimum remaining minutes | Deadline buffer |
|---|---|---|---:|---:|---:|
| A | Both items on 21 November | PASS | 2/2 | 0 | 1 day |
| B | R1 on 21 November, R2 on 22 November | PASS | 2/2 | 20 | 0 days |
| C | Same dates as B | PASS | 2/2 | 20 | 0 days |

A packs both activities onto one date: 50 minutes of a 50-minute cap leaves 0. B spreads them, so the tighter day has 20 minutes left, and the deadline buffer falls from 1 day to 0 because the later recovery is on the deadline. Remaining minutes are compared first, so B is selected. Coverage does not change. This is a schedule-quality difference, not a coverage improvement. The full archive reuses this pilot reply. It is not a second independent sample.

**Negative consolidation result.** Across the 42-case evaluation, consolidation rescues 0/42 and strict improvements are 0/42. Final hybrid verified coverage equals rule coverage: 224/351, which is 224/224 of the author-feasible misses. C’s own verified coverage, 27/351, is worse than A’s 224/351. Four provisional `UNKNOWN` proposals raise raw coverage to 232 and add no verified coverage.

**Slack, descriptive only.** On the 21 verified plans, mean minimum remaining minutes are 12.142857 for rule A and 13.095238 for best verified A/B. The combined deadline-buffer mean is slightly lower for best verified, 2.52 versus 2.57 days. Phase 3E alone is 19.62 versus 21.15 minutes on 13 plans. Phase 3F is 0 versus 0 on 8 plans. The entire combined minute gap is the Phase 3E gap diluted by eight zeros. No significance test was run. Coverage did not increase.

**Provenance limitation.** The Task 37 manifest digest of `hybridRecovery.ts` cannot be rebuilt from Git. Section 10 records the hashes. Behaviour above is the current source plus the stored outputs.

## 7. Pilot and full evaluation

### Why a pilot existed

**Task 37.** Ten purposive frozen cases, not a random sample. Six were the original selection. Four were added before live capture and named in the manifest rationale: C04 tight deadline, C06 several weekdays, C16 restricted availability, C41 a large recovery. The pilot was intended to show that capture, exact-hash reuse, scoring, and direct-versus-MCP parity could finish on a small set before the paid run was extended. It was not an estimate of generalisation.

**Observed.** 19 attempts. Estimated cost 0.00800 USD. Rule and final hybrid both verified 66/97, and 66/66 of the author-feasible items. Consolidation rescues 0. One `UNKNOWN` proposal, separate. Direct and MCP payloads matched on all 10. The [pilot report](task37/pilot-v1/report.md) is unchanged.

### Why the evaluation was extended, and why replies were reused

**Task 37.2.** A separate archive so the pilot hashes stay fixed. The full evaluation contains the pilot cases. It is not an independent experiment on 42 additional cases. The other 32 cases added 49 calls. Total attempts 68 of a cumulative ceiling of 72. A pilot reply is imported only when the request hash matches. The 19 reused replies are the same physical responses, not independent repeated samples. Neither failures nor interrupted requests are retried. Replay makes zero provider calls.

Model `gpt-4o-mini-2024-07-18`, temperature 0, JSON, 2000 tokens. Input tokens 185152. Output tokens 8943. Estimated cost 0.02830 USD, of which 0.02030 USD is incremental. November one-shot runs still have null cost. Do not apply this rate backwards.

### Two different call counts

A physical API attempt is a provider request that was sent or reused. A hybrid logical call is a B or C step inside the operational path. On C24 the [pilot report](task37/pilot-v1/report.md) records hybrid logical calls 0, because the rule proof skips inference, and it still records an independent B provider call. The comparison arm can therefore be scored when the operational path would not have called the model. C24’s independent B fails verification after a deterministic infeasibility proof. The proof, not the model label, is what the operational path uses.

### The 7/10 to 9/10 classification change

Best verified A/B is a selection arm. When it has no date-level plan, the revised scorer in [runTask37Full.ts](../src/research/runTask37Full.ts) keeps deterministic `INFEASIBLE`, `NOT_EVALUABLE`, or `SEARCH_FAILED`. The original pilot counted those rows as `NO_VERIFIED_PLAN`. On the ten pilot cases that change moves feasibility matches from 7/10 to 9/10. C24 becomes `INFEASIBLE` and C29 becomes `NOT_EVALUABLE`, matching their author labels. Coverage, verifier verdicts, and planner decisions are unchanged. No planner behaviour was changed. The old and revised classes are in [pilot-reuse.json](task37/full-v1/pilot-reuse.json).

### Historical v8 comparator

The archived v8 rows use a different context and an unrecorded snapshot provenance. They are descriptive. They are not a strictly controlled comparison with the pinned Task 37 model.

**Status.** Experimental. The pilot report and the full report are immutable records.

## 8. MCP

Research fixture MCP and authenticated product MCP are different programs. Matching a payload on the fixture server does not say anything about the product server, and neither result is a reasoning improvement.

### Research fixture MCP

**Problem.** The comparison needed a tool channel that could be replayed without a database and without model credentials.

**Decision.** Status: Experimental, and still present. Server name `smartgoal-research`. It opens the two frozen task files and maps Phase 3E, then Phase 3F, in frozen order to opaque ids `C01`–`C42`. Tools are `get_recovery_context`, `generate_rule_recovery_plan`, and `verify_recovery_plan`. Reference files are never opened. Expected labels and free text are omitted. Plans cannot be applied. Direct dispatch returns the same payload object.

**What 42/42 establishes.** Task 37 replay matched all 42 captured workflows. Live provider calls during replay: 0. Cold connect-and-list, five samples: median 666.93 ms, p95 727.24 ms. Warm paired overhead, MCP minus direct, 840 pairs, inference excluded: median 4.42 ms, p95 9.54 ms. That is transport parity and a small warm overhead on these calls. It does not establish that a model reasons better because the call arrived through MCP. It does not establish user authentication.

**Evidence.** [mcp-parity.json](task37/full-v1/mcp-parity.json).

### Task 40.2 — historical read-only product MCP

**Problem.** Fixture ids cannot answer questions about a real goal owned by a user.

**Decision, as written at Task 40.2.** Status: Superseded as a description of HEAD, and still the historical decision. A separate server named `smartgoal`, mounted at `/mcp`, authenticates with revocable `sgmcp_` tokens. The decision text says four read-only tools and no apply token. Public access stays off unless `MCP_ALLOW_PUBLIC=true` and `MCP_PUBLIC_ORIGIN` is an HTTPS origin. This is not OAuth. The research server files were left unchanged.

The tag `tdk-mcp-readonly-v1` peels to `21be207dc25bf3d2daa117cdcae5814ea9f86b0f`.

### Later decision — prepare a proposal, then a person applies it

**Status.** Active at `tdk-implementation-final-v1`. This supersedes the “four read-only tools” sentence. It does not rewrite the Task 40.2 record.

HEAD exposes `prepare_recovery_application` as well as the read tools. The external agent may prepare a pending confirmation when the date verdict is `PASS` and the credential includes `recovery:write`. The tool does not write `GoalRecoveryMove` and does not return an apply token to the model. The person reviews the proposal in the browser and applies it with a separate authenticated action. A non-`PASS` verdict returns no confirmation URL. Replay of a consumed, expired, or invalidated proposal returns HTTP 409 “Recovery proposal is no longer applicable”. A fingerprint mismatch returns HTTP 409 “Recovery context changed”.

**Limitations that remain.** Authentication is bearer tokens, not OAuth. The card resource `ui://smartgoal/recovery-confirmation` is declared. Live inline rendering of that card was not observed. MCP transport still does not establish improved LLM reasoning.

There is no Task 39 section in the original decision notes. The sequence in the notes is Task 38.1, then Task 40.2, then this later confirmation behaviour at the freeze commit.

## 9. Product recovery

### Task 38.1 — historical window recovery

**Decision as written.** Status: Superseded in part. Authenticated routes `GET /context`, `POST /plans`, and `POST /apply`. The response declared goal-only workload, a 14-day missed-occurrence window, and a 366-day horizon. `VERIFIED_WINDOW_RECOVERY` covered eligible misses in that window. Goals with more than 48 eligible misses, or a deadline beyond the horizon, were rejected for generation. A fully occupied daily schedule has no free same-step date. Recovery of a previously rescheduled occurrence was unsupported at Level 1.

Migration `20261130230000_goal_recovery_moves` adds the move table. The ledger records the original miss and the new date. It preserves the step definition, historical completion rows, and the expected obligation count. Applying or completing a recovery occurrence does not award XP or increment the goal streak. Goal completion keeps its existing reward logic.

Distinct verified plans use the hybrid score. Provisional proposals receive no apply token. The 15-minute token binds the owner, goal, assignments, constraints, and state. Apply rebuilds that state under the goal lock. The validation database and the mocked-model tests are named in the original note. They were not re-run for this consolidation.

### Current contract at the freeze

**Status.** Active, and different from the 48-item rejection sentence.

| Item | Current source |
|---|---|
| Selected missed occurrences | Up to 100 (`RECOVERY_ITEM_LIMIT`) |
| Lookback | 14 days |
| Horizon | 366 days |
| Workload scope | `recovery_dates` by default, not the historical all-dates research check |
| Order | Full recovery is attempted first. Subset search runs after that attempt is infeasible |
| Partial search budget | 16 probes and 2048 nodes. Each probe still uses at most 256 rule nodes |
| The number 48 in the current planner | An output-token switch when the eligible list is longer than 48. It is not the Task 38.1 rejection sentence |

A verified partial candidate is the best subset the probes verified inside the budget. It is not, in general, a proof of the globally optimal subset. A mathematical capacity bound can prove optimal coverage for a particular instance when the eligible dates of a step are few enough that uniqueness alone caps the count. The weekly example in the history is that case: two occurrences of one step and exactly one eligible date imply maximum coverage one. The bound uses that eligible set. It does not make the probe procedure optimal on other instances.

Progress accounting is in `dashboardProgressPercent`. A recovery move removes one expected occurrence when the missed date is inside the window and adds one when the recovery date is inside it. Completions count only if they are still scheduled. The historical research contract remains full recovery. Do not mix the two denominators.

**Unresolved wording.** Task 38.1’s 48-miss rejection and the current 100-item partial contract are both in the tree. This section records both. It does not silently delete the earlier decision.

## 10. Deferred work and provenance

These items are unresolved or explicitly deferred. The hashes are kept because they are the evidence that a file cannot be rebuilt, not because they are part of the scientific result.

### Prompt and planner text

Prompt v1 text is absent. Prompt v3 has a recorded identifier and no body. Prompts v4–v7 have documented behaviour and no exact text. Rule V1–V3 have no per-version source commit. A written decision record from before `d805b17` is absent. An authoritative planner version id between Phase 3D and Phase 3E is absent.

### Provider requests and costs

Original provider request bodies for the November calls are absent. Dollar costs for those calls are null. Task 34.2 therefore cannot prove byte-identical reproduction. Task 37 has an estimated cost because its manifest records a price. That price is not applied backwards.

### Task 37 digest of `hybridRecovery.ts`

Manifests store SHA-256 digests of working-tree bytes, not Git blob ids. `sourceCommit` is `6f1791d3b17ce17a76a0eca00e4408f67953ea27`.

On the checkout recorded in the original note, the research MCP server and service, the LLM client, loop, parser, and merger, and both Task 37 runners still matched their manifest entries. Four files differed because commit `72520c4` changed them. After converting that commit’s LF blobs to CRLF, their digests matched the files then on disk. The manifest digests for `recoveryPrompt.ts`, `schedulingContext.ts`, and `verifyRecoveryPlan.ts` matched `6f1791d` after the same conversion. `rulePlanner.ts` matched `8e36a0c`. The manifests were not rewritten.

`hybridRecovery.ts` is the unresolved case. Git stores blob `8708c8fc6ab499443e911bb1886c5fb588bec951` at `72520c4`, and `git hash-object` of the working tree returned that same id, so Git reported no content change. The raw checkout is not that blob and is not a uniform LF-to-CRLF conversion of it. The disk file had 14,402 bytes, one CRLF line ending and 286 bare LF line endings, SHA-256 `c369cb846d9c75548a2220b0e0a3fa1597e537401d305b70645d13fa33da2731`. The manifest digest is `02a600a8858e6fd002879343af6f4acc1971cb9f04e74b885bb84db9254b1953`. Neither the disk bytes nor that manifest digest equals the uniform CRLF form of the `72520c4` blob or of the earlier `8e36a0c` blob. The original working-tree bytes recorded by the manifest cannot be recovered from Git. Exact historical reproducibility of that file is not claimed.

`package-lock.json` also no longer matched its manifest digest because Task 40.2 added `@modelcontextprotocol/node@2.1.2`. The manifest was left unchanged.

A Git blob hash identifies the object Git stores. A working-tree SHA-256 identifies the bytes on disk, including line endings. They answer different questions. A match of one does not repair a mismatch of the other.

### External transcripts

Live model identifiers, raw MCP response bodies, and host memory settings are absent. A separate conversation does not prove isolation. Identical assignments do not prove copying. Absence of a rule-planner call does not prove isolation. The classification of those sessions is in [FRESH_AGENT_EVIDENCE.md](task41.1A/FRESH_AGENT_EVIDENCE.md) and [UNSEEN_GOAL_EXPERIMENT.md](task41.1A/UNSEEN_GOAL_EXPERIMENT.md).

### Deferred research

Semantic duration estimation, left open by Task 34.1. OAuth or another connection workflow. An evaluation set that was not used for tuning. Repeated runs and a statistical summary. A CP-SAT comparison, only if a later protocol asks for one. None of these was started by this consolidation.

### External backup

`C:\Thesis_1\tdk-research-backup-2026-11-28` was opened during the history review. It holds the 28 November phase copies and that day’s history. It has no source tree. It records the prompt identifier v3 and not the prompt body. No additional planner revision was recovered.
