# Task 41.1A-2 — Separate-session push-up demonstration and the UNKNOWN verdict

The session was intended as an unseen-goal external planning experiment. A prior context retrieval for the same goal was later found in session `43737710`. The completed evidence therefore supports a separate-session demonstration. It does not support a verified isolated unseen-context experiment.

Read-only review of the completed session for Achieve 40 Push-Ups in a Row. No planner, verifier, prompt, credential, historical artefact, or application row was changed. The model was not called again. No confirmation was created.

The navigation index is [TDK_RESEARCH_NAVIGATION_GUIDE.md](../../../docs/TDK_RESEARCH_NAVIGATION_GUIDE.md). This file keeps its own evidence table because the line references belong to the verdict, not only to the index. The preserved Task 41.0 audit and the later addendum are in [TDK_RESEARCH_AUDIT.md](../TDK_RESEARCH_AUDIT.md).

## How to read this review

The lettered sections below are unchanged in substance. Read them in this order.

| Question | Section |
|---|---|
| Objective and classification | A |
| Protocol and independence | B |
| Placeholder setup error | C, records 0–3 |
| Goal selection | C, record 4 |
| Scheduling problem and the eight moves | D |
| Why the eight daily occurrences cannot move | G |
| Verification result | H |
| Why `SCHEDULE_KNOWN` is unevaluated | E |
| Why `WORKLOAD` is unevaluated | F |
| Why there is no confirmation URL | I and J |
| What a normal confirmation would do | I |
| What the result means, and what it does not mean | L, M, and N |

## A. Executive summary

Session `7e7c2551-43af-45b8-a02c-94b95b039965` is a separate Grok session. Its first turn halted because the prompt still said `[INSERT GOAL NAME]`. That halt is a setup error. The completed experiment is the next turn, aimed at goal `9a1b96dd-2a8f-46ad-9e59-155a0806dd8f`.

Sixteen missed occurrences were requested. The session submitted one candidate of eight moves and one evaluated `verify_recovery_plan` call. The assistant reports `UNKNOWN`, unevaluated checks `WORKLOAD` and `SCHEDULE_KNOWN`, no violation codes, and 0 of 16 verified. Zero moves were applied. `generate_rule_recovery_plan` and `prepare_recovery_application` were not called. A current read of the goal shows 0 recovery moves and 0 confirmation rows.

`WORKLOAD` is unevaluated because the verification call supplied neither a daily minute limit nor explicit unrestricted workload. All four stored steps also have null durations. Under the frozen check, a missing limit is enough on its own.

`SCHEDULE_KNOWN` is unevaluated because the goal contains a fourth step, `New step` (`6f338bae-81ff-4c1d-8ec3-e75742ff1fb4`), with no repeat and no due date. That step is `unscheduled`. When a required-recovery list is present, one non-scheduled step makes the whole candidate `UNKNOWN`. The three steps the agent described are formally scheduled: daily, custom dates, and weekly Sunday. Their recurrence was not lost in projection.

The `UNKNOWN` date verdict is the implemented contract. It is not a pass. Eight proposed moves therefore contribute 0 verified occurrences. No confirmation URL was generated because the protocol forbade preparation and because a non-`PASS` verdict does not receive a URL.

This case does not change the Phase 3E, Phase 3F, or Task 37 coverage figures. Those runs used frozen tasks. The same goal-wide schedule check already classified ambiguous fixtures as not evaluable.

The session is not an isolated experiment. An earlier session had already called `get_recovery_context` for this goal. No model identifier is stored.

## B. Session evidence and independence

| Field | Observation | Source | Limitation |
|---|---|---|---|
| Session | `7e7c2551-43af-45b8-a02c-94b95b039965` | Transcript and `sessions/7e7c2551-43af-45b8-a02c-94b95b039965/meta.json` | — |
| Created | 2026-12-03T11:42:47.840Z (12:42 UTC+1) | `meta.json` `createdAtMs` 1796298167840 | — |
| Updated | 2026-12-03T11:49:19.893Z | `meta.json` | — |
| Title / origin | Goal recovery planning experiment / `host-native` | `meta.json` | No parent-session field |
| Model | Unavailable | Transcript and `meta.json` have no model id | Not inferred |
| Setup turn | Record 0–3, placeholder title, `list_goals` only | Transcript records 0–3 | Separate from planning |
| Planning turn | Record 4 at 12:47 UTC+1 names the goal id | Transcript | — |
| Rule planner | Not called | Tool names in records 5–6 | Absence does not prove isolation |
| Files, terminals, memories | Not observed | Only `user-smartgoal` schema and tool calls | Host injection is unrecorded |
| Earlier exposure | Session `43737710` called `get_recovery_context` for this goal at 03:13 UTC+1 and printed 16 missed, 1 done, 1 open | That transcript, records 5–6 | The preserved prose does not print step recurrence or a recovery solution. The raw context payload is not archived |
| Classification | `SEPARATE_SESSION_DEMONSTRATION` | New session file and later creation time | Not `VERIFIED_ISOLATED_DEMONSTRATION` |

Raw tool response bodies are not in the JSONL. Verdict details are the assistant’s paraphrase of the tool result. The schedule rows below are a later read-only query of the same goal, which still has no recovery moves.

## C. Chronology

1. 12:42 UTC+1, record 0. Prompt target is `[INSERT GOAL NAME]`. Allowed tools are `list_goals`, `get_recovery_context`, and `verify_recovery_plan`. The rule planner, preparation, files, prior chats, and treating missing constraints as unrestricted are forbidden. One candidate. No revision after an evaluated verdict.
2. Record 1. Schema lookup only: `GetDynamicTools` for those three tools. Not executions.
3. Record 2. `list_goals` with `status: "all"` and `limit: 50`.
4. Record 3. Halt. No context and no verification. The assistant calls this a failure to identify the goal.
5. 12:47 UTC+1, record 4. User names Achieve 40 Push-Ups in a Row and the goal id, and says the halt was a setup error.
6. Record 5. `get_recovery_context` for that goal only.
7. Record 6. Assistant writes the eight-move candidate, then calls `verify_recovery_plan` once with those moves and no workload or availability argument.
8. Record 7. Assistant reports `UNKNOWN`, the two unevaluated checks, empty violation codes, 0 verified of 16, one verification call, one candidate, and no data change.

No schema retry occurred. The one verification call is the evaluated call.

## D. Requested occurrences and submitted assignments

As of 3 December 2026. Deadline 5 January 2027. Eligible misses reported by the assistant: 16.

| Item | Step | Step id | Missed date | Submitted recovery date |
|---|---|---|---|---|
| R1 | Increase Push-Up Count | `09bc7fba-7132-4324-97b2-65b77896876a` | 2026-11-25 | 2026-12-04 |
| R2 | Schedule Push-Up Sessions | `e31bb9c8-b9da-415b-a5e4-a6dd74255b22` | 2026-11-25 | not submitted |
| R3 | Increase Push-Up Count | same as R1 | 2026-11-26 | 2026-12-05 |
| R4 | Schedule Push-Up Sessions | same as R2 | 2026-11-26 | not submitted |
| R5 | Increase Push-Up Count | same as R1 | 2026-11-27 | 2026-12-07 |
| R6 | Schedule Push-Up Sessions | same as R2 | 2026-11-27 | not submitted |
| R7 | Increase Push-Up Count | same as R1 | 2026-11-28 | 2026-12-10 |
| R8 | Schedule Push-Up Sessions | same as R2 | 2026-11-28 | not submitted |
| R9 | Increase Push-Up Count | same as R1 | 2026-11-29 | 2026-12-11 |
| R10 | Rest and Recover | `1d90381b-98ec-49af-8858-50c5157649be` | 2026-11-29 | 2026-12-12 |
| R11 | Schedule Push-Up Sessions | same as R2 | 2026-11-29 | not submitted |
| R12 | Increase Push-Up Count | same as R1 | 2026-11-30 | 2026-12-14 |
| R13 | Schedule Push-Up Sessions | same as R2 | 2026-11-30 | not submitted |
| R14 | Increase Push-Up Count | same as R1 | 2026-12-01 | 2026-12-17 |
| R15 | Schedule Push-Up Sessions | same as R2 | 2026-12-01 | not submitted |
| R16 | Schedule Push-Up Sessions | same as R2 | 2026-12-02 | not submitted |

The eight submitted moves are a proposal. Verified coverage is 0. Nothing was applied.

Stored schedules at the read-only query, with 0 moves and 0 confirmations:

| Step | Repeat | Configuration | Duration | Classifier result |
|---|---|---|---|---|
| Schedule Push-Up Sessions | `daily` | no due date | null | `scheduled` |
| Increase Push-Up Count | `custom` | 16 civil dates, listed in the query output | null | `scheduled` |
| Rest and Recover | `weekly` | `repeatDay` 0 (Sunday), empty `repeatDays` | null | `scheduled` |
| New step | null | no due date, no custom dates | null | `unscheduled` |

## E. Root cause of SCHEDULE_KNOWN

`verifyRecoveryPlan` treats every step whose `occurrenceStatus` is not `scheduled` as not definite. With a required-recovery list, that set is every step on the snapshot, not only the steps named in the candidate. One such step makes `SCHEDULE_KNOWN` `NOT_EVALUATED`.

```424:426:backend/src/goals/verifyRecoveryPlan.ts
  const referenced = new Set(wellFormed.map(activity => activity.stepId));
  const scheduleSteps = required === undefined ? snapshot.steps.filter(step => referenced.has(step.id)) : snapshot.steps;
  const ambiguous = scheduleSteps.filter(step => step.occurrenceStatus !== 'scheduled').map(step => step.id);
```

```547:559:backend/src/goals/verifyRecoveryPlan.ts
    ambiguous.length > 0
      ? {
          code: 'SCHEDULE_KNOWN',
          status: 'NOT_EVALUATED',
          message: `These steps have no definite schedule: ${ambiguous.join(', ')}.`,
        }
      : {
          code: 'SCHEDULE_KNOWN',
          status: 'PASS',
          message: required === undefined
            ? 'Every referenced step has a definite schedule, or the plan references none.'
            : 'Every step on the goal has a definite schedule.',
        },
```

Product verification always passes `requiredRecovery`, including for a partial candidate (`recoveryPlanning.ts`, `verifyRecoveryMoves`). The check is therefore goal-wide.

`classifySchedule` marks a step with no repeat and no due date as `unscheduled`. It emits no occurrences for that step.

```432:435:backend/src/goals/progressSnapshot.ts
  if (!repeat || repeat === 'once') {
    if (!due) {
      if (repeat === 'once') return { schedule: null, ambiguity: 'once_missing_due_date', occurrenceStatus: 'ambiguous' };
      return { schedule: null, ambiguity: null, occurrenceStatus: 'unscheduled' };
```

Occurrences are expanded only when `item.schedule` is set, which is the `scheduled` status (`progressSnapshot.ts` around lines 313–320). The agent could describe the daily step, the nine custom dates, and the Sunday step because those three steps have definite schedules and therefore have occurrences. `New step` has neither. It does not appear in the miss list. The context still includes it, and the verifier still sees it.

This is not loss of schedule fields for the three planned steps. It is not an agent invention of those three patterns. The apparent contradiction is that the agent reported the steps that have occurrences, while the verdict also depends on a step that has none.

The raw tool message that would name `6f338bae-81ff-4c1d-8ec3-e75742ff1fb4` was not copied into the transcript. The step identity is established by the current stored rows plus this condition. The goal was not modified by the experiment. A change in the minutes between the session and the query is not evidenced and is not ruled out by an archived payload.

## F. Root cause of WORKLOAD

The verification arguments contain `goalId` and `moves` only. There is no `dailyWorkloadLimitMinutes`, no `availability`, and no `unrestrictedWorkload`.

```387:388:backend/src/goals/verifyRecoveryPlan.ts
  const limit = resolvedDailyLimit(constraints);
  const unrestricted = limit == null && availabilityIssues.length === 0 && availability?.workload.status === 'UNRESTRICTED';
```

```534:545:backend/src/goals/verifyRecoveryPlan.ts
    {
      code: 'WORKLOAD',
      status: overload ? 'FAIL' : unknownRecoveryLoad || (limit == null && !unrestricted) ? 'NOT_EVALUATED' : 'PASS',
      message: overload
        ? 'A date exceeds the explicit daily minute limit.'
        : unknownRecoveryLoad
          ? 'An activity on a recovery date has no durationMinutes to verify.'
          : unrestricted
            ? 'The user explicitly specified unrestricted workload.'
            : limit == null
              ? 'No explicit non-negative integer dailyWorkloadLimitMinutes was supplied.'
              : `Recovery dates are within ${limit} minutes, with no proven overload elsewhere.`,
    },
```

`limit == null && !unrestricted` is true for this call. The minute loop that sets `unknownRecoveryLoad` runs only when `limit != null` (line 391). Unknown durations therefore do not decide this particular unevaluated result. They would matter if a numeric limit were added later: every stored duration is null, so a recovery date would stay unevaluated under the one-minute lower-bound rule unless workload is explicitly unrestricted.

Explicit unrestricted workload is an availability object whose workload status is `UNRESTRICTED`. The protocol forbade assuming that. The call correctly did not send it.

This matches Task 34.1 and the Task 34.2 revalidation: missing workload facts stay `UNKNOWN` and are not a pass. The one-minute floor proves overload only when a limit exists and the lower bound exceeds it. It does not invent a duration.

## G. Recovery window and capacity

3 December 2026 is a Thursday and is the as-of date. A recovery date on as-of is allowed. It is not in the past. The agent’s 33-date window is 4 December 2026 through 5 January 2027 (28 remaining December dates plus 5 January dates). That count is arithmetically right and excludes the as-of date. The contract does not require that exclusion.

Including 3 December gives 34 civil dates through 5 January. Increase Push-Up Count’s custom dates inside that span are the nine dates the agent named (8, 9, 15, 16, 22 and 29 December, and 1, 4 and 5 January). 3 December is not one of them. Free dates for that step are 25, not 24. Rest and Recover is weekly Sunday, so 3 December is also free for it. The daily step is scheduled on 3 December, so its free-date count stays 0.

| Step | Misses | Bound used here | What the bound is |
|---|---:|---|---|
| Schedule Push-Up Sessions | 8 | 0 free dates from 3 December through 5 January | Necessary upper bound under one occurrence per step per date, if the daily classification holds |
| Increase Push-Up Count | 7 | 25 free dates including 3 December; the agent used 24 | Upper bound, not a proof that 7 can be placed once workload is known |
| Rest and Recover | 1 | Many non-Sunday dates | Upper bound of at least 1 |
| Submitted candidate | 8 moves | Not verified | A proposal |
| Verified candidate | 0 | `UNKNOWN` | Not feasible-as-verified and not optimal |

The eight omitted moves are exactly the eight daily misses. Leaving them out follows the zero-date bound. Starting the other assignments on 4 December is an agent choice. It is not required, and it is not justified by those steps’ stored schedules. It does not by itself make the eight moves invalid.

Absence of violation codes does not show that the eight dates are feasible.

## H. UNKNOWN verdict and zero verified coverage

A date verdict fails if any date check fails or any non-time violation exists. It is `UNKNOWN` if any remaining date check is `NOT_EVALUATED`. It is `PASS` only when every such check passes. `TIME_CONFLICT` is excluded from the date verdict, so missing clock times do not explain this result.

```563:585:backend/src/goals/verifyRecoveryPlan.ts
  const notEvaluated = checks.filter(check => check.status === 'NOT_EVALUATED');
  const failed = checks.some(check => check.status === 'FAIL') || violations.length > 0;
  const verdict = failed ? 'FAIL' : notEvaluated.length > 0 ? 'UNKNOWN' : 'PASS';
  // ...
  const dateVerdict = rollup(checks.filter(check => check.code !== 'TIME_CONFLICT'), dateViolations);
```

`reportRecovery` counts verified moves only when `dateVerdict` is `PASS`. Eight moves and `UNKNOWN` produce 0 verified and 16 remaining.

Resolving `WORKLOAD` alone leaves `SCHEDULE_KNOWN` unevaluated. Resolving `SCHEDULE_KNOWN` alone leaves `WORKLOAD` unevaluated. Both are required before this candidate can be considered for `PASS`. Supplying them does not guarantee `PASS`. Date collisions, the deadline, availability, or duration mismatch could then fail.

## I. Confirmation and Apply workflow

`verify_recovery_plan` only returns a report. `prepare_recovery_application` verifies again. On `PASS` it stores a pending confirmation bound to the MCP credential and returns `confirmUrl`. The schedule is unchanged until the owner submits Apply on `/recovery-confirmations/:id`. Apply checks the credential, expiry, fingerprint, and `consumedAt`, then writes the batch once. A second submit finds `consumedAt` and returns HTTP 409, “Recovery proposal is no longer applicable.”

The signed-in page lists each move as step text, missed date, and recovery date, and says whether every eligible miss is covered. It then offers Apply. Unsigned visitors see a login form and not the plan. There is no preview URL that applies nothing for an `UNKNOWN` candidate. The MCP card resource exists. Inline rendering of that card was not part of this session and is not confirmed.

The external tool cannot apply moves. `recovery:write` is required to prepare. The credential scopes used here are not in the transcript.

## J. Why no confirmation URL was generated

The experimental prompt forbade `prepare_recovery_application`. The trace has no such call. Even a call with this candidate would not create a URL. The frozen branch is `dateVerdict !== 'PASS'`, which returns `prepared: false` and no `confirmUrl`.

```326:328:backend/src/mcp/tools.ts
        if (report.dateVerdict !== 'PASS') {
          return { ok: true, data: { ...report, outcome: report.dateVerdict, prepared: false, fullRecovery: false } };
        }
```

That response is success-shaped. It is not an error code. A missing write scope would instead be `INSUFFICIENT_SCOPE`, which was not reached because the tool was not called.

## K. Supported way to continue

Implemented now:

- Tell the user the result is `UNKNOWN`, not a failure and not a pass, and that no schedule change was made.
- The user can set a schedule on `New step`, or remove that step, in the mobile goal editor. MCP has no tool that edits steps.
- The user can set each step’s duration in the app, or explicitly choose unrestricted workload.
- A later `verify_recovery_plan` may send `dailyWorkloadLimitMinutes` or availability `{ unavailableDates: [], unavailableWeekdays: [], workload: { status: "UNRESTRICTED" } }`. That argument does not repair `New step`.
- After a future `PASS`, a token with `recovery:write` may call `prepare_recovery_application`. The user reviews the list and clicks Apply.

Not implemented: an MCP update of recurrence or duration, a preview link for `UNKNOWN`, and treating a blank step as outside the schedule check.

Example wording: “I can place eight of the sixteen misses only as an unverified proposal. SmartGoal did not accept it, and nothing was changed. Workload was not judged because no daily limit or explicit unrestricted setting was given, and every step duration is empty. The schedule check was not judged because the goal still has a step named New step with no repeat and no date. Give that step a schedule or remove it, set durations or an explicit workload choice, and I can verify the same eight dates again. A pass is not guaranteed. Only a pass can produce a confirmation link, and only you can apply it.”

## L. Expected behaviour and defects

| Finding | Class | Validity | Usability | Correction |
|---|---|---|---|---|
| Placeholder halt before the goal id | `EXPERIMENTAL_PROTOCOL_RESTRICTION` | None | None | None. Keep it separate from the result |
| One candidate, one evaluated verification, no planner, no write | Expected execution of the protocol | The demonstration is separate-session only | — | None |
| `WORKLOAD` unevaluated when the limit is omitted | `EXPECTED_BEHAVIOUR`, `MISSING_USER_INFORMATION` | Consistent with Task 34.1 | The user must state a limit or unrestricted workload | Defer |
| Null durations on every step | `MISSING_USER_INFORMATION` | Does not decide this call, because no limit was sent | Would block a later numeric limit | Defer. Set durations in the app |
| `New step` unscheduled, and the goal-wide check | `EXPECTED_BEHAVIOUR`, `MISSING_USER_INFORMATION` | The three real schedules are known | A blank step blocks every external pass | Defer. A narrower check would be a product change, not a silent fix |
| Agent omitted 3 December for non-daily steps | `AGENT_REASONING_LIMITATION` | Does not create the `UNKNOWN` | The proposal is smaller than the date bound | None for the freeze |
| No confirmation URL | `EXPERIMENTAL_PROTOCOL_RESTRICTION` and `EXPECTED_BEHAVIOUR` | Planning stayed separate from application | Correct | None |
| No raw tool body and no model id | `EVIDENCE_GAP` | Blocks isolation and a model claim | — | Save both on a future run |
| Earlier context call in `43737710` | `EVIDENCE_GAP` for isolation | This is not an unseen-context trial | — | Use a goal with no prior context call |

No finding is classified as `IMPLEMENTATION_DEFECT`. The checks do what their conditions state.

## M. Historical impact

Phase 3E already contains author-labelled not-evaluable schedules, and rule V3 matches those labels. Task 34.2 replayed stored candidates and left headline coverage unchanged. Task 37 used those frozen tasks. Their steps were constructed as definite when the label was feasible. An extra blank step on a live goal does not rewrite 22/43, 202/308, or 224/351.

The historical contract is full recovery with all-dates workload. This run is one partial proposal under product `recovery_dates`, and the workload check did not reach the minute loop. The contracts stay separate. No historical artefact should be recomputed from this session.

## N. Claims and limitations

Supported: a separate session can propose a partial plan from context and receive an honest `UNKNOWN` when workload is unspecified and any step lacks a definite schedule. Application stayed behind human confirmation, which was not reached.

Unsupported: isolation from the earlier context call, a named model, optimality of the eight dates, feasibility of those dates, and a user-outcome result.

## O. Navigation table

| Component | File | Function | Lines | Purpose | Evidence or limitation |
|---|---|---|---|---|---|
| Recovery context | `backend/src/goals/recoveryContext.ts` | `loadRecoveryContext` | 14–64 | Owner-scoped snapshot, 14-day misses, eligible list | Product path |
| Recurrence class | `backend/src/goals/progressSnapshot.ts` | `classifySchedule` | 417–485 | `scheduled`, `unscheduled`, or `ambiguous` | Blank step returns `unscheduled` at 432–435 |
| Occurrence expansion | `backend/src/goals/progressSnapshot.ts` | `buildProgressSnapshot` | 313–335 | Dates only for a definite schedule | Explains the agent’s three patterns |
| Schedule check | `backend/src/goals/verifyRecoveryPlan.ts` | `verifyRecoveryPlan` | 424–426, 547–559 | Goal-wide when required recovery is set | Cause of this `SCHEDULE_KNOWN` |
| Workload check | `backend/src/goals/verifyRecoveryPlan.ts` | `verifyRecoveryPlan` | 387–420, 534–545 | Missing limit, or unknown minutes under a limit | Cause of this `WORKLOAD` |
| Verdict | `backend/src/goals/verifyRecoveryPlan.ts` | `verifyRecoveryPlan`, `rollup` | 563–586 | Fail, else unknown, else pass | Date verdict ignores `TIME_CONFLICT` |
| Verified count | `backend/src/mcp/tools.ts` | `reportRecovery` | 66–78 | Count moves only on `PASS` | 8 proposed, 0 verified |
| Date upper bound | `backend/src/goals/recoveryPlanning.ts` | `findDateShortfalls` | 19–49 | Per-step free dates | Not run by this protocol |
| Context tool | `backend/src/mcp/tools.ts` | `createProductTools` | 229–236 | Returns snapshot and required ids | Does not attach a rule plan |
| Verify tool | `backend/src/mcp/tools.ts` | `createProductTools` | 301–312 | Read-only report | The one evaluated call |
| Prepare | `backend/src/mcp/tools.ts` | `createProductTools` | 315–355 | URL only after `PASS` | Not called |
| Browser preview | `backend/src/routes/recoveryConfirmationPage.ts` | `createRecoveryConfirmationPage` | 110–117 | Step, missed date, recovery date, coverage sentence | After sign-in, and only for a stored proposal |
| Consume once | `backend/src/mcp/confirmations.ts` | apply path | 130–146 | 409 after `consumedAt` | Not exercised here |

## P. Reading order

1. `verifyRecoveryPlan.ts` 424–426 and 547–559, then `progressSnapshot.ts` 432–435.
2. `verifyRecoveryPlan.ts` 387–388 and 534–545.
3. `verifyRecoveryPlan.ts` 563–586 and `tools.ts` `reportRecovery`.
4. `tools.ts` 315–328 for the missing URL.
5. `recoveryConfirmationPage.ts` 110–117 and `confirmations.ts` 130–146.

## Q. Post-submission improvements

Name the blocking step in the MCP summary, not only inside the verifier message. Consider ignoring `unscheduled` steps that have no eligible miss, as a reviewed contract change. Save raw tool JSON and the model id for any later demonstration. Do not make those changes in the frozen tree.

## R. Addendum to the Task 41.0 audit

The original audit was a chat. Its text is now preserved, without edits, as Part 1 of [TDK_RESEARCH_AUDIT.md](../TDK_RESEARCH_AUDIT.md). Part 2 of that file is the consolidation addendum. This section is the push-up finding that the addendum incorporates. It does not replace Part 1.

- Task 41.1A-1: session `6ed01e21` is a separate-session demonstration for Study Mathematics Daily. Session `43737710` remains contaminated. Isolation was not shown.
- Task 41.1A-2: the push-up run is another separate session, preceded by a placeholder setup error. It proposed eight moves and verified none.
- Established causes of `UNKNOWN`: omitted workload setting, and goal-wide `SCHEDULE_KNOWN` because `New step` has no schedule. The three described recurrences are stored as definite schedules.
- No confirmation link, because preparation was forbidden and `PASS` is required.
- No confirmed defect and no change to historical coverage.
- Still unsupported: isolated unseen-context planning, a named model, and optimality or feasibility of the eight dates.

## S. Files

Created this file. No implementation, historical phase artefact, manifest, or application row was modified.
