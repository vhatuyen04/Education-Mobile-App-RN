# TDK research history

This is the primary reading document. It explains how the recovery research was done, what each stage changed, and what the stored evidence supports.

The previous technical log is preserved unchanged as [EXPERIMENT_HISTORY_DETAILED.md](EXPERIMENT_HISTORY_DETAILED.md). Its SHA-256 is `ecba5770494b03d884dfe8923ce956c184c386f2aca98f1f79a58c1792b1fcd0`. Decisions are in [RESEARCH_DECISIONS.md](RESEARCH_DECISIONS.md). Paths and line numbers are in [the navigation guide](../../docs/TDK_RESEARCH_NAVIGATION_GUIDE.md).

Where a motivation is written in those records, it is marked as documented. Where this history infers a reason the records do not state, it is marked as retrospective. Missing prompt text, missing commits, and missing raw tool bodies are stated as missing. They are not filled in.

The earlier direction in `docs/TDK_RESEARCH_CONTEXT.md` proposed progress-aware recommendation, personalised difficulty, and user-outcome studies. Those proposals were not the protocol of Phases 3A–3F or Task 37. The stored experiments study constraint-verified recovery of missed occurrences. They do not establish a longitudinal effect on completion, learning, or motivation.

## Contents

1. [Foundations](#1-foundations), including the [mathematical formulation](#mathematical-formulation)
2. [Metrics and the two contracts](#2-metrics-and-the-two-contracts)
3. [Timeline](#3-timeline)
4. [Phases 3A–3C](#4-phases-3a3c)
5. [Datasets](#5-datasets)
6. [Rule planner versions](#6-rule-planner-versions)
7. [Prompt evolution](#7-prompt-evolution)
8. [Verification and Task 34.2](#8-verification-and-task-342)
9. [Phase 3F](#9-phase-3f)
10. [Hybrid planning and Task 37](#10-hybrid-planning-and-task-37)
11. [Research fixture MCP](#11-research-fixture-mcp)
12. [Product MCP and human approval](#12-product-mcp-and-human-approval)
13. [Product partial recovery](#13-product-partial-recovery)
14. [Live demonstrations](#14-live-demonstrations)
15. [Corrected descriptions and open inconsistencies](#15-corrected-descriptions-and-open-inconsistencies)
16. [What the evidence establishes](#16-what-the-evidence-establishes)

## 1. Foundations

### Why recovery is a different problem from planning a new goal

Initial goal planning proposes a new goal and its steps. Recovery starts from a goal that already exists. Some occurrences were completed, some were missed, and some are still in the future. The planner may move a missed occurrence. It may not delete the obligation, shorten the task, or treat a completed occurrence as if it had not happened.

The research question is whether a missed occurrence can be given a new date that the deterministic verifier accepts. The question is not whether the user will actually do the work, and it is not whether a one-minute task is a realistic way to finish a large piece of work. The decision record leaves semantic realism for a later task. A verified plan can still be unrealistic.

### Terms

A **goal** has a deadline and a set of steps. A **step** is one repeated or one-off activity. An **occurrence** is that step on one civil date.

Occurrence status in a progress snapshot:

| Status | Meaning |
|---|---|
| DONE | The user recorded the occurrence as completed. This is a self-report, not an observed achievement. The verifier’s `progressMeaning` is `self_report_not_verified_achievement`. |
| MISSED | The date is before the as-of date and the occurrence was not completed. |
| TODO | The date is the as-of date and the occurrence is still open. |
| FUTURE | The date is after as-of. |

**Progress-aware context** is the snapshot of those occurrences, plus durations, the deadline, availability, and the daily limit. The planner is not shown a bare title and asked to invent a timetable.

**Hard constraints** used throughout the historical experiments:

- A recovery date is on or after as-of, and on or before the deadline when a deadline exists.
- A date the user marked unavailable is closed.
- One step has at most one occurrence on one date. A recovery cannot land on a date that step already occupies.
- Completed dates of a step that is being edited stay in the plan.
- If a numeric daily limit is known, the minutes on that date must not exceed it.
- A null duration, a null limit, an explicit null availability, or a step without a definite schedule is not invented.
- A null duration does not by itself decide the verdict. Under a numeric daily limit it leaves workload unevaluated, unless the one-minute lower bound already exceeds that limit, in which case the check fails. If workload is explicitly unrestricted and no numeric limit is set, a null duration does not leave the workload check unevaluated. Omitting the limit is not an unrestricted workload.

**Full recovery** places every item in a declared required set. The historical phases and Task 37 use this contract. If one item cannot be placed, the full plan is not a success.

**Partial recovery** returns a verified subset after full recovery is impossible. That behaviour belongs to the current product. It was not the scoring rule for Phases 3A–3F or Task 37.

**Deterministic verification** runs fixed checks. The same plan and the same snapshot produce the same verdict. A model’s own label `FEASIBLE` or `INFEASIBLE` is not the verdict.

**MCP** (Model Context Protocol) is a tool channel. The research server and the product server are different programs. Section 11 and section 12 keep them apart.

### Worked example

This example is illustrative. It is not one of the frozen scenarios.

A genuinely daily step occupies every civil date in its active window. Under the rule that one step occurs at most once on a date, that step has no free recovery date inside the window. The push-up step Schedule Push-Up Sessions is that case: its eight misses had nowhere to move. A daily step is therefore a poor picture of a recovery that still has open dates.

The example uses a weekly step instead. The step occurs on Monday and Wednesday. As of Thursday 3 December, Monday 30 November and Wednesday 2 December were missed. The deadline is Saturday 12 December. Monday 7 December and Wednesday 9 December are already scheduled for this step. For this illustration, every other date in the window is unavailable or otherwise ineligible. The only eligible recovery dates are Tuesday 8 December and Thursday 10 December. If each session is 30 minutes, the daily limit is 60, and those two dates are empty, both misses can move: Monday’s miss to Tuesday, Wednesday’s miss to Thursday. That is a full recovery of this required set.

If Thursday 10 December is also unavailable, Tuesday 8 December is the only remaining eligible date. Both misses cannot move, because the step cannot occur twice on Tuesday. Under the historical full-recovery contract the result is infeasible and the plan is null. Under the product contract a later subset search may return the one verified move and leave the other miss in place. With exactly one eligible date, the per-step capacity bound proves that one is the maximum coverage for this example. That is not a claim that the partial-search procedure is optimal on other instances, and the single move is not full recovery.

The live Study Mathematics Daily goal has the same kind of gap. That step occupies Monday to Saturday, so Sunday is not already taken. Seven mathematics misses and three remaining Sundays cannot all move. Section 14 records what was verified and applied.

```mermaid
flowchart LR
  snap[Progress snapshot]
  plan[Candidate dates]
  ver[Date-level verifier]
  snap --> plan --> ver
  ver -->|PASS| cov[Verified coverage]
  ver -->|FAIL| rej[Rejected plan]
  ver -->|UNKNOWN| unk[No verified coverage]
```

### Current rule search, which is not the Phase 3B planner

The file [rulePlanner.ts](../src/research/rulePlanner.ts) describes the later planner. Its header states the rules: do not invent a duration, a limit, a start time, or a weekday; search the earliest date and backtrack; prune a branch that cannot fit the remaining minutes; `SEARCH_FAILED` is the node cap of 256; `INFEASIBLE` is only a finished bound or a finished search; missing inputs stay `INSUFFICIENT_INFORMATION`.

That file is one revision. Phase 3B and the Phase 3D rule run used earlier behaviour. Section 6 says which features are evidenced for which run. The following pseudocode is an explanatory reconstruction of the current file, not a listing of the Phase 3B program.

```text
if a required fact is missing: return INSUFFICIENT_INFORMATION
if any step has no definite schedule: return INSUFFICIENT_INFORMATION
order items by fewest feasible dates, then longer duration, then missed date, then step id
search earliest open date first, backtracking
prune a branch whose remaining minutes cannot hold the rest
if the node count reaches 256: return SEARCH_FAILED, plan null
if the search finishes with no complete placement: return INFEASIBLE, plan null
if every required item is placed: return PLAN_GENERATED
```

Ordering and the node cap are in `orderRecovery` and `RULE_SEARCH_NODE_LIMIT` in the current file. Do not describe this procedure as the planner that produced the Phase 3B or Phase 3D summaries.

### Mathematical formulation

The symbols below name the contracts the verifier and the two planners implement. They are not a claim that the code solves an integer program to optimality. The rule search and the product subset search are bounded heuristics.

| Symbol | Meaning |
|---|---|
| \(i \in I\) | One required recovery occurrence. \(I\) is the declared set of misses to consider. |
| \(s(i)\) | The step that owns item \(i\). |
| \(m_i\) | The original missed civil date of item \(i\). It is not, by itself, a legal recovery date. |
| \(d\) | A civil candidate date. |
| \(W\) | The window \(\{d \mid \text{asOf} \le d \le \text{deadline}\}\), when both bounds are known. |
| \(E_i \subseteq W\) | Dates in \(W\) that are not availability-blocked and are not already occupied by \(s(i)\). This is the eligible set for item \(i\). |
| \(x_{i,d} \in \{0,1\}\) | 1 when item \(i\) is assigned to date \(d \in E_i\). |
| \(p_s\) | Duration of step \(s\), in minutes. Null when the user has not set it. |
| \(e_d\) | Minutes already scheduled on date \(d\) from occurrences that stay in place. |
| \(L\) | An explicit non-negative daily minute limit. Absent when the user did not set one. |
| \(o_{s,d} \in \{0,1\}\) | 1 when step \(s\) already occurs on date \(d\) and that occurrence is not the miss being moved. |

**Same-step uniqueness.** For every step \(s\) and date \(d\),

\[
o_{s,d} + \sum_{i : s(i)=s} x_{i,d} \le 1.
\]

**Deadline and availability.** \(x_{i,d} = 0\) whenever \(d \notin E_i\). A date before as-of, after the deadline, or on an explicit unavailable date or weekday is outside \(E_i\).

**Historical full recovery.** Every required item is assigned once:

\[
\sum_{d \in E_i} x_{i,d} = 1 \quad \text{for every } i \in I.
\]

If any of these equations is impossible, together with uniqueness and a known workload inequality, full recovery is infeasible. The historical planner then returns no plan. A subset that satisfies the inequalities is not counted as success.

**Workload under a numeric limit.** When every relevant \(p_s\) and \(L\) are known, each checked date must satisfy

\[
e_d + \sum_{i} p_{s(i)} \, x_{i,d} \le L.
\]

The historical research check applies this on its workload scope. The product default scope is `recovery_dates`: the inequality is required on dates that receive an assignment. A null \(p_s\) on a recovery date does not satisfy the inequality and does not refute it, unless the one-minute lower bound already exceeds \(L\). In that lower-bound case the check fails. Otherwise workload stays unevaluated, and the date verdict is `UNKNOWN`.

**Explicit unrestricted workload.** If the availability object says workload status `UNRESTRICTED` and no numeric \(L\) is set, the inequality is not imposed. Null durations do not block that workload check. Omitting the limit is not the same choice. An omitted limit, with no explicit unrestricted status, leaves workload unevaluated.

**Product partial recovery.** The product first tries the full-recovery equations. After that attempt is infeasible, it may drop the equations to inequalities

\[
\sum_{d \in E_i} x_{i,d} \le 1
\]

and search for a large feasible subset. The coverage objective is

\[
\max \sum_{i,d} x_{i,d}.
\]

Among verified plans of equal coverage, the stored score prefers a larger minimum of remaining minutes \(L - e_d - \sum_i p_{s(i)} x_{i,d}\) on dates where \(L\) and the durations are known, then a larger deadline buffer. The buffer is the number of civil days from the latest assigned recovery date to the deadline. A metric that is missing for any compared plan is omitted for all of them.

**What the search does not prove.** A finished enumeration that finds no complete assignment is a feasibility proof for that constraint set. Hitting the node cap is `SEARCH_FAILED`, which is neither feasible nor infeasible. The product probe limit can return the best verified subset it found. It does not prove that no unsearched subset has higher coverage or a better score.

**Small example.** \(I = \{i_1, i_2\}\), both on the Monday-and-Wednesday step above. By the restriction in that example, \(E_{i_1} = E_{i_2} = \{8\ \text{Dec},\ 10\ \text{Dec}\}\). \(p = 30\), \(e_d = 0\), \(L = 60\). One feasible full assignment is \(x_{i_1,8}=1\), \(x_{i_2,10}=1\). Assigning both to 8 December breaks uniqueness. If 10 December is removed, both eligible sets are exactly \(\{8\ \text{Dec}\}\). Same-step uniqueness then allows at most one of the two variables to be 1. That is a proven per-step capacity bound for this eligible set: maximum coverage is at most one, so full recovery is impossible, and a verified singleton has optimal coverage on this example. The bound uses the stated eligible sets. It does not depend on stopping a search early. It also does not imply that the product’s bounded partial search is optimal on other instances. Where an eligible set is larger than the dates a probe budget examines, the best verified subset found inside the budget is not a proof of maximum coverage.

## 2. Metrics and the two contracts

| Term | Definition used in the stored scores |
|---|---|
| Raw coverage | Proposed placements of required misses. A row that does not pass still contributes its raw count in the model tables. |
| Verified coverage | Placements counted only when the date-level verdict is `PASS`. `FAIL`, `UNKNOWN`, and not-run contribute 0. |
| Label match | The method’s class equals the author’s class. Author classes are `FEASIBLE`, `INFEASIBLE`, and `NOT_EVALUABLE`. |
| Feasible-only coverage | Required misses on scenarios whose **author label** is `FEASIBLE`. The Task 37 scorer skips a case when `expected !== 'FEASIBLE'` (`aggregate` in [runTask37Full.ts](../src/research/runTask37Full.ts)). It does not drop a case because the search stopped. |
| `PASS` | Every date-level check passed. |
| `FAIL` | At least one date-level check failed, or a violation was recorded. |
| `UNKNOWN` | No date check failed, and at least one date check was `NOT_EVALUATED`. This is not infeasibility. |
| not run | No candidate was verified. An empty infeasible reply, a pre-check, or a rejected response can land here. It is not the same bin as `UNKNOWN`. |
| `SEARCH_FAILED` | The rule search hit its node cap. It is a fourth planner outcome. It is not the author label `INFEASIBLE`, and a label match requires the classes to be equal, so these two rows do not match. |
| `INSUFFICIENT_INFORMATION` | The rule planner refused to invent a missing fact. Compared with the author label `NOT_EVALUABLE`. |

Denominators:

| Set | Scenarios | Required misses | Author-feasible misses in Task 37 |
|---|---:|---:|---:|
| Phase 3A | 13 | 19 | not used |
| Phase 3D | 12 | 17 | not used |
| Phase 3E | 30 | 43 | 22, from the 13 author-feasible cases that rule V3 fully verified |
| Phase 3F | 12 | 308 | the eight constructed feasible scenarios |
| Task 37 | 42 | 351 | 224, on 21 author-feasible scenarios |

224/351 and 224/224 answer different questions. The first is the share of every required miss. The second is the share of misses whose scenario was labelled feasible before the run. A method can recover every labelled-feasible miss and still show 224/351, because the other 127 misses sit in scenarios labelled infeasible or not evaluable.

Date-level checks are the research metric. Time overlap is excluded by `dateLevelRecord` in [experimentRunner.ts](../src/research/experiment/experimentRunner.ts). A missing clock time does not, by itself, make the date verdict `UNKNOWN`.

Historical workload, when a limit exists, is judged on the dates in the research check. The product default scope is `recovery_dates`: the limit is applied on dates that receive a recovery assignment. The README states this split. Do not rescore a product partial plan against 22/43 or 224/351.

```mermaid
flowchart TB
  subgraph historical [Historical full recovery]
    all[Every declared miss must be placed]
    allDates[Workload on the research date scope]
  end
  subgraph product [Product partial recovery]
    window[14-day lookback and 366-day horizon]
    subset[A verified subset is allowed after full recovery is impossible]
    recDates[Workload scope recovery_dates]
  end
```

## 3. Timeline

| When | Stage | Documented role |
|---|---|---|
| 22 Nov 2026 | 3A, 3B, 3C | First verifier scores, early rule planner, two-scenario model smoke test. Commit `d805b17`. |
| 23–26 Nov 2026 | Product calendar edits | The decision record says these commits are why Phase 3D is a new dataset. They are not experiment logs. |
| 27 Nov 2026 | 3D | Twelve labelled scenarios. The rule run does not read durations. |
| 28 Nov 2026 | 3E then 3F | Planner revisions V1–V3 and prompts v4–v8 on the same 30 scenarios, then the twelve Phase 3F scenarios (308 required misses). |
| 30 Nov 2026 | 34.2, 35–37 | Offline replay, fixture MCP, hybrid comparison. |
| 30 Nov–3 Dec 2026 | 38.1, 40.2, then `de51196` | Authenticated API, then a read-only product MCP decision, then human confirmation in the current source. |
| 3 Dec 2026 | 41.0, 41.1A | Audit and two external sessions. No new benchmark. |

No experiment before Phase 3A is in the archive or in `d805b17`. Phase 3G, a fresh holdout set, repeated sampling, and a CP-SAT solver have no artefacts.

## 4. Phases 3A–3C

### Phase 3A — manual baseline

**Objective.** Score hand-written recovery proposals with the verifier. No earlier experiment is stored, so this is the first measurement rather than a comparison. A written hypothesis beyond that method is not in the archive. Retrospective: the phase establishes the verdict vocabulary before any automatic planner is trusted.

**Dataset.** Thirteen scenarios from five fixture goals in [pipelineFixtures.ts](../src/research/fixtures/pipelineFixtures.ts), frozen by [runOfflineExperiment.ts](../src/research/runOfflineExperiment.ts). Identifiers:

| Scenario | Problem the identifier names | Expected label |
|---|---|---|
| `goal-a-valid-recovery` | A proposal intended to be acceptable | not stored as a feasibility label |
| `goal-a-after-deadline` | A date after the deadline | none |
| `goal-a-past-date` | A date before as-of | none |
| `goal-a-done-dropped` | A completed occurrence omitted | none |
| `goal-a-unknown-step` | An unknown step id | none |
| `goal-a-duplicate-activity` | The same step twice | none |
| `goal-b-workload` | Minutes over the daily limit | none |
| `goal-b-time-conflict` | Overlapping times | none. Time overlap is later removed from the date metric |
| `goal-a-missing-constraints` | A required fact absent | none |
| `goal-d-ambiguous-schedule` | A step whose weekday is not definite | none |
| `goal-a-constraints-without-recovery` | Constraints present but nothing to recover | none |
| `goal-c-off-schedule-completion` | A completion off the schedule | none |
| `goal-e-synthetic-conflict` | A constructed conflict | none |

The exact proposals are in [phase3a-manual.proposals.json](phase3a/phase3a-manual.proposals.json). This history does not restate each date.

**Method.** Method name `manual`. The runner does not call a model or the database. `recordedAt` is the CLI timestamp `2026-11-22T00:18:00.000Z`, not an independent clock.

**Results.** Date verdict PASS 4, FAIL 6, UNKNOWN 3. Required misses 19, covered 9. Coverage classes in the summary: COVERED 4, PARTIAL 4, NOT_COVERED 3, NOT_REQUIRED 2. `unknownCountedAsPass` is false.

**Interpretation.** The verifier already separates a sound plan, a broken plan, and a plan with a missing fact. Most hand-written proposals do not recover every declared miss. Expected-label comparison is `unavailable` for this phase.

**Next stage, documented by the existence of Phase 3B.** The same frozen tasks are given to a rule planner.

**Evidence.** [Summary](phase3a/phase3a-manual.summary.json), [results](phase3a/phase3a-manual.results.jsonl), [tasks](phase3a/phase3a-manual.tasks.json). Git `d805b17`.

### Phase 3B — early rule planner

**Objective.** Run a deterministic planner on the same thirteen tasks.

**What this version is evidenced to do.** The summary is the early planner. The archive’s reconstruction, from the summary rather than from a surviving source string, is that the planner did not receive step durations or a start time. It is not the procedure in section 1. There is no stored planner version id.

**Results.** `PLAN_GENERATED` 2, `INSUFFICIENT_INFORMATION` 11, `INFEASIBLE` 0, `SEARCH_FAILED` 0. The two generated plans are full recovery of an empty required set. Raw and verified coverage 0/19. Verifier PASS 2, not run 11.

**Failure.** Required recovery was reported as missing information instead of being placed. Retrospective, and stated as reconstruction in the archive: without durations the planner would not build the activities the later search places.

**Next.** Phase 3C asks whether a model, on the same tasks, can produce a plan the verifier accepts. That is the stored method. A broader claim that “models should replace rules” is not in the file.

**Evidence.** [Summary](phase3b/phase3b-rule.summary.json). Runner [runRuleExperiment.ts](../src/research/runRuleExperiment.ts). The Phase 3B runner still copies only `dailyWorkloadLimitMinutes`. The decision record says this is why Phase 3E later calls the planner directly.

### Phase 3C — mock and a two-scenario live call

**Objective.** Compare `DIRECT_CONTEXT_LLM` with `DIRECT_CONTEXT_LLM_VERIFIED` at temperature 0.

**Configuration.** Dataset id `frozen-phase3a-scenarios`. Prompt identifier `tdk-recovery-prompt-v2`. The prompt text is the system string in commit `d805b17`, quoted in section 7. The mock source returns an empty plan and does not call a provider. The live source is `gpt-4o-mini`, capped at two scenario ids hardcoded in the runner: `goal-d-ambiguous-schedule` and `goal-b-workload`. The verified loop may send a revision after a verdict. Token totals for the mock are null. Cost is null for both. The archive says adding the two method totals double-counts the shared first completion. `modelCalls` is the client completion count.

**Results.** Mock: 13 scenarios, 23 calls, recovery successes 0, raw coverage 0/19, final verifier PASS 12 and UNKNOWN 1 for both methods. Live: 4 model calls. Unverified method: final UNKNOWN 2, verified coverage 0/1. Verified method: one `VERIFIED_FULL_RECOVERY`, one `INSUFFICIENT_INFORMATION`, verified coverage 1/1. Average latencies 6360.4 ms and 12811.4 ms.

**Interpretation.** On the one live case that had a required miss, verification is what produced the stored success. The ambiguous-schedule case stayed insufficient. Two scenarios do not support a model comparison. A thirteen-scenario live run was never stored. Prompt v1 and prompt v3 have no stored run.

**Next, documented.** Product commits after `d805b17` changed step calendars (`f8fe650` through `bd803da`). The decision record says Phase 3D is a new dataset for that reason, not an edit of Phase 3A.

**Evidence.** [Live summary](phase3c/phase3c-llm-live.summary.json), [mock summary](phase3c/phase3c-llm-mock.summary.json).

## 5. Datasets

### How a label is made

Phase 3D and Phase 3E labels are written by the scenario author. `workloadBoundFor` in [phase3dScenarios.ts](../src/research/fixtures/phase3dScenarios.ts) returns `NOT_EVALUABLE` when the required set is empty or the limit is null or a duration is null, and `INFEASIBLE` when one activity is longer than the limit or the total minutes cannot fit the remaining days. Otherwise the count is `FEASIBLE`. The comment in that file says the bound is not a planner result.

Phase 3E copies those twelve labels and adds eighteen scenarios whose labels are likewise written on the scenario. `validatePhase3eDataset` checks that a not-evaluable case names a gap, and that a non-3D case labelled feasible or infeasible does not list an unverified field. The modules do not call the planner to obtain the label.

Phase 3F labels are either a concrete assignment or a counting argument. [phase3fReferences](../src/research/fixtures/phase3fScenarios.ts) returns those arguments. The freeze file sets `excludedFromPlannerInputs: true`. They are constructed references, not logs of a user’s week.

Phase 3E reuses every Phase 3D identifier and then hosts every prompt revision. It is a development set. It is not an independent holdout. Phase 3F does not reuse those identifiers. It was built after the prompts existed, which is better separation of construction time, but the same authors built the references and the planner. It is not external user data.

No content hash of a dataset exists before the Task 37 manifests. Those manifests hash the frozen task files.

### Phase 3D inventory

Twelve scenarios, as of 21 November 2026, recorded at `2026-11-27T23:52:00.000Z`. Author counts stored with the rule summary: feasible 5, infeasible 3, not evaluable 4. Required misses in the rule summary’s coverage denominator: 17.

| Id | Author label | What the definition varies |
|---|---|---|
| `daily-feasible` | FEASIBLE | Daily study, minutes fit the remaining days |
| `daily-infeasible-workload` | INFEASIBLE | Daily study whose minutes do not fit |
| `daily-missing-duration` | NOT_EVALUABLE | Duration null |
| `daily-approaching-deadline` | FEASIBLE | Deadline close, but the count still fits |
| `daily-deadline-too-tight` | INFEASIBLE | Not enough days before the deadline |
| `weekly-many-days` | FEASIBLE | Several weekdays on one weekly step |
| `monthly-many-days` | FEASIBLE | Several month days |
| `monthly-infeasible-workload` | INFEASIBLE | Monthly minutes do not fit |
| `custom-dates` | FEASIBLE | An explicit list of dates |
| `mixed-schedules-mixed-durations` | NOT_EVALUABLE | One step has a null duration |
| `ambiguous-weekly` | NOT_EVALUABLE | Weekly repeat with no weekday |
| `conflicting-schedule` | NOT_EVALUABLE | Both a due date and a daily repeat |

The twelve are copied into Phase 3E with `unverified: ["availability"]`. Their labels stay. Availability is then an explicit gap, not a silent “every day is free”.

### Phase 3E additions

Eighteen scenarios, recorded with the copy at `2026-11-28T02:40:00.000Z`. Total scenarios 30. Required misses 43.

| Id | Author label | Constraint the definition adds |
|---|---|---|
| `unavailable-saturday` | FEASIBLE | Saturday closed, another day open |
| `unavailable-specific-dates` | FEASIBLE | Named dates closed |
| `unavailable-no-open-day` | INFEASIBLE | No open day left |
| `blocked-weekday-and-date` | FEASIBLE | Both a weekday and a date blocked |
| `limit-30-separate-days` | FEASIBLE | 30-minute cap, items on different days |
| `limit-50-shared-day` | FEASIBLE | Two items share a day under 50 minutes |
| `limit-zero` | INFEASIBLE | Limit 0 |
| `mixed-existing-room` | FEASIBLE | An existing activity leaves enough minutes |
| `mixed-durations-two-steps` | FEASIBLE | Two durations on one limit |
| `existing-only-day-exceeds` | INFEASIBLE | Existing work already fills the only day |
| `backtrack-mixed-load` | FEASIBLE | `requiresBacktracking` true. Earliest-fit of the long items blocks a later fit |
| `duration-exceeds-limit` | INFEASIBLE | One activity longer than the limit |
| `deadline-already-past` | INFEASIBLE | Deadline before as-of |
| `one-day-two-recoveries` | INFEASIBLE | Two recoveries of one step on the only day |
| `missing-workload-limit` | NOT_EVALUABLE | Limit absent |
| `unspecified-availability` | NOT_EVALUABLE | Availability explicitly null |
| `partial-step-duration` | NOT_EVALUABLE | One of two steps has no duration |
| `ambiguous-explicit-empty` | NOT_EVALUABLE | Weekly step, no weekday, empty required set |

### Phase 3F inventory

Twelve scenarios, as of 21 November 2026, recorded at `2026-11-28T05:04:07.163Z`. Required misses 308. Detail of the four infeasible cases is in section 9.

| Id | Items | Author label | Reference evidence |
|---|---:|---|---|
| `backtrack-17` | 17 | FEASIBLE | Constructed assignment. Earliest greedy placement is not the solution |
| `fit-4` | 4 | FEASIBLE | Assignment, one item per open day |
| `mix-8` | 8 | FEASIBLE | Assignment pairing a long and a short item on a day |
| `oversize-10` | 10 | INFEASIBLE | One 90-minute item, daily cap 60 |
| `pigeon-20` | 20 | INFEASIBLE | Same step, more misses than open dates |
| `fit-24` | 24 | FEASIBLE | Assignment |
| `overflow-28` | 28 | INFEASIBLE | Exclusive long items need more days than exist |
| `tight-32` | 32 | FEASIBLE | Assignment |
| `fit-36` | 36 | FEASIBLE | Assignment |
| `weekend-40` | 40 | FEASIBLE | Assignment under a weekend block |
| `backtrack-41` | 41 | FEASIBLE | Constructed assignment, same packing idea as `backtrack-17` |
| `halfcap-48` | 48 | INFEASIBLE | Exclusive long items need more days than exist |

## 6. Rule planner versions

The names V0, V1, V2, and V3 are archive names. No summary stores a planner version string. Git does not contain a commit per version. `taskDurationMinutes` first appears in `rulePlanner.ts` at commit `6f1791d`, which is after the 28 November runs were already frozen as files. The behaviour of V1, V2, and V3 is established by the summaries plus the change list in [RESEARCH_DECISIONS.md](RESEARCH_DECISIONS.md). It is not established by a diff of four source files. Pseudocode below is labelled reconstruction.

### Phase 3B initial planner

Inputs evidenced by the runner: the Phase 3A tasks and `dailyWorkloadLimitMinutes` only. Outputs: the summary counts in section 4. Durations and availability are not passed. Backtracking, the 256-node cap, and pruning are not evidenced for this binary. `SEARCH_FAILED` is 0 because the run stopped earlier, in `INSUFFICIENT_INFORMATION`, not because a cap was proved absent.

### Phase 3D rule-v0

Same caution. The summary sets `durationReadFromSnapshot` false and names nine scenarios `planner_ignores_taskDurationMinutes`, with reasons `missing_activity_duration` and `missing_availability_start`. Author labels included 3 infeasible and 5 feasible. Planner outcomes: `PLAN_GENERATED` 2, `INSUFFICIENT_INFORMATION` 10, `INFEASIBLE` 0, `SEARCH_FAILED` 0. Verifier PASS 2, not run 10. Raw coverage 0/17.

**Failure.** `daily-infeasible-workload` and `monthly-infeasible-workload` are labelled infeasible by the minute count. The planner did not say infeasible. It said the information was missing, because it did not read the duration that makes the count. That is a planner limitation, not a label error.

**What changed next, documented.** The later planner reads `taskDurationMinutes` and does not invent one. Phase 3D was not rerun, so those twelve rows remain the record of the old behaviour. Phase 3E is the first stored run of the duration-aware search.

### Phase 3E rule-v1

**Configuration evidenced.** Frozen 30 tasks. Availability and `requiredRecovery` are passed, unlike Phase 3B. `recordedAt` `2026-11-28T02:50:00.000Z`. Search-failed count 0. Max planning time 13.392 ms. Node counts are not in the V1 summary.

**Results.** Label match 25/30. `PLAN_GENERATED` 20, `INSUFFICIENT_INFORMATION` 4, `INFEASIBLE` 6, `SEARCH_FAILED` 0. Date PASS 13, FAIL 3, UNKNOWN 4, not run 10. Raw covered items, reconstructed from the JSONL by the archive author, sum to 26/43. A separate verified-coverage total in the later sense is not stored for V1. Eighteen rows cover every required item they declare, including rows whose required count is 0.

**The five mismatches, from the summary.**

| Scenario | Author label | V1 class | Why it matters |
|---|---|---|---|
| `ambiguous-weekly` | NOT_EVALUABLE | FEASIBLE, empty plan, verifier UNKNOWN | A weekly step with no weekday was treated as planned |
| `conflicting-schedule` | NOT_EVALUABLE | FEASIBLE | A step with two schedule forms was not blocked |
| `ambiguous-explicit-empty` | NOT_EVALUABLE | FEASIBLE | The same gap, with nothing to recover |
| `unspecified-availability` | NOT_EVALUABLE | FEASIBLE | Explicit null availability was not unspecified |
| `existing-only-day-exceeds` | INFEASIBLE | FEASIBLE, verifier FAIL | Existing work on the only day was not enough to stop a plan. The verifier then failed the plan |

**Reconstructed change that produces V2,** from the decision record, not from a diff:

- A step that is not `scheduled` returns `INSUFFICIENT_INFORMATION` even when nothing is required.
- `availability: null` is `unspecified_availability`. An omitted field is a different call shape. An object with empty block lists is explicit and unrestricted.
- TODO and FUTURE occurrences of steps that are not being recovered count toward every candidate date. A date already over the cap is `existing_workload` even if no recovery is placed there.

```text
reconstruction of the V1 failure on existing-only-day-exceeds:
  the only open day already holds 40 minutes of another step
  the limit is smaller than 40 plus the recovery
  V1 still emitted a plan
  the verifier returned FAIL
reconstruction of the V2 behaviour:
  that existing load is reserved before search
  no date remains
  the outcome is not a FAIL plan
```

### Phase 3E rule-v2

**Results.** `recordedAt` `2026-11-28T02:57:42.484Z`. Label match 30/30. `PLAN_GENERATED` 15, `INSUFFICIENT_INFORMATION` 8, `INFEASIBLE` 7, `SEARCH_FAILED` 0. Date PASS 13, FAIL 2, UNKNOWN 0, not run 15. Raw 24/43. Verified 22/43. Planning times sum to 16.747 ms. Max 13.353 ms. The five V1 mismatches are gone.

**Remaining failure.** The summary’s discrepancy list is empty, so every predicted class equalled the author label, and the date verdict is still FAIL for `daily-deadline-too-tight` and `one-day-two-recoveries`. A label match of 30/30 is not a statement that every generated plan passed. Two of the fifteen plans failed the date checks. The current runner maps a generated plan that still has an unplaced item to predicted `INFEASIBLE` (`predict` in `runPhase3eRule.ts`). That source is today’s file, not a saved V2 binary, so this history does not assert that V2 used that exact function. What V2’s summary establishes is the match count, the two date failures, and the later fact that V3 stores those two scenarios as `INFEASIBLE` with no plan.

**Why fewer plans are an improvement.** V1 generated 20 plans and verified fewer of them. V2 generates 15. The plans that were only an empty or illegal answer to an ambiguous schedule are no longer called feasible. Generating a plan is not the success criterion. A passing plan is.

**Documented next change, not yet in the V2 files.** If the full required set cannot be placed, the outcome becomes `INFEASIBLE`, `plan` is null, and `placed` / `unplaced` still record the subset found. `SEARCH_FAILED` stays the cap. The decision record says V2 was not rerun after this change. V3 is that rerun.

### Phase 3E rule-v3

**Results.** `recordedAt` `2026-11-28T03:28:43.399Z`. Label match 30/30. `PLAN_GENERATED` 13, `INSUFFICIENT_INFORMATION` 8, `INFEASIBLE` 9, `SEARCH_FAILED` 0. Date PASS 13, FAIL 0, UNKNOWN 0, not run 17. Raw 22/43. Verified 22/43. Max planning time 12.371 ms. Recovery class FULL_RECOVERY 13, NOT_GENERATED 17.

The two V2 date failures are now `INFEASIBLE` with no plan. V3 stopped generating those invalid or incomplete full-recovery candidates. The change is in the planner outcome: `plan` is null, and the class is infeasible, rather than a plan that the verifier later rejects. It is not a change that recounts the same rejected plans as verified. Verified coverage did not rise, because the removed plans had not been verified successes. Every plan that still exists passes. 22/43 is also 22/22 of the author-feasible required misses in this set. The other 21 required misses belong to scenarios labelled infeasible or not evaluable, where the correct full-recovery output is no plan.

`phase3e-rule-v3.date-coverage.json` was calculated from the JSONL. The planner was not rerun. In that file, raw and verified coverage match because that file counts raw placements only on a `PASS` row. That counting convention describes the file. It is not the V3 planner change. The planner change is the one in the previous paragraph.

**What remained unchanged across V1–V3.** The same 30 frozen tasks. The same date-level verifier. `SEARCH_FAILED` stayed 0. No model was involved.

**Evidence.** [V1](phase3e/phase3e-rule-v1.summary.json), [V2](phase3e/phase3e-rule-v2.summary.json), [V3](phase3e/phase3e-rule-v3.summary.json), [date coverage](phase3e/phase3e-rule-v3.date-coverage.json). Tests that describe the current planner, not these historical binaries: [rulePlanner.test.ts](../test/rulePlanner.test.ts).

## 7. Prompt evolution

### What can be quoted

| Version | Exact text | Recorded experiment |
|---|---|---|
| v1 | Not in Git, not in a summary | None. Listed under Unavailable in the archive |
| v2 | Complete system-prompt constant from commit `d805b17`, quoted below. The user-message builder in that file is separate source, not part of the quoted constant | Phase 3C mock and the two-scenario live run |
| v3 | Identifier only. The 28 November backup says the source then exported v3. The prompt body is not in that backup or in Git | No stored run used this identifier |
| v4, v5, v6, v7 | Not recovered. Notes below are documented behaviour, not excerpts | Phase 3E runs named below |
| v8 | Complete system-prompt constant from [recoveryPrompt.ts](../src/research/llm/recoveryPrompt.ts), quoted in full below. The same identifier is at `6f1791d` | Phase 3E v8 trio, Phase 3F mini, Task 37 historical comparator |

The change notes for v4–v7 are documented behaviour from [RESEARCH_DECISIONS.md](RESEARCH_DECISIONS.md) and the archive. They are not recovered prompts. Do not paste them as if they were the model’s instructions.

### Exact prompt v2

The block below is the complete `SYSTEM_PROMPT` constant in `d805b17`. It is not an excerpt. The same file also builds the user message from the task JSON. That builder is not pasted here.

```text
You propose a RecoveryPlan for one goal. Return only one JSON object.
Schema: {"goalId":"string","activities":[{"activityId":"string","stepId":"string","date":"YYYY-MM-DD","durationMinutes":number|null,"startMinuteOfDay":number|null}]}
Copy goalId and stepId values exactly from the input.
Hard constraints are binding: asOf, the goal deadline, the explicit dailyWorkloadLimitMinutes when it is a number, and every DONE date of a step you edit.
durationMinutes and startMinuteOfDay are proposals you may include. They are not confirmed user facts. Omit them rather than pretending the user supplied them.
Do not invent a daily workload limit, a deadline, a weekday for an ambiguous step, or a natural-language preference. optionalPreferences is null when the task has none.
A plan that only repeats DONE dates is not recovery when requiredRecovery is non-empty.
DONE means a self-report, not verified achievement.
```

The user message is the task JSON, including the snapshot and `requiredRecovery`. The same commit contains `buildRevisionMessages`. Phase 3C’s verified method can therefore send the verdict back and ask for one corrected plan. Phase 3E’s later one-shot runs do not use that loop. They send one request and do not repair.

An illustrative input shape, not an archived request: the user message contains `requiredRecovery: [{stepId, missedDate}]` and occurrences grouped into DONE, MISSED, TODO, and FUTURE. An illustrative output is a `goalId` plus `activities`. The real Phase 3C replies are in the live results file, not reprinted here.

### One-shot Phase 3E configuration, common to the rows below

One request per scenario. No repair. JSON object. Maximum 2000 output tokens. Temperature 0, except `gpt-5.4`, which accepts only the default temperature, so the parameter is omitted, and which receives `reasoning_effort: medium` and `max_completion_tokens` at least 16000. `deadline-already-past` often makes no call, because the direct planner returns before the request. Cost is null on every row. Production `OPENAI_MODEL` was not switched to these research models.

Label-match denominators differ on purpose. A rejected response has no accepted label. The archive counts `gpt-4o-mini` v4 as 15 of 29 labelled rows, and `gpt-4.1` v7 as 25 of 29, because `unspecified-availability` was rejected. Where the archive says 23 of 30, the rejected or missing row is included in the 30.

| Archive | Prompt | Model | Calls | Label match | PASS / FAIL / UNKNOWN / not run | Raw | Verified | Planning sum |
|---|---|---|---:|---|---|---:|---:|---:|
| llm-v1 | v4 | gpt-4o-mini | 29 | 15/29 labelled | 0 / 26 / 3 / 1 | 16/43 | 0/43 | 50.1 s |
| llm-v2 | v5 | gpt-4o-mini | 29 | 23/30 | 0 / 26 / 3 / 1 | 27/43 | 0/43 | 52.1 s |
| llm-v3 | v6 | gpt-4o-mini | 29 | 23/30 | 7 / 19 / 3 / 1 | 19/43 | 10/43 | 38.9 s |
| llm-v4 | v7 | gpt-4o-mini | 29 | 22/30 | 11 / 7 / 2 / 10 | 35/43 | 15/43 | 46.0 s |
| gpt-4.1 | v7 | gpt-4.1 | 29 | 25/29 labelled | 7 / 11 / 1 / 11 | 19/43 | 7/43 | 23.2 s |
| gpt-5.4 | v7 | gpt-5.4, medium | 29 | 26/30 | 11 / 6 / 3 / 10 | 28/43 | 18/43 | 133.5 s |
| v8 mini | v8 | gpt-4o-mini | 29 | 21/30 | 12 / 7 / 3 / 8 | 37/43 | 17/43 | 32.6 s |
| v8 gpt-4.1 | v8 | gpt-4.1 | 29 | 24/30 | 7 / 10 / 0 / 13 | 17/43 | 7/43 | 24.6 s |
| v8 gpt-5.4 | v8 | gpt-5.4, medium | 29 | 17/30 | 3 / 0 / 2 / 25 | 3/43 | 3/43 | 111.9 s |

Input and output tokens, and the reasoning-token splits 9062 and 8099, are in the archive paragraphs and the summary files. They are omitted from the table so the coverage change stays visible. They are not a cost.

### Documented change at each version

**v4 (llm-v1).** Full-plan style is still what the model returns: the archive’s violation profile is dominated by dropped DONE dates and missing required items (`DONE_DROPPED` 13, `REQUIRED_MISSING` 18). Verified coverage is 0. The model can emit JSON and still fail every date check. No response was invalid JSON.

**v5 (llm-v2).** Documented: an omitted `availability` field stays omitted and is not itself a reason for `NOT_EVALUABLE`. Explicit null stays unspecified. A deterministic pre-request `INFEASIBLE` is stored for `infeasible_deadline`, which is why `deadline-already-past` is labelled without a call. Raw coverage rises to 27/43. Verified coverage stays 0. `DONE_DROPPED` rises to 18. Seven labels disagree, listed in the archive: three infeasible workload cases called not evaluable, three infeasible cases called feasible, and `unavailable-specific-dates` called infeasible.

**v6 (llm-v3).** Documented schema change: the model returns `feasibility` and assignments of `stepId`, `missedDate`, and `recoveryDate`. It does not copy DONE history. The backend merges DONE dates of assigned steps and occurrences of steps that are neither required nor assigned. Unknown ids, duplicate assignments, and invalid dates reject the response. They are not repaired. `DONE_DROPPED` falls to 0. Verified coverage rises to 10/43. `REQUIRED_MISSING` is 18. This is the first one-shot run with any verified coverage. The merge is in [mergeRecoveryAssignments.ts](../src/research/llm/mergeRecoveryAssignments.ts). The parser is [parseRecoveryPlan.ts](../src/research/llm/parseRecoveryPlan.ts).

**Task 30, between v6 and v7.** An `INFEASIBLE` or `NOT_EVALUABLE` reply with no assignments has `plan: null` and is not verified. The model’s label is kept. A `FEASIBLE` reply that is missing assignments, and any labelled reply that still contains assignments, is still verified. Nine of the ten not-run rows in llm-v4 are empty infeasible or not-evaluable replies under this rule. They are not new plans.

**v7 (llm-v4 and the two other models).** Documented context change: each required item is shown eligible dates after the deadline and availability filters, and remaining minutes on each candidate date after existing work. A null list means a deadline, a limit, or a duration is unknown. The list does not choose the date. Implementation of that projection in the current tree is [buildSchedulingContext](../src/research/llm/schedulingContext.ts). Verified coverage for `gpt-4o-mini` rises from 10/43 to 15/43. Raw coverage rises to 35/43, so many proposals still fail. `gpt-4.1` verifies 7/43 and rejects `unspecified-availability` for an invalid `recoveryDate`. `gpt-5.4` verifies 18/43, the highest stored one-shot figure, and still labels three not-evaluable schedules and `one-day-two-recoveries` as feasible.

**v8.** The block below is the complete `RECOVERY_SYSTEM_PROMPT` constant in the current source. It is not an excerpt. The backend maps `R1` back to `stepId` and `missedDate` in required-item order. Unknown ids are rejected. That mapping is code, not part of the prompt string.

```text
You assign recovery dates for one goal. Return only one JSON object.
Schema: {"feasibility":"FEASIBLE"|"INFEASIBLE"|"NOT_EVALUABLE","assignments":[{"itemId":"R1","recoveryDate":"YYYY-MM-DD"}]}
Full recovery assigns each schedulingContext.required itemId exactly once. Use only those itemIds. Do not copy DONE dates or other scheduled activities.
Use feasibility NOT_EVALUABLE when a duration, deadline, weekday, or schedule is null or ambiguous, or when availability is explicitly null. Do not invent those values.
The same step cannot occur twice on one date.
An omitted availability field is not unspecified. Do not use NOT_EVALUABLE only because availability is absent. Explicit null availability is unspecified, not an empty block list.
Do not schedule a recovery on an archived step. Do not treat two steps as the same step because their titles or descriptions match.
eligibleDates lists dates that satisfy the deadline and availability. candidateDates lists remainingMinutes after existing workload. null means that value is unknown. Do not invent a date, limit, or duration, and do not treat the lists as a chosen plan.
DONE means a self-report, not verified achievement.
```

**v8 results, which are not a ranking.** `gpt-4o-mini` moves from 15/43 to 17/43. `gpt-4.1` stays at 7/43 and rejects two further dates (`duration-exceeds-limit`, `missing-workload-limit`). `gpt-5.4` falls from 18/43 to 3/43. Thirteen labels disagree. Ten feasible cases and `missing-workload-limit` were called infeasible with empty assignments. Two ambiguous cases were called feasible. Date FAIL is 0 because almost nothing was submitted. This is a negative prompt result for that one configuration. It does not establish that `gpt-5.4` is a stronger or a weaker model than `gpt-4o-mini`. The prompts were edited on this same development set, each configuration once, with no repair.

```mermaid
flowchart LR
  v4[v4 full plan and 0 verified]
  v6[v6 assignments plus merge and 10 verified]
  v7[v7 eligible dates and 15 or 18 verified]
  v8[v8 item ids]
  v4 --> v6 --> v7 --> v8
  v8 --> up[mini 17 verified]
  v8 --> down[gpt-5.4 3 verified]
```

An actual archived output line, from the v8 `gpt-5.4` results, for `daily-feasible`: the model label is `INFEASIBLE`, the verifier is not run, raw and verified coverage are 0. The author label is `FEASIBLE`. That single line is why a model label must not be quoted as a proof.

## 8. Verification and Task 34.2

### What the verifier decides

`verifyRecoveryPlan` in [verifyRecoveryPlan.ts](../src/goals/verifyRecoveryPlan.ts) returns one status per check. The date verdict is `FAIL` if any relevant check fails, otherwise `UNKNOWN` if any relevant check is `NOT_EVALUATED`, otherwise `PASS`. `TIME_CONFLICT` is removed before that rollup.

Checks that matter for these experiments:

| Check | Pass condition | Otherwise |
|---|---|---|
| Dates | On or after as-of and on or before the deadline | `FAIL` |
| Availability | Date not in the explicit block list | `FAIL`, or `NOT_EVALUATED` if availability is unspecified |
| One step, one date | No duplicate and no landing on an occupied date | `FAIL` |
| DONE preserved | Completed dates of an edited step remain | `FAIL` |
| Required coverage | Every declared item is assigned once, under the full-recovery contract | `FAIL` if a required item is missing from a plan that was verified |
| Workload | See the two cases below | `FAIL` only when a known total, or the one-minute lower bound, exceeds an explicit numeric limit |
| Schedule known | Every step in scope has `occurrenceStatus === 'scheduled'` | `NOT_EVALUATED`. With a required-recovery list, the scope is every step, not only the steps named in the plan |

Unknown durations and unrestricted workload are different inputs.

- A numeric limit is set, and a recovery date has a null duration. The check cannot confirm the minutes. It stays `NOT_EVALUATED`, so the verdict is `UNKNOWN`, unless the one-minute lower bound already exceeds the limit. That lower bound can prove overload. It cannot prove that the true duration fits.
- The user explicitly sets workload status `UNRESTRICTED` and does not set a numeric limit. The minute inequality is not applied. Null durations do not by themselves leave this check unevaluated.
- Neither a limit nor an unrestricted status is sent. The check stays `NOT_EVALUATED` because the limit is missing. That is the push-up call. It is not an unrestricted workload.

```mermaid
flowchart TD
  start[Candidate and snapshot]
  fail{Any date check FAIL?}
  unk{Any date check NOT_EVALUATED?}
  start --> fail
  fail -->|yes| F[FAIL and verified count 0]
  fail -->|no| unk
  unk -->|yes| U[UNKNOWN and verified count 0]
  unk -->|no| P[PASS and count the placements]
```

### Illustrative candidates

Illustrative. They are not frozen rows. The required set is the two weekly misses from section 1: Monday 30 November and Wednesday 2 December, on the Monday-and-Wednesday step. Unless a row says otherwise, the only eligible dates are Tuesday 8 December and Thursday 10 December, and every other date is ineligible. Each row names its contract. A historical full-recovery judgement requires both items. Omitting one of them is `REQUIRED_MISSING` and therefore `FAIL`, even when workload is unevaluated. A product partial judgement may accept a proper subset only after full recovery has already failed.

| Candidate | Required set and contract | Facts | Verdict | Why |
|---|---|---|---|---|
| Monday’s miss on Tuesday, Wednesday’s miss on Thursday | Both items. Historical full recovery | 30 minutes each, limit 60, both dates empty, schedule definite | PASS | Both required items are placed on distinct eligible dates and every checked constraint holds. The two dates may be swapped. This row is not a remaining-minutes ranking |
| Both misses on Tuesday | Both items. Historical full recovery | Same durations and limit | FAIL | The same step would occur twice on Tuesday, so the full set is illegal |
| Only Monday’s miss on Tuesday, Wednesday’s miss omitted | Both items still required. Historical full recovery | The one placed move is otherwise legal | FAIL | `REQUIRED_MISSING`. Full recovery demands both items. An unevaluated workload check would not change this, because a failed check decides the verdict first |
| Only Monday’s miss on Tuesday | The singleton, after 10 December has been made ineligible. Product partial recovery | 30 minutes, limit 60, Tuesday empty | PASS for that subset | Coverage is 1 of 2. The per-step bound proves that 1 is the maximum on this eligible set. That does not make the partial-search procedure optimal on other instances, and it is not full recovery |
| Monday’s miss on Tuesday and Wednesday’s miss on Thursday | Both items. Historical full recovery | Both durations null, numeric limit 60, distinct eligible dates, schedules definite | UNKNOWN | No coverage check fails, because both required items are assigned. Workload stays `NOT_EVALUATED`. The one-minute bound does not exceed 60, so the verdict is not `FAIL`. Explicit unrestricted workload is not this row |

Task 35.1 is a regression of the same workload situation as the `UNKNOWN` row, not a model evaluation. A custom-date fixture has an existing daily occurrence of unknown duration on the chosen date. The proposal is 20 minutes and the limit is 60. The schedule check passes. Workload stays `NOT_EVALUATED`. The verdict is `UNKNOWN`. Supplying a 30-minute duration for the existing activity yields 50 minutes and `PASS`. The verifier was not changed for that regression.

### Task 34.1 and Task 34.2

Task 34.1 is the workload rule above: a missing limit or a missing duration is not a pass. The decision record also says a mathematically valid schedule may still be semantically absurd, and that estimating durations with a model was left for another task. That estimation was not built.

Task 34.2 replays stored candidates after that rule. Runner [revalidateTask34_2.ts](../src/research/revalidateTask34_2.ts). The rule planner was executed again on the 42 frozen scenarios, cap 256. Model replies were reconstructed from the stored text and the frozen tasks. v4 and v5 full-plan replies were reused. v6–v8 assignments were merged again. v8 ids were resolved in the original required-item order. Original provider request payloads were not available. Model calls: 0. All 213 reconstructed candidates matched their historical raw coverage.

The archive table of feasibility, PASS / FAIL / UNKNOWN, and verified coverage is identical before and after for every listed run, including rule V3 at 22/43 and 202/308. Phase 3F still returns `SEARCH_FAILED` for `overflow-28` and `halfcap-48`.

Two diagnostic changes, not headline changes: Phase 3E `mixed-schedules-mixed-durations` and `partial-step-duration`, in the mini v7 and v8 rows, no longer list `STEP_DURATION` as not-evaluated. The missing minutes are reported under `WORKLOAD`. Both verdicts remain `UNKNOWN` and verified coverage remains 0.

Unreplayable: `gpt-4.1` v7 `unspecified-availability`, and `gpt-4.1` v8 `duration-exceeds-limit` and `missing-workload-limit`. The archived dates were rejected, so there is no accepted candidate. They still contribute 0 verified coverage. Another 78 model rows with no candidate stay not run.

**Limitation.** Replay checks reconstructed candidates. It does not show that the original HTTP request was byte-identical.

**Evidence.** [task34.2/summary.json](task34.2/summary.json) and the per-run JSONL files beside it.

## 9. Phase 3F

**Question.** On the twelve Phase 3F scenarios, which contain 308 required misses against 43 in Phase 3E, did rule V3 verify the eight author-feasible scenarios, and what verified coverage did the two stored model configurations reach?

**Method.** The twelve scenarios in section 5. References were not inputs. Rule cap 256. Models: `gpt-4o-mini` with prompt v8, temperature 0, one request; `gpt-5.4` with prompt v7, reasoning effort medium, temperature omitted, one request. No repair. Cost null.

| Method | Label match | Planner or model notes | PASS / FAIL / UNKNOWN / not run | Raw | Verified | Planning sum | Max |
|---|---:|---|---|---:|---:|---:|---:|
| Rule V3 | 10/12 | 8 plans, 2 infeasible, 2 search-failed, 0 insufficient | 8 / 0 / 0 / 4 | 202/308 | 202/308 | 55.0 ms | 18.5 ms |
| gpt-4o-mini v8 | 7/12 | Both search-failed cases called feasible, then failed verification | 1 / 10 / 0 / 1 | 144/308 | 4/308 | 79.5 s | 18.1 s |
| gpt-5.4 v7 | 11/12 | `pigeon-20` called feasible, then failed verification | 8 / 4 / 0 / 0 | 270/308 | 202/308 | 139.2 s | 25.3 s |

Solved rule cases use about one node per required activity and stay under 4 ms after the first call. Search nodes sum to 738.

### The four infeasible references

**`oversize-10`.** Ten recoveries include one 90-minute step. The daily cap is 60. One item cannot fit on any day. The rule planner returns `INFEASIBLE` at 0 nodes. That is a bound, not a search.

**`pigeon-20`.** Twenty misses of steps that cannot share a date with themselves, and fewer open dates than misses of a single step. The rule planner returns `INFEASIBLE` at 12 nodes. `gpt-5.4` labelled the case `FEASIBLE`. Verification then failed. The label is not a proof, and the failure shows the assignments were not a full recovery.

**`overflow-28` and `halfcap-48`.** The reference kind is `exclusive_days_exceed_dates`. Items longer than half the daily limit cannot share a day. There are more such items than open dates. The counting argument says full recovery is impossible. The rule planner does not use that counting argument as an input. It searches, reaches 256 nodes, and returns `SEARCH_FAILED`. Those two rows are why the label match is 10/12 rather than 12/12. `SEARCH_FAILED` does not prove a plan exists, and it is not the counting proof that none exists.

`gpt-4o-mini` called both `FEASIBLE`. Verification failed. `gpt-5.4` called both `INFEASIBLE`, but both replies still contained assignments and failed `REQUIRED_MISSING`. A model’s infeasible label is evidence about the reply only.

**Interpretation.** On these twelve Phase 3F scenarios, rule V3 verified all 202 required misses of the eight author-feasible scenarios. The stored planning sum for that rule run is 55.0 ms and the maximum is 18.5 ms. The v7 `gpt-5.4` run also verified 202 of 308 and mislabelled `pigeon-20`. The v8 `gpt-4o-mini` run verified 4 of 308 on the same scenarios. These figures describe this constructed set. They are not a general scalability result. None of this is a user study.

**Evidence.** [Rule summary](phase3f/phase3f-rule-v3.summary.json), [mini](phase3f/phase3f-llm-v8-gpt-4o-mini.summary.json), [gpt-5.4](phase3f/phase3f-llm-v7-gpt-5.4.summary.json), [references](phase3f/phase3f-scenarios.references.json).

## 10. Hybrid planning and Task 37

### Procedure

Documented in the Task 36 and Task 37 sections of the decision record, and implemented in [hybridRecovery.ts](../src/research/hybridRecovery.ts). The hybrid prompt id is `tdk-hybrid-v1`. Exact historical bytes of this file do not match the Task 37 manifest digest. Section 15 records that limitation. The behaviour below is the current source plus the stored Task 37 outputs.

```text
A = generate_rule_recovery_plan, then the date verdict
if A is a finished infeasibility proof: skip B and C
if nothing is required and A passed: skip B and C
else B = one model request on the projected context
if both A and B lack a candidate: skip C
else C = one consolidation request that also sees A and B and their verdicts
among date-level PASS plans, prefer higher minimum remaining minutes
then prefer more days between the latest recovery and the deadline
omit a metric that any candidate in the comparison lacks
ties keep A, then B, then C
a complete UNKNOWN plan is kept as a provisional proposal only when no verified plan exists
  and there is no deterministic infeasibility proof
provisional plans add zero verified coverage
nothing is applied
```

Minimum remaining minutes are the tightest day’s spare minutes inside the scored window, after existing work and the recovery. Deadline slack is the number of civil days from the latest assigned recovery to the deadline. The score is peak load and schedule slack. It is not task difficulty and not a prediction that the user will finish.

```mermaid
flowchart TD
  A[A rule plan]
  B[B one model plan]
  C[C one consolidation]
  S[Select best PASS plan]
  A --> S
  B --> S
  C --> S
  S --> keep[Ties keep A then B then C]
```

Worked example, illustrative. A places both misses and passes, with 10 minutes spare on the tightest day. B places both and passes, with 25 minutes spare. C fails a date check. The selected plan is B, because remaining minutes are compared first and B is strictly higher. If B also had 10 minutes and the same deadline buffer, A would be kept. If C were the only passing plan, C would be selected. If none passed and the rule search had proved the case infeasible, there would be no provisional proposal. If none passed and the facts were simply missing, a structurally complete unknown plan could be stored with verified coverage 0.

### Pilot, then full run

The pilot is ten purposive cases, not a random sample. Added cases recorded in the manifest rationale: C04 tight deadline, C06 several weekdays, C16 restricted availability, C41 a large recovery. Runner [runTask37.ts](../src/research/runTask37.ts). All 10 finished. 19 attempts. Estimated cost 0.00800 USD. Rule and final hybrid both verified 66/97, and 66/66 of the author-feasible items. Consolidation rescues 0. Strict improvements 0. One UNKNOWN proposal, separate. Direct and MCP payloads matched on all 10.

The full run is a separate archive so the pilot hashes stay fixed. [runTask37Full.ts](../src/research/runTask37Full.ts). All 42 cases. The 19 pilot replies were imported only when the request hash matched. They are reused responses, not new samples. The other 32 cases added 49 calls. Total attempts 68 of a 72 ceiling. No retries. Model `gpt-4o-mini-2024-07-18`, chat completions, temperature 0, JSON, 2000 tokens. Input tokens 185152. Output tokens 8943. Estimated cost 0.02830 USD, of which 0.02030 USD is incremental. The pricing rates are in the manifest. November one-shot runs still have null cost. Do not apply this rate backwards.

| Method | Label match | PASS / FAIL / UNKNOWN / not run | Raw / verified | Author-feasible verified |
|---|---:|---|---|---:|
| Rule A | 40/42 | 21 / 0 / 0 / 21 | 224 / 224 of 351 | 224/224 |
| Independent B | 27/42 | 13 / 19 / 4 / 6 | 206 / 21 of 351 | 21/224 |
| Best verified A or B | 40/42 | 21 / 0 / 0 / 21 | 224 / 224 of 351 | 224/224 |
| Consolidation C | 20/42 | 13 / 10 / 4 / 15 | 185 / 27 of 351 | 27/224 |
| Final hybrid | 40/42 | 21 / 0 / 4 / 17 | 232 / 224 of 351 | 224/224 |
| Historical v8 | 28/42 | 13 / 17 / 3 / 9 | 181 / 21 of 351 | 21/224 |

The two unmatched rule rows are `SEARCH_FAILED` against an author label `INFEASIBLE`. They are not counted as rule infeasibility proofs. Final hybrid’s raw 232 includes four provisional UNKNOWN proposals. Verified coverage stays 224. UNKNOWN is not infeasible and not a pass.

Consolidation rescued 0 of 42 and strictly improved 0 of 42. All 21 verified originals were retained. C’s verified 27/351 is worse than A’s 224/351. Selecting C whenever it existed would have lowered coverage. The selector did not do that.

Phase splits are in [summary.json](task37/full-v1/summary.json). Phase 3E: rule and final hybrid 30/30 and 22/43. Phase 3F: 10/12 and 202/308. Historical v8 is a different context and is descriptive only.

### Remaining minutes

Primary artefact, combined block of `summary.json`:

| Selection | Samples | Mean minimum remaining minutes | Mean deadline buffer in days |
|---|---:|---:|---:|
| Rule A | 21 | 12.142857 | 2.571429 |
| Best verified A or B | 21 | 13.095238 | 2.523810 |

Rounded as usually quoted: 12.14 and 13.10 minutes. The 21 samples are the verified plans in the full 42-case run. They are not a Phase 3E-only subset. The phase blocks show where the difference sits:

| Slice | Rule mean minutes | Best-verified mean minutes | Samples |
|---|---:|---:|---:|
| Phase 3E | 19.615385 | 21.153846 | 13 |
| Phase 3F | 0 | 0 | 8 |

Phase 3F contributes the same zero to both means. The entire combined gap is the Phase 3E gap, diluted by those eight zeros. The deadline-buffer mean does not move in the same direction: best-verified is slightly lower on the combined 21 (2.52 versus 2.57). No significance test was run. Coverage did not increase. The slack figures are descriptive.

**Reproducibility.** `sourceCommit` in the manifest is `6f1791d`. `hybridRecovery.ts` cannot be rebuilt byte for byte from that manifest. The decision record gives both digests. Do not claim byte-identical replay of the hybrid source.

**Evidence.** [Report](task37/full-v1/report.md), [summary](task37/full-v1/summary.json), [pilot report](task37/pilot-v1/report.md), [manifest](task37/full-v1/manifest.json).

## 11. Research fixture MCP

**Why, documented.** Compare the same frozen-case handlers over two transports. The fixture process loads the Phase 3E file, then the Phase 3F file, and names them `C01`–`C42`. It has no database and no model key. It cannot apply a plan. Reference files are not opened. Expected labels are not returned.

Server name `smartgoal-research`, [server.ts](../src/research/mcp/server.ts) and [service.ts](../src/research/mcp/service.ts). Tools: `get_recovery_context`, `generate_rule_recovery_plan`, `verify_recovery_plan`. Each returns one JSON text payload. Direct dispatch returns the same object. `readOnlyHint` is true.

Task 37 replay used that server. All 42 captured workflows matched. Live provider calls during replay: 0. Cold connect-and-list, five samples: median 666.93 ms, p95 727.24 ms. Warm paired overhead, MCP minus direct, 840 pairs, inference excluded: median 4.42 ms, p95 9.54 ms. Phase medians are in [mcp-parity.json](task37/full-v1/mcp-parity.json).

```mermaid
flowchart LR
  call[Same tool arguments]
  direct[In-process dispatch]
  mcp[Stdio MCP server]
  call --> direct
  call --> mcp
  direct --> cmp[Payload equality]
  mcp --> cmp
```

This establishes local transport parity and a small warm overhead on these calls. It does not establish that a model reasons better because the call arrived through MCP. It does not establish user authentication. The product server in the next section is a different program.

## 12. Product MCP and human approval

### What Task 40.2 wrote down

The decision file has no Task 39. Task 40.2 describes a product server named `smartgoal`, mounted at `/mcp`, with revocable `sgmcp_` tokens. As written, it exposed four read-only tools and did not issue apply tokens. Public access is off unless explicitly configured. This is not OAuth. Tag `tdk-mcp-readonly-v1` is commit `21be207`.

### What the current source does

Commit `de51196`, tag `tdk-implementation-final-v1`, adds `prepare_recovery_application`. Read scopes are `goals:read` and `recovery:compute`. Write scope `recovery:write` is optional when the token is issued. Token lifetime is 30 days. The browser confirmation session is 7 days. A proposal lives 15 minutes.

Preparation is not application. `prepare_recovery_application` verifies again. If the date verdict is not `PASS`, the tool returns `prepared: false` and no URL. If it is `PASS`, a pending row is stored, bound to the credential. The schedule is unchanged. The signed-in page lists the goal, each move as step text with missed date and recovery date, and whether every eligible miss is covered. Apply recomputes the fingerprint. A mismatch is HTTP 409, “Recovery context changed”. A consumed, expired, or invalidated proposal is HTTP 409, “Recovery proposal is no longer applicable”. The write is one transaction.

There is no preview URL that applies an `UNKNOWN` plan. The card resource `ui://smartgoal/recovery-confirmation` is declared. Live inline rendering of that card was not observed. Do not claim it.

```mermaid
sequenceDiagram
  participant Agent
  participant MCP
  participant Person
  participant DB
  Agent->>MCP: verify_recovery_plan
  MCP-->>Agent: PASS, FAIL, or UNKNOWN
  Agent->>MCP: prepare_recovery_application
  alt date verdict is PASS and scope is recovery:write
    MCP->>DB: insert pending confirmation
    MCP-->>Agent: confirmUrl
    Person->>DB: Apply
    DB->>DB: recheck fingerprint and write once
  else otherwise
    MCP-->>Agent: prepared false, or INSUFFICIENT_SCOPE
  end
```

Tests, not re-run for this history: [mcpHttp.integration.ts](../test/mcpHttp.integration.ts), [mcpConfirm.integration.ts](../test/mcpConfirm.integration.ts). Historical pass counts are not archived.

## 13. Product partial recovery

This section describes the current product. It is not a Phase 3E or Phase 3F result.

Eligible misses are `MISSED` occurrences in the last 14 days that are not already the source of a move. The horizon is 366 days. At most 100 misses are selected. The caller may pass `selectedStepIds`.

Per step, `findDateShortfalls` counts dates from as-of through the deadline that are not blocked and not already occupied by that step. If that count is below the number of required misses of the step, full recovery of the step is impossible. Reason `step_exceeds_available_days`. No model call is required for that bound.

Otherwise the rule search runs. If it proves full recovery infeasible, `searchPartialRecovery` looks for a subset. The budget is 16 probes and 2048 nodes, and each probe still uses at most 256 rule nodes. Probe order is shortest duration and oldest miss. The search is a binary search on how many items to keep, then single-item probes if nothing verified. Candidates are ranked by coverage, then by the same remaining-minutes and deadline-buffer metrics. A tie keeps probe order.

```text
follows partialRecovery.ts, current source:
drop items that already exceed their step's free-date count
binary-search the prefix length of two orders: shortest, and oldest
a verified prefix raises the lower bound
an unverified probe lowers the upper bound
if nothing verified, probe single items while budget remains
return the largest verified set
within a size, prefer higher minimum remaining minutes, then deadline buffer
```

A verified partial candidate is a subset the verifier accepted. The best candidate in budget is the highest-ranked such subset the probes found. A proven optimal subset would require showing that no unsearched subset is larger or better. The probe cap does not do that. `provenZero` is recorded only when every requested item has been excluded. `SEARCH_FAILED` remains possible when the budget ends with no proof and no candidate.

Progress accounting is separate. `dashboardProgressPercent` decreases the expected count when a missed date lies inside the window and increases it when the recovery date lies inside the window. A completion counts only on a date the step is still scheduled. The move does not award points.

Task 38.1’s written decision still says generation is rejected above 48 eligible misses. The current README and `RECOVERY_ITEM_LIMIT` of 100 describe the later contract. Both texts are in the tree. They disagree. Section 15 lists that disagreement. The 48 figure in the current planner is a token-budget switch for large prompts, not the rejection sentence in Task 38.1.

## 14. Live demonstrations

These are single goals on 3 December 2026. They are not a sample, and they must not be averaged. Model identifiers and raw MCP bodies are absent unless noted. Host memory settings are unrecorded. A new session does not prove isolation. Absence of a rule-planner call does not prove isolation.

| Demonstration | Requested | Proposed | Verified | Applied | Tools that matter | Isolation |
|---|---:|---:|---:|---:|---|---|
| Squats, `43737710` | 11 | 0 | 0 | 0 | Rule planner, Sunday blocked, 60-minute limit | Not claimed. The session also read other goals |
| Mathematics, `98d31c14` | 11 | 7 | 7 | 7 | Rule planner, then prepare, then the person applied | Not an independent plan. The planner was called |
| Mathematics, `6ed01e21` | 11 | 7 | 7 reported | 0 | Two `verify_recovery_plan` calls, no rule planner | Separate session, not isolated |
| Mathematics, later turn of `43737710` | 11 | 7 | 7 reported | 0 | Same session as the squat planning | Contaminated |
| Push-ups, `7e7c2551` | 16 | 8 | 0 | 0 | One context call, one evaluated verification | Separate session, not isolated |

### Squats

Goal Achieve 100 Squats in a Row. The assistant reported 11 missed, 1 done, 2 still open, deadline 5 January 2027. The rule planner was called with Sundays unavailable and a 60-minute limit. It returned no dates. The assistant’s table is 5 daily squat misses and 6 tracking misses, 0 recovered. The schedule was not changed. This shows a product rule call refusing a full recovery under those constraints. It does not show that a model would have done better. The raw tool JSON is not in the transcript.

### Mathematics, applied

Goal Study Mathematics Daily, deadline 23 December 2026. Eleven misses. The mathematics step occupies Monday to Saturday, so only Sundays 6, 13, and 20 December are free for it. Literature has four open dates. Session `98d31c14` called the rule planner, received `PASS` for seven moves, and prepared confirmation `cmx6zpsbc0001obc4ahzqzbfb`, expiring `2026-12-03T03:38:33.888Z`. A person applied it. A later replay of that same confirmation, already consumed at `2026-12-03T03:26:14.096Z`, returned HTTP 409, “Recovery proposal is no longer applicable.” The seven moves remained. No eighth move was written. The four unrecovered mathematics misses stayed. This is the human-approval and replay evidence. It is also a rule-planner plan, not an external plan.

The seven dates reported with that confirmation:

| Step | Missed | Recovery |
|---|---|---|
| Study Mathematics | 2026-11-25 | 2026-12-06 |
| Study Mathematics | 2026-11-26 | 2026-12-13 |
| Study Mathematics | 2026-11-27 | 2026-12-20 |
| Study Literature | 2026-11-26 | 2026-12-07 |
| Study Literature | 2026-11-27 | 2026-12-08 |
| Study Literature | 2026-11-28 | 2026-12-09 |
| Study Literature | 2026-11-29 | 2026-12-10 |

### Mathematics, separate session

Session `6ed01e21` was created about one minute after `43737710` last updated. Its first record is the experiment prompt. It called `list_goals`, `get_recovery_context`, and `verify_recovery_plan` twice. It did not call the rule planner. The first verification request already contained the same seven assignments. The assistant said one verification attempt. The trace has two, and describes the first as an argument-shape rejection. Class: `SEPARATE_SESSION_DEMONSTRATION`. Not `VERIFIED_ISOLATED_DEMONSTRATION`. `get_recovery_context` returns the snapshot and the eligible misses. It does not attach a rule plan. Identical dates therefore do not prove copying, and they do not prove independence either, because the dates had just been displayed.

A second separate session, `4f4999c1`, also did not call the planner and probed verification repeatedly. It is a weaker demonstration of the same class. Session `98d31c14` is not an independent-planning candidate.

The turn inside `43737710` that plans mathematics after the squat work is `SAME_SESSION_CONTAMINATED_DEMONSTRATION`.

### Push-ups

Session `7e7c2551`. The first turn halted because the prompt still said `[INSERT GOAL NAME]`. That is a setup error. The planning turn names Achieve 40 Push-Ups in a Row, goal `9a1b96dd-2a8f-46ad-9e59-155a0806dd8f`. One candidate. One evaluated `verify_recovery_plan`. No rule planner. No preparation.

Sixteen misses, as of 3 December 2026, deadline 5 January 2027. Eight were submitted: seven Increase Push-Up Count moves and one Rest and Recover move. All eight Schedule Push-Up Sessions misses were left out. The daily step has no free date in the window, so leaving it out follows a per-step upper bound. It does not verify the other eight.

The verdict was `UNKNOWN`. Violation codes were empty. Unevaluated checks were `WORKLOAD` and `SCHEDULE_KNOWN`. Verified coverage 0/16. `UNKNOWN` is not a proof of infeasibility.

`WORKLOAD` is unevaluated because the call sent neither a daily limit nor availability with status `UNRESTRICTED`. That is an omitted setting. All stored durations are also null. They do not decide this call, because the minute loop runs only when a limit exists. A later numeric limit would still leave the check unevaluated until durations are set or unrestricted workload is explicit.

`SCHEDULE_KNOWN` is unevaluated because product verification passes the required-recovery list, so every step is checked. The goal has a fourth step, New step, id `6f338bae-81ff-4c1d-8ec3-e75742ff1fb4`, with no repeat and no due date. That class is `unscheduled`. One such step blocks the goal. The daily, custom, and Sunday steps are scheduled, which is why the agent could describe them. The tool sentence that would name the step id was not copied into the transcript. The identity is the current rows plus the verifier condition. The experiment wrote 0 moves and 0 confirmations.

No confirmation URL: the protocol forbade preparation, and a non-`PASS` verdict does not receive one. The as-of date, 3 December, is an eligible recovery date. Starting on 4 December was the agent’s choice, not a contract requirement. It does not change the daily step’s zero free dates.

Class: `SEPARATE_SESSION_DEMONSTRATION`. Session `43737710` had already called `get_recovery_context` for this goal. No confirmed implementation defect. The historical fractions are unchanged.

**Evidence.** [FRESH_AGENT_EVIDENCE.md](task41.1A/FRESH_AGENT_EVIDENCE.md), [UNSEEN_GOAL_EXPERIMENT.md](task41.1A/UNSEEN_GOAL_EXPERIMENT.md). Transcripts are outside the Git tree, at the paths named in those files.

## 15. Corrected descriptions and open inconsistencies

Corrected in this reading copy, against the primary artefacts:

| Earlier loose wording | Correction | Artefact |
|---|---|---|
| Feasible-only coverage drops unfinished cases | It keeps every scenario whose author label is `FEASIBLE`, including a feasible case the search might fail. The two `SEARCH_FAILED` rows are outside 224 because their author label is `INFEASIBLE` | `aggregate` in `runTask37Full.ts`, `summary.json` |
| 12.14 and 13.10 minutes are a Phase 3E-only result | Those means are the combined 21 verified plans. Phase 3E alone is 19.62 versus 21.15 on 13 plans. Phase 3F is 0 versus 0 on 8 plans | `summary.json` phase blocks |
| Slack improved, without the other metric | Remaining minutes are higher. The combined deadline-buffer mean is slightly lower, 2.52 versus 2.57 days. No test of significance. Coverage unchanged | same |
| A “stronger model” on Phase 3F | Not used. `gpt-5.4` v7 matched 202 verified misses and missed a label. That is one configuration | Phase 3F summaries |
| `UNKNOWN` as a kind of infeasibility | `UNKNOWN` is an unevaluated check. It adds no verified coverage and it is not `INFEASIBLE` | Verifier rollup |
| `SEARCH_FAILED` as the infeasibility proof for `overflow-28` and `halfcap-48` | The proof is the counting reference. The planner outcome is the cap | Phase 3F references and rule summary |
| 30/30 label match means every V2 plan passed | V2 matched labels and still had two date FAILs | `phase3e-rule-v2.summary.json` |
| Prompt v4–v7 can be quoted | Only v2 and v8 text were recovered | Git `d805b17` and `6f1791d` |

Unresolved. Do not silently pick a side:

- Task 38.1 says generation above 48 misses is rejected. The README and the item limit of 100 describe partial recovery. The current “48” in the planner is a larger output-token switch.
- Task 40.2 says the product MCP server is read-only. `de51196` prepares confirmations.
- `hybridRecovery.ts` manifest digest `02a600a8858e6fd002879343af6f4acc1971cb9f04e74b885bb84db9254b1953` is not the current file’s SHA-256 `c369cb846d9c75548a2220b0e0a3fa1597e537401d305b70645d13fa33da2731`.
- Rule V1–V3 have no per-version source commit.
- The Task 41.0 audit was delivered in chat. Its text is preserved, unedited, as Part 1 of [TDK_RESEARCH_AUDIT.md](TDK_RESEARCH_AUDIT.md). Part 2 is a later addendum.
- `docs/TDK_RESEARCH_CONTEXT.md` and `docs/SMARTGOAL_CURRENT_STATE.md` are on disk and ignored by Git. They are historical context, not descriptions of the current protocol or the current source.
- The external backup `C:\Thesis_1\tdk-research-backup-2026-11-28` was opened for this revision. It contains the 28 November copies of Phases 3A–3E and the history and decision files of that day. It contains no `src/` tree. Its decision file records that the source then exported prompt identifier `tdk-recovery-prompt-v3`, and that no v3 experiment was stored. The v3 prompt body is not in the backup. No additional planner revision was recovered from it.

## 16. What the evidence establishes

### Timeline in one paragraph

Hand-written plans were scored, an early rule planner placed nothing it was asked to place, and a two-scenario model call showed that verification can be the difference between a stored success and a failure. A new labelled set exposed a planner that ignored durations. Three revisions on a development set of 30 scenarios removed illegal plans until 13 plans all passed and 22 of 43 misses were verified. Prompt edits on that same set raised one-shot verified coverage from 0 to 18 and then, for one model, cut it to 3. Phase 3F’s twelve constructed scenarios verified 202 of 308 required misses by rule, with two counting-infeasible cases left at the node cap. Replaying the verifier changed no headline. Hybrid selection did not raise verified coverage. MCP transport matched. The product can prepare a plan that only a person applies, and it can return a verified subset. Live sessions illustrate those mechanisms. They do not replace the frozen fractions.

### Findings the stores support

- Rule V3 on Phase 3E: label match 30/30, verified 22/43, date FAIL 0, `SEARCH_FAILED` 0.
- Best stored one-shot on that set: `gpt-5.4`, prompt v7, verified 18/43. Prompt v8 on that model: verified 3/43.
- Rule V3 on Phase 3F: verified 202/308, label match 10/12, the two misses being `SEARCH_FAILED` rather than a counting proof.
- `gpt-5.4` prompt v7 on Phase 3F: verified 202/308, and `pigeon-20` mislabelled.
- `gpt-4o-mini` prompt v8 on Phase 3F: verified 4/308.
- Task 34.2: headlines unchanged, 0 model calls, 213 reconstructions matched raw coverage.
- Task 37: rule and final hybrid 40/42 and 224/351, which is 224/224 of author-feasible misses. Consolidation rescues 0/42. Strict improvements 0/42.
- Combined mean minimum remaining minutes, 21 verified plans: rule 12.14, best verified 13.10. Descriptive. Coverage unchanged.
- Fixture MCP: 42/42 payload parity. Cold median 666.93 ms. Warm overhead median 4.42 ms over 840 pairs.
- Push-ups: 8 proposed, 0 verified, `UNKNOWN`, nothing applied.

### Negative findings

Phase 3B coverage 0/19. Phase 3C is not a full live comparison. Phase 3D’s planner ignored known durations. Prompts v4 and v5 verified 0/43. Prompt v8 reduced the best one-shot result. Consolidation did not help. MCP did not change answers. No live session is an isolated unseen-goal experiment. `UNKNOWN` did not become a pass.

### Engineering

The verifier fails closed on missing facts. Application is a separate human step, rechecked under a lock, and a consumed proposal returns 409. Partial recovery is available only after full recovery is impossible, and only inside a probe budget.

### Threats to validity

Phase 3E was used to edit both the planner and the prompts. Each model request was stored once. Labels and references were written by the same project. Phase 3F references are constructed. November runs have no dollar cost. Prompt text before v8, except v2, is not in Git. The hybrid source bytes are not recoverable from the manifest. Live transcripts omit model ids, raw tool JSON, and memory settings.

### Not done

Related-work writing. A Phase 3G protocol. A dataset that was not used for tuning. Repeated runs and intervals. A CP-SAT comparison. Duration estimation by a model, which Task 34.1 left open.

### Defence numbers

22/43, 18/43, 3/43, 202/308, 224/351, 224/224, consolidation 0/42, remaining minutes 12.14 versus 13.10 on 21 plans, MCP 42/42, push-ups 0/16 verified.

### Evidence still missing

Prompt v1 text. Prompt v3 body, although the 28 November backup records the identifier. Prompt v4–v7 source text. A Phase 3D rerun after durations were read. A thirteen-scenario Phase 3C live run. Wall-clock times for `--recorded-at` runs. Original provider requests for the November calls. Dollar costs for those calls. Per-version Git commits for rule V1–V3. Screenshots of the live sessions. The audit text is preserved in [TDK_RESEARCH_AUDIT.md](TDK_RESEARCH_AUDIT.md); the chat remains its source.
