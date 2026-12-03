# TDK research audit

This file has two parts. Part 1 is the Task 41.0 audit text recovered from the chat transcript of 3 December 2026. It is preserved as delivered. It is not a new audit. Part 2 is a later consolidation addendum. It does not replace Part 1.

The transcript is outside the Git tree. No production source, dataset, manifest, or historical result was changed in order to recover this text.

## Part 1 — Preserved Task 41.0 audit
The research record supports a narrower claim than the registered title suggests. Deterministic, constraint-checked recovery works on the frozen fixtures, and an authenticated external assistant can propose a plan that a person then applies. The stored model and hybrid runs do not show a coverage gain over the rule planner, and the live MCP sessions are single-goal demonstrations.

HEAD is `de51196` on `research/tdk`, even with origin. Tags are `tdk-mcp-readonly-v1` and `tdk-implementation-final-v1`. No source, dataset, or database record was changed for this audit. `docs/TDK_RESEARCH_CONTEXT.md`, cited in the agent guide, is not in the tree.

## A. Executive summary

SmartGoal’s recovery research runs from a 13-scenario manual baseline on 22 November 2026 to a secure external MCP confirmation flow committed on 3 December 2026. The scientific core is date-level rescheduling of missed step occurrences under a deadline, availability, daily workload, and one occurrence of a step per civil date. A deterministic verifier scores every candidate. Unknown information stays `UNKNOWN` and is never counted as a pass.

Two contracts must stay separate. Historical Phases 3A–3F and Task 37 ask for full recovery of a declared required set, with workload checked across the schedule. The shipped product uses version 3 `recovery_dates`: the daily limit applies on dates that receive a recovery assignment, and, after full recovery is ruled out, a bounded search may return a verified partial plan.

On the 30 Phase 3E scenarios, rule planner V3 matches the author-written feasibility label in 30/30 cases and verifies 22/43 requested occurrences, which is 22/22 of the occurrences in the 13 cases labelled feasible. On the 12 Phase 3F scenarios, the same planner verifies 202/308 requested occurrences, equal to 202/202 in the eight cases whose references are constructed assignments. It proves 2 of 4 counting-based infeasible cases and returns `SEARCH_FAILED` on the other two at the 256-node cap.

One-shot language-model runs on the same frozen tasks verify fewer occurrences than that rule planner. The hybrid evaluation in Task 37.2 selects some model plans when their slack score is strictly higher, and it does not increase verified coverage. Consolidation rescues 0/42 cases and strictly improves 0/42. Fixture MCP replay matches direct calls in 42/42 workflows. Median warm overhead is 4.42 ms over 840 paired calls, excluding inference.

The live Cursor sessions add two real goals under the product contract: 0/11 recoverable for the squat goal, and 7/11 verified for Study Mathematics Daily, later applied once by the owner. Replaying that confirmation returned HTTP 409 while the seven moves remained. Those sessions are acceptance evidence. They are not a model benchmark.

## B. Complete chronological research history

| When | Commit or artifact | What it is | What it establishes |
|---|---|---|---|
| 22 Nov 2026 | `d805b17` | Research runner, first rule planner, LLM loop, Phases 3A–3C | Pipeline exists. No earlier experiment is in git or `research-output`. |
| 23–26 Nov | `f8fe650` through `bd803da` | Product calendar, durations, multi-day recurrence | Scheduling semantics change. These are not experiment logs. Phase 3D is a new dataset because of them. |
| 27 Nov | `phase3d-*`, later in `6f1791d` | 12 scenarios, rule-v0 | Planner does not read `taskDurationMinutes`. Dataset bounds say 5 feasible and 3 infeasible. Planner returns 0 infeasible and 10 insufficient-information. |
| 28 Nov, 02:40–03:28 | Phase 3E tasks, rule-v1, v2, v3 | 30 scenarios. v1 copied to `phase3e-rule.*` | Development iteration on one frozen set. v1 matches 25/30. v2 and v3 match 30/30 after planner edits. v1 and v2 were not rerun. |
| 28 Nov, 03:52–04:54 | Phase 3E llm-v1 through v8, three model ids | Prompts v4–v8, one request, no repair | Prompt-tuning sequence on the same 30 scenarios. Each summary is kept. Earlier prompts were not recomputed. |
| 28 Nov, 05:04–05:14 | Phase 3F tasks, references, rule-v3, two LLM runs | 12 larger cases | Scalability check with author-built references. References are not planner inputs. |
| 30 Nov | `6f1791d`, Task 34.2 | Offline verifier replay, 0 model calls | Headline feasibility, verdicts, and coverage stay identical after the unknown-workload correction. |
| 30 Nov | Task 35–37, `8e36a0c` | Fixture MCP, hybrid, 10-case pilot, 42-case evaluation | Transport parity and the hybrid negative coverage result. |
| 30 Nov–1 Dec | Task 38.1, `72520c4` | Authenticated recovery API, occurrence-move ledger, Android acceptance fixtures | Product recovery, still separate from the fixture server. |
| 3 Dec | `21be207`, `de51196` | Authenticated Streamable HTTP MCP, optional write scope, confirmation page | External assistant prepares a proposal. The owner applies it. |

Phases 3A–3C are pipeline and smoke evidence. Phase 3A is a manual labelling pass on 13 scenarios: date verdicts 4 pass, 6 fail, 3 unknown, with 9/19 items covered by the manual plans. Expected-label comparison is recorded as unavailable. Phase 3B runs the early rule planner on that frozen file: 2 plans generated, both with an empty required set, and 0/19 raw and verified coverage. Phase 3C mock sends an empty plan for 13 scenarios and 23 calls. The live Phase 3C file stores `gpt-4o-mini` and prompt `tdk-recovery-prompt-v2` for two scenarios and four calls. One verified full recovery appears only in the verified loop. Dollar cost is null. Prompt v1, any v3 run, a 13-scenario live run, and a Phase 3D model run are absent.

Rule-v1 through rule-v3 are successive repairs on Phase 3E, not three confirmatory experiments. The v1 mismatches were ambiguous schedules treated as feasible, null availability treated as feasible, and `existing-only-day-exceeds` accepted then failed by the verifier. The planner was then changed so ambiguous schedules return insufficient information, explicit null availability stays unspecified, existing workload can prove infeasibility before placement, and a partial placement no longer counts as a generated full plan. v3 is the retained historical rule result: 13 full plans, 8 insufficient-information, 9 infeasible, 0 search failures, date pass 13, fail 0, unknown 0, not run 17, verified coverage 22/43.

Prompt v4 through v8 are the same kind of sequence. v4 and v5 ask for a full plan and verify 0/43. v6 returns assignments only and the backend merges completed history. v7 adds eligible dates and remaining minutes without choosing a date. v8 numbers required items `R1`, `R2`, and so on. Model changes are entangled with those prompt changes and with different token parameters, so they are not a controlled model comparison.

Task 37 is the one comparative run that holds the model snapshot fixed: `gpt-4o-mini-2024-07-18`, temperature 0, JSON object, 2,000 output tokens, one reply per request, no retries. It still uses the development fixtures, including the 30 scenarios on which the prompts were tuned. The 10-case pilot is purposive. Its 19 replies are reused by hash in the 42-case run. The pilot is not a second sample.

Task 34.2 reruns rule search on 42 frozen scenarios and re-verifies stored model replies with zero new provider calls. All 213 reconstructed candidates match historical raw coverage. The two Phase 3F search failures remain. Two Phase 3E diagnostics move `STEP_DURATION` into `WORKLOAD` while the verdict stays `UNKNOWN` and coverage stays zero. Three GPT-4.1 rows cannot be replayed because the archived dates were rejected. No other feasibility, verdict, or coverage figure changes. Original provider request payloads are not in the archive.

## C. Formal mathematical problem definition

Civil dates are `YYYY-MM-DD`. Weekday 0 is Sunday. Historical snapshots use as-of date \(a = 2026\text{-}11\text{-}21\). The product uses the server civil date in the scheduling time zone.

A goal has a deadline \(D\), which may be missing. Each step \(s\) has a recurrence, a lifecycle, and a duration \(d_s \in \mathbb{Z}_{>0}\) or unknown. An occurrence is a pair \((s, t)\) with status in \(\{\mathrm{DONE}, \mathrm{MISSED}, \mathrm{TODO}, \mathrm{FUTURE}\}\). `DONE` is a self-report. The verifier records `progressMeaning = self_report_not_verified_achievement`.

A recovery item is a missed pair \((s, t^-)\). A candidate assignment maps it to a recovery date \(t^+\). A plan is accepted only when the deterministic verifier returns date verdict `PASS`.

**Historical full-recovery contract, Phases 3D–3F and Task 37.** The required set \(R\) is declared on the frozen task. The planner must assign every item in \(R\) or return no plan. Workload scope is all dates: preserved `DONE` dates, and `TODO` or `FUTURE` dates of steps that are not being recovered, count on every candidate date. If any such date already exceeds the daily limit, the result is `INFEASIBLE` even when no recovery is placed there. `SEARCH_FAILED` means the node cap stopped the search. It is not a proof that no plan exists. `INSUFFICIENT_INFORMATION` means a deadline, limit, duration, schedule, or availability value required by the check is missing or ambiguous. Omitted availability is not read as unrestricted. Explicit null availability is unspecified. An object with empty block lists is explicit unrestricted availability.

**Product version 3 contract.** Eligible misses are active-step occurrences with status `MISSED`, date before as-of, inside a 14-day lookback, and not already the source of a recovery move. Planning is refused when the goal is completed or failed, when there is no eligible miss, when the deadline is past, or when the deadline lies beyond the 366-day horizon. A request may select steps, and the selection may contain at most 100 misses. Workload scope is `recovery_dates`: the daily limit is enforced on dates that receive an assignment, and existing work on an assigned date counts. Existing work on an untouched date does not, by itself, reject the plan. After a full assignment of the selected set is proven impossible, `searchPartialRecovery` may return a verified subset. Unselected misses stay on their original dates. A moved occurrence cannot be moved again.

**Hard constraints shared by the verifier.**

- The plan’s goal id matches the snapshot.
- Each activity has one id, a real civil date, and a known step.
- A step appears at most once on a date.
- A new activity does not use an archived step.
- Reported `DONE` dates of an edited step remain.
- A new activity is on or after as-of and on or before a known deadline.
- The date is not in the explicit unavailable weekdays or dates, when availability was supplied.
- Each required item is assigned once, when a required list is supplied.
- Known minutes on a checked date, plus one minute for each activity whose duration is unknown, do not exceed an explicit daily limit.
- If a recovery date carries an unknown duration, workload is `NOT_EVALUATED` unless the user explicitly set unrestricted workload.
- Overlap of clock times is a separate time verdict. The research metric is the date verdict. A missing start or duration leaves overlap unknown.

**Per-step date bound used by the product.** If the deadline and availability are known, let \(U_s\) be the dates from as-of through \(D\) that are not blocked by availability and not already occupied by step \(s\). If \(|U_s| < n_s\) for a selected step with \(n_s\) misses, full recovery of that selection is impossible. The check returns `step_exceeds_available_days` and does not call the model. This bound ignores cross-step packing, so it can fail to prove infeasibility when dates exist but minutes do not. It can prove that a step recovers at most \(|U_s|\) of its own misses.

**Objective.** Historical experiments score a plan only when it covers the whole required set and passes. Task 37 then ranks complete passing plans by minimum remaining daily minutes, then by civil-day slack from the latest assignment to the deadline. A metric is used only when every compared candidate has it. Ties keep the rule plan, then the independent model plan, then the consolidated plan. The product partial search ranks by coverage first, then by those same slack metrics, and keeps at most three verified candidates. The score is peak load and schedule slack. It does not measure difficulty, semantic realism, or whether the user will complete the work.

**Search failure and infeasibility.** `INFEASIBLE` is a finished bound or a finished search with no assignment. `SEARCH_FAILED` is the node cap, or, in the product partial search, an exhausted probe budget without a verified candidate and without a per-item impossibility proof. Verification of a candidate is a feasibility check of that candidate. It does not prove the candidate is optimal.

## D. Dataset and reference-outcome audit

| Set | Scenarios | Requested occurrences | Labels | Maximum scope | Role |
|---|---:|---:|---|---:|---|
| 3A, also used by 3B and the 3C mock | 13 | 19 | Expected comparison unavailable | Manual plans | Smoke baseline before the calendar rewrite |
| 3C live | 2 of those 13 | 1 in the stored coverage ratio | — | — | Live prompt-v2 smoke test |
| 3D | 12 | 17 | Bounds 5 feasible, 3 infeasible, 4 not evaluable | 3 | New dataset after the calendar change. Planner under test could not read durations |
| 3E | 30 | 43 | 13 feasible, 9 infeasible, 8 not evaluable | 5 | Development set. Contains all 12 Phase 3D ids, in the same order, with 17 of the 43 items |
| 3F | 12 | 308 | 8 feasible, 4 infeasible | 48 | Scalability set. No overlap of scenario ids with 3E |

Phase 3E’s first 12 tasks match the Phase 3D ids exactly. Their expected labels match the Phase 3D workload bounds: 5, 3, and 4. The module that builds Phase 3E states that expected feasibility is written on the scenario and that the module does not call a planner or the verifier. The same is true of Phase 3F. That makes the labels independent of a stored planner output. It does not make them an external holdout. The same research line wrote the labels, then changed the planner until Phase 3E matched 30/30. Prompt v4 through v8 were also iterated on those 30 scenarios. Phase 3E is a development set with prompt-tuning contamination.

Phase 3F references are stronger on construction and still author-built. Eight feasible cases contain explicit assignments, from 4 to 41 items. Four infeasible cases contain counting arguments and zero assignments:

- `oversize-10`: one item’s 270 minutes cannot fit the daily limit. The planner proves this in 0 nodes.
- `pigeon-20`: one step needs more dates than remain. The planner proves this in 12 nodes.
- `overflow-28`: 28 mutually exclusive items and 15 open dates. The planner returns `SEARCH_FAILED` at 256 nodes.
- `halfcap-48`: 48 mutually exclusive items and 24 open dates. The planner again stops at 256 nodes.

So infeasibility is independently recorded for all four Phase 3F negative cases, and the implemented search proves only two. The eight feasible references show that a full assignment exists. They do not show it is the only one, and the historical planner never claims optimality beyond “a complete passing plan was found.” Phase 3E infeasible labels are author assertions checked by later agreement with rule-v3. They were not accompanied by a separate proof file. One Phase 3E case, `backtrack-mixed-load`, is marked as requiring backtracking.

Thirteen Phase 3E tasks list availability as unverified because it was omitted or null. One also leaves the workload limit unverified, one leaves workload unverified, two leave duration unverified, and one leaves the schedule unverified. Those rows are insufficient-information cases in the design of the set. Phase 3F lists no unverified fields. Neither set is a sample of real users. Phase 3A through 3E share the as-of date 21 November 2026. Phase 3F uses that same as-of date and was recorded later the same morning.

## E. Algorithm and model methodology

### Rule planner

The historical and product searches share `planRuleRecovery`. Candidate items are ordered by fewest feasible dates, then longer duration, then missed date, then step id. Dates are tried from earliest to latest. A branch is pruned when remaining minutes cannot hold the remaining items, when the step already occupies the date, or when the date’s preserved load plus the item exceeds the limit. Unknown duration is treated as one minute only inside this optimistic bound. The emitted plan keeps the real duration and will not be verified as a pass while a required duration is unknown.

The node cap is 256. The supported horizon is 366 days. A longer span is `SEARCH_FAILED` without a search. Complexity is exponential in the number of items in the worst case. The cap makes the procedure incomplete: failure to finish is not a proof of absence. Phase 3F is the stored witness. Solved Phase 3F cases use about one node per required item and finish in a few milliseconds. The two unsolved infeasible cases consume the whole cap. Planning time for all 12 Phase 3F cases sums to 54.985 ms.

The historical planner returns a plan only for a complete assignment. If a proper subset fits, outcome is `INFEASIBLE`, `plan` is null, and `placed` and `unplaced` still record the subset. The product, only after that full-recovery outcome, calls `searchPartialRecovery`: at most 16 probes and 2,048 nodes, binary search on coverage in two orders, then single-item probes. Each probe is capped at 256 nodes. The best verified coverage found inside that budget is returned. `provenZero` requires every requested item to have failed its own probe or to have a zero date cap. A representative failure does not condemn the other misses of the same step.

### Direct model planner

Stored one-shot configuration is temperature 0 and a 2,000-token cap for `gpt-4o-mini` and `gpt-4.1`, with `max_tokens`. For `gpt-5.4`, temperature is omitted, reasoning effort is `medium`, and the client sends `max_completion_tokens` with a floor of 16,000. Each scenario gets one request. Invalid JSON, unknown ids, duplicate assignments, and invalid dates reject the response and are not repaired. An empty infeasible or not-evaluable reply is not sent to the verifier after the Task 30 rule. A feasible reply with missing assignments is still verified. Cost fields in the Phase 3C and Phase 3E summaries are null. Token counts are present. The production goal-suggestion default remains `gpt-4o-mini`. Recovery can use `RECOVERY_OPENAI_MODEL` separately. The exact historical HTTP request bodies are not preserved.

Prompt identity in the current source is `tdk-recovery-prompt-v8`. The hybrid prompt id is `tdk-hybrid-v1`. There is no stored run of prompt v1 or v3.

### Hybrid

Task 37 builds three candidates from the same projected context. A is the rule planner. B is one independent model call. C is one consolidation call that also sees A and B and their date verdicts. Deterministic proof and a verified empty recovery skip inference. Consolidation is skipped when both originals lack a candidate. A model’s claim of infeasibility does not override a missing proof. Unknown but structurally complete proposals are retained only when no verified plan and no deterministic proof exist, and they add zero verified coverage. Nothing in the research runner writes a schedule.

## F. Consolidated historical experimental results

Denominators are the declared required items, including scenarios with no plan. “Feasible-only” uses the author label `FEASIBLE`, not the planner’s own decision. Date pass, fail, unknown, and not-run are the four verdict bins. These rows all use the historical full-recovery, all-dates contract.

**Phase 3E rule iterations, 30 scenarios, 43 items**

| Run | Feasibility match | Plans / insufficient / infeasible / search failed | Date pass / fail / unknown / not run | Verified coverage |
|---|---:|---|---|---:|
| rule-v1 | 25/30 | 20 / 4 / 6 / 0 | 13 / 3 / 4 / 10 | 22/43 is the later date-level reading of the pass rows |
| rule-v2 | 30/30 | 15 / 8 / 7 / 0 | 13 / 2 / 0 / 15 | 22/43 |
| rule-v3, also Task 34.2 | 30/30 | 13 / 8 / 9 / 0 | 13 / 0 / 0 / 17 | 22/43, and 22/22 on the 13 feasible cases |

v1 raw coverage is 26/43 and v2 is 24/43 because those runs counted items on rows that the date verdict did not pass. v3 counts 22 only on pass rows. The two v2 date failures, `daily-deadline-too-tight` and `one-day-two-recoveries`, become infeasible with no plan in v3. Maximum planning time falls from 13.392 ms to 12.371 ms.

**Phase 3E one-shot models, 29 provider calls each. `deadline-already-past` is labelled infeasible with no call. Cost is null in every summary.**

| Run | Prompt | Model | Feasibility | Pass / fail / unknown / not run | Raw coverage | Verified coverage | Input / output / reasoning tokens | Planning sum |
|---|---|---|---:|---|---:|---:|---|---:|
| llm-v1 | v4 | gpt-4o-mini | 15/29 labelled | 0 / 26 / 3 / 1 | 16/43 | 0/43 | 45,084 / 1,885 / — | 50.1 s |
| llm-v2 | v5 | gpt-4o-mini | 23/30 | 0 / 26 / 3 / 1 | 27/43 | 0/43 | 45,819 / 2,442 / — | 52.1 s |
| llm-v3 | v6 | gpt-4o-mini | 23/30 | 7 / 19 / 3 / 1 | 19/43 | 10/43 | 31,490 / 1,396 / — | 38.9 s |
| llm-v4 | v7 | gpt-4o-mini | 22/30 | 11 / 7 / 2 / 10 | 35/43 | 15/43 | 36,381 / 1,973 / — | 46.0 s |
| gpt-4.1 v7 | v7 | gpt-4.1 | 25/29 labelled | 7 / 11 / 1 / 11 | 19/43 | 7/43 | 36,381 / 965 / — | 23.2 s |
| gpt-5.4 v7 | v7 | gpt-5.4 medium | 26/30 | 11 / 6 / 3 / 10 | 28/43 | 18/43 | 36,352 / 10,595 / 9,062 | 133.5 s |
| mini v8 | v8 | gpt-4o-mini | 21/30 | 12 / 7 / 3 / 8 | 37/43 | 17/43 | 35,900 / 1,223 / — | 32.6 s |
| gpt-4.1 v8 | v8 | gpt-4.1 | 24/30 | 7 / 10 / 0 / 13 | 17/43 | 7/43 | 35,900 / 721 / — | 24.6 s |
| gpt-5.4 v8 | v8 | gpt-5.4 medium | 17/30 | 3 / 0 / 2 / 25 | 3/43 | 3/43 | 35,871 / 8,902 / 8,099 | 111.9 s |

No invalid JSON or API error is recorded. Rejections are invalid dates: one in GPT-4.1 v7, two in GPT-4.1 v8. Prompt v8 improves `gpt-4o-mini` from 15/43 to 17/43 and drops `gpt-5.4` from 18/43 to 3/43. That drop is a negative result of the prompt change under otherwise recorded settings. The dominant v2 errors are dropped completed history and missing required items. v6 records `DONE_DROPPED` 0. Later failures concentrate on workload, duplicates, and missing required items.

**Phase 3F, 12 scenarios, 308 items, node cap 256**

| Run | Feasibility | Pass / fail / unknown / not run | Verified coverage | Tokens | Planning sum |
|---|---:|---|---:|---|---:|
| rule-v3 | 10/12 | 8 / 0 / 0 / 4 | 202/308, and 202/202 on the eight constructed feasible cases | — | 54.985 ms, 738 nodes |
| gpt-4o-mini v8 | 7/12 | 1 / 10 / 0 / 1 | 4/308 | 81,187 / 4,032 | 79.5 s |
| gpt-5.4 v7 medium | 11/12 | 8 / 4 / 0 | 202/308 | 84,896 / 14,478 / 6,314 reasoning | 139.2 s |

`gpt-5.4` v7 matches rule-v3’s verified coverage on this set and still mislabels `pigeon-20` as feasible. Its infeasible labels on `overflow-28` and `halfcap-48` still contain assignments and fail `REQUIRED_MISSING`, so the label is not a proof. `gpt-4o-mini` labels both search-failure cases feasible, and verification fails. Cost is null.

**Task 37.2, same historical contract, pinned `gpt-4o-mini-2024-07-18`.** Combined required items are 351 = 43 + 308. Independently feasible items are 224 = 22 + 202.

| Method | Feasibility | Pass / fail / unknown / not run | Verified / requested | Verified / feasible-only |
|---|---:|---|---|---|
| Rule A | 40/42 | 21 / 0 / 0 / 21 | 224/351 | 224/224 |
| Independent B | 27/42 | 13 / 19 / 4 / 6 | 21/351 | 21/224 |
| Best verified A or B | 40/42 | 21 / 0 / 0 / 21 | 224/351 | 224/224 |
| Consolidation C | 20/42 | 13 / 10 / 4 / 15 | 27/351 | 27/224 |
| Final hybrid | 40/42 | 21 / 0 / 4 / 17 | 224/351 | 224/224 |
| Historical v8, different context | 28/42 | 13 / 17 / 3 / 9 | 21/351 | 21/224 |

The four unknown verdicts on the final hybrid are provisional proposals. They raise raw coverage from 224 to 232 and leave verified coverage at 224. Mean minimum remaining minutes on the 21 verified plans is 12.14 for the rule plans and 13.10 after the best-verified selection. Phase 3F’s best-verified slack equals the rule slack. Mean values are descriptive on this fixture, not a significance test.

Provider accounting for Task 37.2 is 68 finished attempts, of which 19 are reused pilot replies, 185,152 input tokens, 8,943 output tokens, and an estimated 0.02830 USD. Median provider latency is 1,368.6 ms. Zero attempts lack a cost estimate. This is the only stored dollar figure. It is an estimate for this pinned snapshot, not a price list for the November 28 runs.

The pilot’s feasibility count is 7/10 under the old scorer and 9/10 after best-verified selection retains deterministic infeasible, not-evaluable, and search-failed outcomes. Coverage is unchanged. The pilot archive was not rewritten.

## G. Deterministic verification analysis

The date verdict passes only when every evaluated date check passes and none is unevaluated. Any violation fails the date verdict. Any `NOT_EVALUATED` check yields `UNKNOWN`. Unknown is never stored as a pass. The time-overlap verdict is recorded and is not the research metric.

The Task 34.1 correction is visible in the current verifier. An activity with no duration contributes one minute to a lower bound. If that lower bound exceeds the explicit limit, the date fails with `WORKLOAD_EXCEEDED`. If the lower bound fits and a recovery date still has an unknown duration, workload stays unevaluated and the verdict stays `UNKNOWN`. A known one-minute floor is not treated as a known duration. Task 35.1’s custom-date regression checks this: a 20-minute proposal beside an unknown daily activity, under a 60-minute limit, passes the schedule check, leaves workload unevaluated, and returns `UNKNOWN`. Supplying a confirmed 30-minute duration yields 50 minutes and `PASS`. The verifier itself was not changed for that regression.

Task 34.2 reran the stored candidates under the corrected reading. Every tabled feasibility match, verdict count, and coverage fraction is identical before and after. The correction changes two diagnostic labels and does not change the historical headline numbers. Three GPT-4.1 rows remain unreplayable and already contributed zero verified coverage.

Across the stored model summaries, the verifier rejects candidates for dropped completed dates, missing required items, workload, duplicate occurrences, unavailable dates, and past dates. The exact scenario counts are in the Phase 3E chronology in `EXPERIMENT_HISTORY.md`. A pass means that candidate satisfies the checks. It does not mean no better candidate exists. On Phase 3F, two cases the reference proves impossible remain `SEARCH_FAILED`, so absence of a verified plan is not a proof.

## H. Hybrid planning analysis

Consolidation does not rescue a failed candidate in this evaluation: 0/42, with the same zero split 0/30 and 0/12. It does not strictly improve a verified plan: 0/42. All 21 verified originals are retained. Four Phase 3E proposals stay provisional and unverified. Phase 3F has none.

Independent B verifies 17/43 on Phase 3E and 4/308 on Phase 3F. The rule planner verifies 22/43 and 202/308. Best-verified selection therefore keeps the rule plan wherever B has no passing full plan. On some Phase 3E cases both pass, and B’s slack score is strictly higher, which moves the 21-plan mean from 12.14 to 13.10 remaining minutes. Coverage does not move. C verifies 27/351, above B’s 21/351 and far below the rule’s 224/351. Those extra six verified items do not change the final choice, because a retained rule plan already covers the feasible cases.

The hybrid method, as implemented and measured, reproduces the rule planner’s verified coverage and classification. It adds a small slack gain on the development set when the model also finds a complete passing plan. It does not add coverage, a rescue, or a Phase 3F quality gain. Historical v8 is a descriptive comparator only. Its context and recorded model designation differ from the pinned hybrid run.

## I. MCP transport and interoperability evaluation

The fixture server `smartgoal-research` reads frozen Phase 3E then Phase 3F, maps them to opaque ids `C01`–`C42`, and exposes `get_recovery_context`, `generate_rule_recovery_plan`, and `verify_recovery_plan`. It uses no database and no model credential. Reference files are not opened. Step ids are aliased. Expected labels and scenario names are omitted. Returned plans are hypothetical.

Direct and MCP dispatch of the 42 captured Task 37 workflows return identical payloads, 42/42. Cold startup and discovery over five samples has median 666.93 ms. Warm paired overhead, excluding inference, has median 4.42 ms and 95th percentile 9.54 ms over 840 pairs: 4.33 ms on Phase 3E and 4.91 ms on Phase 3F. This shows local transport parity and a small warm overhead. It does not show that MCP changes model reasoning. The model calls in Task 37 were made through the evaluation runner. The MCP measurement replays identical tool traces afterward.

The product server is a different process. It is named `smartgoal`, mounted at `/mcp`, and uses stateless Streamable HTTP. It authenticates revocable `sgmcp_` tokens. Public bind stays off unless `MCP_ALLOW_PUBLIC=true` and `MCP_PUBLIC_ORIGIN` is HTTPS. This is not OAuth. The fixture server files were left in place. Task 37 manifest hashes still match the fixture server, client, parser, and merger. `hybridRecovery.ts` does not. Its manifest digest cannot be rebuilt from the git blob or from a uniform line-ending conversion. Exact byte reproducibility of that one file is not available. `package-lock.json` also diverges because the product MCP package was added. The manifests were not rewritten.

## J. Live MCP read-only and write-enabled acceptance results

These observations come from preserved Cursor transcripts on 3 December 2026, cross-checked here against tool names in those transcripts and against the current source. Raw tool JSON was not saved under `research-output`. This audit did not call the live tools or query the application database.

**L1, infeasible daily recovery.** Transcript `43737710` calls `generate_rule_recovery_plan` three times for Achieve 100 Squats in a Row, then `verify_recovery_plan` once. The assistant’s recorded result is 11 requested misses, both steps daily, Sundays unavailable, 60-minute limit, 0 recoverable, and no schedule write. Per-step generation also returns no placement. The verification call is described as rejecting proposed assignments. That matches the product path: full recovery infeasible, partial search finds no verified move, invalid external dates fail verification.

**L2, deterministic partial recovery.** The same transcript then calls context, `generate_rule_recovery_plan`, and `verify_recovery_plan` for Study Mathematics Daily. The recorded result is deadline 23 December 2026, 11 misses, all dates available, no daily limit, mathematics 3/7, literature 4/4, total 7, verification `PASS`, and no write. A later transcript, `98d31c14`, repeats generation and verification before preparing a confirmation and records the same 7/11 pass.

The per-step bound explains the shape of that result when the transcript’s schedule description holds. Mathematics is already scheduled Monday through Saturday until the deadline, leaving three open dates, 6, 13, and 20 December. Three open dates cannot hold seven misses of that step. Literature has four misses and enough open dates for all four. With unrestricted workload, the packing conflict between steps disappears, so the sum of the per-step caps is 7. The bound proves full recovery impossible. The partial search, or an equivalent assignment, is what produces a verified 7. One goal does not prove the search always finds the maximum.

**L3, external planning without a new rule-planner call.** The instruction not to call `generate_rule_recovery_plan` is preserved only in `43737710`, as a later turn of the conversation that had already called that tool for Study Mathematics Daily and had already printed the seven assignments. In the later turn the tool trace is `get_recovery_context` once and `verify_recovery_plan` once. `generate_rule_recovery_plan` is absent from that turn. The recorded verdict is `PASS`, 7/11, zero violations, one verification attempt, assignments matching the earlier deterministic plan, and no write.

That supports a narrower statement: during the instructed turn, the deterministic planner tool was not called, and one verification passed. It does not support a fresh-agent experiment. The assignments were already in the conversation. No separate new-agent transcript contains this instruction. This is a representative demonstration under contamination from the previous turn, not a statistically controlled model benchmark.

**L4, secure application.** Transcript `98d31c14` calls `prepare_recovery_application` after a passing verification and returns a confirmation URL. The tool implementation verifies again, stores a pending row, and does not write recovery moves. The later replay audit records that confirmation `cmx6zpsbc0001obc4ahzqzbfb` was consumed at `2026-12-03T03:26:14.096Z`. The user-supplied observation that the owner signed in and clicked Apply, that seven moves appeared, and that the phone calendar updated, is consistent with that consumed row. This audit did not re-open the phone or the database. The external tool cannot apply moves by itself.

**L5, replay.** The same prior audit records a second submit of that consumed confirmation, HTTP 409, message “Recovery proposal is no longer applicable,” expiry still at `2026-12-03T03:38:33.888Z`, so the rejection is consumption rather than expiry. Seven moves remained, four mathematics misses remained, and completion and reward fields were reported unchanged. The source locks the confirmation and returns before a schedule write when `consumedAt` is set. The 409 text is shared with expiry. The stored timestamps are what separate the two causes.

## K. End-to-end system validation

**L6, progress accounting.** The current formula in `dashboardProgressPercent` is

\[
\mathrm{progressPct} = \mathrm{round}\big(\min(D/E, 1) \times 100,\, 2\big)
\]

for a goal with a deadline, and 0 without one. For each step, \(E\) starts as the native occurrence count from the step window through the deadline. Each recovery move subtracts one when its missed date lies in that window and adds one when its recovery date lies in that window. \(D\) counts distinct `(stepId, civil date)` completion rows inside the window that are still scheduled. `isStepScheduledOnCivilDay` is false on a move’s missed date and true on its recovery date. Today’s percentage uses the same schedule rule. The frontend displays this server percentage.

That is exactly the five required properties: a move replaces an obligation, the denominator is preserved when both dates are inside the window, the missed date and the recovery date are not both expected, a completion on the recovery date counts once, and the missed date remains a historical miss because the completion row is not invented for it. The prior read-only audit reported five passes. Android fixture T11 expects progress to stay 20% after a 2/3 partial apply, then to become 40% after one recovered completion, with no goal completion and no reward. This audit re-read the formula and did not re-run the fixtures.

**L7, authentication and security.** Distinguish three layers.

Automated coverage is written in `mcpHttp.integration.ts` and `mcpConfirm.integration.ts`. The tests assert optional `recovery:write`, read-only rejection with `INSUFFICIENT_SCOPE`, a prepare that writes zero moves, cross-user non-disclosure, revocation, expiry, CSRF failure, foreign-origin rejection, `Origin: null` rejection except the loopback same-origin exception added after the live browser failure, signed-claim tamper rejection, a stale or consumed proposal, a concurrent confirmation race, atomic rollback, a session cookie `Max-Age=604800`, and the separate 15-minute proposal lifetime. A prior session reported those tests passing on an isolated database named `smartgoal_mcp_402_test`. This audit did not re-execute them, so there is no new pass log.

Live observation is the browser login failure on `Origin: null` caused by `Referrer-Policy: no-referrer`, the subsequent fix, the human Apply, and the 409 replay. Native inline MCP App rendering is declared, `ui://smartgoal/recovery-confirmation` with `text/html;profile=mcp-app`, and was not confirmed as an inline render. The card opens the confirmation page and contains no password and no apply token.

Code inspection shows three different clocks. The MCP bearer token lasts 30 days and is revocable. The browser confirmation session lasts 7 days, is HttpOnly, and is scoped to `/recovery-confirmations`. The pending proposal lasts 15 minutes, is bound to the MCP credential that created it, and is consumed once. Apply recomputes the state fingerprint under the goal lock before writing the batch. A read-only token never receives write scope unless the app asks for `includeWrite: true` at issue time.

## L. Research questions and evidence-supported conclusions

The registered title asks whether progress-aware, constraint-verified recovery can be planned by rules and by models, and whether MCP can expose that context and those checked operations to an external assistant. The repository does not contain a separate preregistered question list. `docs/TDK_RESEARCH_CONTEXT.md` is missing. The questions below are the ones the artifacts actually address.

| Question | Classification | Why |
|---|---|---|
| Can a progress snapshot of missed, completed, and future occurrences drive a recovery plan? | Supported for the implemented snapshot | Frozen tasks and the live context calls use that snapshot. No study measures learning or adherence. |
| Can deterministic search find complete, verifier-accepted date plans and prove some requests impossible? | Supported on the finished Phase 3E and Phase 3F cases | 30/30 labels and 13 passing full plans on 3E. Two of four Phase 3F impossibility proofs are not completed within 256 nodes. |
| Does the rule planner dominate one-shot models on verified full recovery for these fixtures? | Supported as a result on the stored runs | Best one-shot verified coverage on 3E is 18/43 against the rule’s 22/43. On 3F, one `gpt-5.4` setting ties 202/308 and the mini v8 run does not. |
| Does hybrid consolidation improve coverage, rescue, or robustness? | Not supported | 0 rescues, 0 strict improvements, final verified coverage equal to the rule. Slack improves only on some 3E ties. |
| Are the model comparisons controlled? | Not supported | Prompt, output schema, token limit, and reasoning settings change together. Phase 3E was the tuning set. |
| Does fixture MCP change model quality? | Not evaluated, and not implied by parity | 42/42 payload identity and about 4 ms warm overhead exclude inference. |
| Can an authenticated external assistant read one user’s data and not another’s, and prepare a plan without writing it? | Supported by implementation, automated tests, and two live goals | Live sample is two goals. Tests were not re-run in this audit. |
| Can the owner apply that proposal once, with replay rejected? | Supported for one live confirmation plus the code path | One consumed id, one reported 409, seven moves unchanged. |
| Does recovery preserve the progress denominator? | Supported by the formula and fixture specification | Re-read here. Fixture T11 was not re-executed here. |
| Does the system improve real-user completion, motivation, or ranking? | Not evaluated | No longitudinal outcome data. |
| Is partial recovery optimal? | Not supported | The product search is budget-bounded. The per-step date cap is an upper bound only when workload does not bind. |
| Is a mathematically valid plan semantically realistic? | Not evaluated | Task 34.1 explicitly leaves duration estimation and semantic realism for later. |

## M. Scientific and engineering contributions

Defensible before a committee, with the evidence above and without a novelty claim against published solvers:

- A precise recovery problem that separates full recovery, partial recovery, insufficient information, search failure, and verifier-accepted feasibility.
- A deterministic verifier whose unknown-workload correction does not change the stored headline metrics, documented by Task 34.2.
- An empirical finding that, on these author-built sets, the capped rule search verifies more occurrences than the stored one-shot prompts, and that one prompt revision sharply reduces `gpt-5.4` verified coverage.
- A negative hybrid result: consolidation does not rescue or improve verified solutions in the 42-case run.
- A negative completeness result: a 256-node cap fails to prove two counting-infeasible instances that a reference counting argument settles.
- A transport result: fixture MCP and direct calls match, with a measured warm overhead that excludes inference time.

Engineering and security results, also defensible as system evidence:

- An occurrence-move ledger that keeps the missed date in history and keeps the progress denominator stable.
- An external MCP boundary where the model prepares a signed pending proposal and a human confirmation writes the batch.
- User isolation, revocable credentials, a 15-minute proposal, a 7-day browser session, CSRF and origin checks, fingerprint revalidation, and single consumption.
- Android acceptance fixtures T01–T15 specify full, partial, infeasible, workload, availability, and progress cases. They are product tests, not the historical experiment.

Not defensible as scientific contributions: superiority to published planning or MCP research, a general ranking of GPT models, a user-outcome effect, or optimality of the partial search.

## N. Methodological weaknesses and threats to validity

Phase 3E was used both to repair the planner and to revise prompts v4–v8. Agreement of 30/30 is the result after that repair. Phase 3F was not used for that prompt search, but it was written by the same author, with references constructed to be checkable by counting or by an explicit assignment. Neither set is a user sample or a preregistered holdout.

Every model row is one request at one temperature setting. There is no repeated sample, no confidence interval, and no alternate seed. `gpt-5.4` uses hidden reasoning tokens and a different token parameter from the other models. Provider request bodies for the November 28 runs are gone.

Historical metrics use full recovery and all-dates workload. Live L1–L5 use partial recovery and `recovery_dates`. A coverage fraction from one contract is not a score on the other.

The L3 independence claim is weakened by the conversation history. The verifier pass is real in the trace. The source of the assignments is not isolated.

Task 37’s estimated cost depends on a price table in the runner. The earlier summaries honestly store null cost. Those nulls must stay null.

`hybridRecovery.ts` cannot be hashed back to the Task 37 manifest. Line-ending conversion explains four other files and does not explain this one. Replay of the hybrid runner is therefore not byte-identical to the recorded working tree.

Automated tests and the Android script are regression checks with mocked or controlled model replies. They do not replace the frozen model responses. This audit did not re-run them.

The product search can stop at a budget and call the result the best coverage found, which is true only inside the probes it ran. Cross-goal workload, unknown-duration estimation, recovery of an already moved occurrence, and semantic realism are outside the implementation.

## O. Reproducibility and evidence index

| Claim | Primary evidence | Independent reconstruction |
|---|---|---|
| Phase 3A–3C counts | `research-output/phase3a`, `phase3b`, `phase3c` summaries | Read the JSON. Do not rerun live calls |
| Phase 3D–3F composition, 12/30/12 and 17/43/308 | Task JSON and Phase 3F references | Recounted in this audit from those files |
| Rule-v3 and model headlines | `EXPERIMENT_HISTORY.md` and the matching `*.summary.json` | History matches the summaries it cites. v1–v2 were not rerun |
| Verifier correction leaves headlines unchanged | `research-output/task34.2/summary.json` | Offline replay, source commit `6f1791d`, 0 model calls |
| Hybrid zeros and 224/351 | `task37/full-v1/summary.json`, `report.md` | Frozen case files and call logs are present |
| MCP parity and latency | `task37/full-v1/mcp-parity.json` | 42/42, 840 pairs, 0 live attempts in that file |
| Manifest gap on `hybridRecovery.ts` | `RESEARCH_DECISIONS.md` Task 40.2 | Git blob and disk hash disagree. Manifest not rewritten |
| Product partial search and date bound | `rulePlanner.ts`, `partialRecovery.ts`, `recoveryPlanning.ts` | Source at `de51196` |
| Progress formula | `recurrenceSchedule.ts` `dashboardProgressPercent` | Re-read in this audit |
| Live L1–L3 tool sequence | Transcript `43737710` | Tool names preserved. Raw tool JSON not archived |
| Live prepare and replay | Transcripts `98d31c14` and `c8771089` | Reported database timestamps. Not re-queried here |
| Security properties | `mcpConfirm.integration.ts`, `confirmations.ts`, `tokens.ts` | Tests exist. No new execution log from this audit |

`recordedAt` on CLI runs is the timestamp passed into the runner, not an independent wall clock. The backup copy named in the history, `C:\Thesis_1\tdk-research-backup-2026-11-28`, was not opened in this audit.

## P. Recommended tables and figures for the TDK report

1. Timeline from `d805b17` to `de51196`, with exploratory iterations marked differently from Task 34.2 and Task 37.
2. Dataset table: scenarios, requested items, label source, overlap, and holdout status. State that Phase 3E is a development set.
3. One contract diagram with two columns: historical full recovery, and product version 3 partial recovery.
4. Phase 3E rule-v3 against the one-shot table in section F. Keep prompt and model in the row name.
5. Phase 3F rule against the two model rows, with `SEARCH_FAILED` separated from proven `INFEASIBLE`.
6. Task 37 method table, including the zero rescue row and the feasible-only denominator 224.
7. Verifier decision diagram: pass, fail, and unknown, with the one-minute lower bound.
8. MCP latency figure from the parity file, labelled as transport time excluding inference.
9. Live acceptance table for the two goals only, labelled as demonstrations under the product contract.
10. Confirmation sequence: prepare, human Apply, consume, replay 409.

Do not plot historical 22/43 and live 7/11 on the same axis.

## Q. Recommended TDK report structure

1. Problem and registered scope, including what was not studied.
2. Formal recovery problem, with the two contracts in separate subsections.
3. Datasets, label construction, and why Phase 3E is not a holdout.
4. Rule search, verifier, and the unknown-workload revalidation.
5. Model runs as a prompt-development sequence, then the single pinned Task 37 comparison.
6. Hybrid result, led by the zero rescue and zero improvement counts.
7. Fixture MCP parity, then the authenticated product server and human confirmation.
8. Live demonstrations L1–L7, with evidence class on each row.
9. Limitations, including search incompleteness, semantic realism, and the missing request payloads.
10. Conclusions restricted to section L.

Put Android T01–T15 in an engineering appendix. Put prompt text and schema changes in an appendix so the main text does not treat v4–v8 as six independent studies.

## R. Missing evidence and unresolved questions

Highest importance:

- No preregistered protocol or power calculation. The question list has to be reconstructed.
- Phase 3E labels were not frozen before the planner repairs and prompt edits that they later score.
- Original provider request bodies, and any dollar cost for Phases 3C and 3E, are absent.
- `hybridRecovery.ts` bytes recorded in the Task 37 manifest cannot be recovered from git.
- L3 has no fresh-agent transcript. The only preserved instruction shares a conversation with an earlier rule-planner call.
- Live L1–L5 raw tool responses and the mobile screenshots are not in `research-output`. The replay timestamps were not re-queried.
- This audit did not re-run `mcpConfirm.integration.ts`, the Android validator, or the offline replays.

Next:

- Prompt v1 and v3 have no run. Phase 3D has no model run. Phase 3C live has 2 of 13 scenarios.
- No repeated samples, so a model difference of a few items cannot be separated from one-shot noise.
- No experiment compares `recovery_dates` partial search with an exact solver. OR-Tools CP-SAT is not in the repository.
- Native inline MCP App rendering, additional AI hosts, OAuth, and public deployment were not established.
- `docs/TDK_RESEARCH_CONTEXT.md` and `docs/SMARTGOAL_CURRENT_STATE.md` are referenced by the agent guide and are not in the tree.

Lower:

- Wall-clock time for runs that took `--recorded-at` is not independently logged.
- The backup directory from 28 November was not inspected.
- Historical test pass counts before Task 34.2 are not archived.

## S. Claims that must not be made in the final report

- MCP improves model reasoning or recovery quality. The measurement shows payload parity and transport time.
- The hybrid planner recovers more occurrences than the rule planner. Verified coverage is 224/351 for both.
- Consolidation repairs invalid model plans. The stored rescue count is 0/42.
- `gpt-5.4` is better or worse than `gpt-4o-mini` as a general result. Prompt, token budget, and reasoning settings differ, and v8 reverses the v7 ordering on Phase 3E.
- Phase 3E is an independent holdout.
- `SEARCH_FAILED` proves that recovery is impossible. On Phase 3F it occurs for two cases the reference proves impossible, which shows the opposite: the search stopped.
- The product partial plan is optimal. It is the best verified candidate inside 16 probes and 2,048 nodes.
- Historical coverage and live 7/11 coverage measure the same problem.
- The external model applied the seven mathematics moves. The owner’s confirmation did.
- L3 shows an isolated model solving the task without seeing the rule solution.
- Dollar costs for the 28 November model runs. Those fields are null. Only Task 37.2 has an estimated cost.
- A motivation, learning, adherence, or ranking effect.
- OAuth, a confirmed native MCP App render, multi-host validation, or a public deployment.
- Byte-exact reproduction of the Task 37 hybrid runner from git alone.
- Novelty or superiority relative to published constraint solvers or MCP systems. No literature comparison is in the evidence.

## T. Final assessment

The completed work demonstrates a closed recovery loop. A progress snapshot identifies missed occurrences. A capped deterministic search proposes dates. An independent verifier accepts or rejects them, and it refuses to treat missing workload facts as a pass. On the frozen development and scalability sets, that rule search accounts for every author-labelled feasible occurrence it was able to finish, proves some infeasible cases, and leaves two counting-infeasible cases unproved at the node cap. Stored one-shot model plans and a hybrid consolidation step do not improve that verified coverage.

Separately, the product implements bounded partial recovery under a different workload contract, exposes it through authenticated MCP, and requires a human to apply a verified proposal. One live infeasible goal, one live 7-of-11 partial recovery, one human apply, and one consumed-confirmation rejection show that this path can run on real account data. They do not enlarge the fixture result into a model benchmark or a user-outcome study.

That is the result the report can defend.

## Part 2 — Consolidation addendum, 3 December 2026

This addendum was written after Part 1 had been recovered from the chat. It does not edit Part 1. It records findings that Part 1 did not have, and corrections that later checks made to wording. Where Part 1 and this addendum disagree, the later evidence is named. Part 1 remains the original audit.

### What Part 1 could not see

Task 41.0 searched transcripts for `without calling generate_rule_recovery_plan`. That phrase occurs in session `43737710` only. Session `6ed01e21-a376-402b-b9b9-957dde8d0e7f` says `Do not call generate_rule_recovery_plan`, does not call the rule planner, and submits seven assignments before verification. It is a `SEPARATE_SESSION_DEMONSTRATION`. It is not a `VERIFIED_ISOLATED_DEMONSTRATION`. The mathematics turn inside `43737710` remains `SAME_SESSION_CONTAMINATED_DEMONSTRATION`. The readable account is [FRESH_AGENT_EVIDENCE.md](task41.1A/FRESH_AGENT_EVIDENCE.md).

The push-up session `7e7c2551-43af-45b8-a02c-94b95b039965` finished after Part 1. It proposed 8 of 16 moves, verified 0, and returned `UNKNOWN` because workload was omitted and a blank step failed the goal-wide schedule check. Nothing was applied. The review is [UNSEEN_GOAL_EXPERIMENT.md](task41.1A/UNSEEN_GOAL_EXPERIMENT.md).

### Corrections established while the history was revised

These corrections apply to loose wording. They do not change the stored JSON.

- Feasible-only coverage follows the author label `FEASIBLE`. It does not drop a case because the search stopped. The two `SEARCH_FAILED` rows are outside 224 because their author label is `INFEASIBLE`.
- The means 12.14 and 13.10 remaining minutes are the combined 21 verified plans. Phase 3E alone is 19.62 versus 21.15 on 13 plans. Phase 3F is 0 versus 0 on 8 plans. No significance test was run. Part 1 already treats the 21-plan means as descriptive. This note fixes the phase split.
- Rule V3 stopped emitting the two invalid full-recovery candidates. The improvement is not a change in how coverage is counted.
- Prompt v2 is the complete system constant in commit `d805b17`, quoted in the history. Prompt v8 is the complete current constant, also quoted. Prompt v3 has an identifier and no body. Prompts v4–v7 were not recovered.
- Unknown duration under a numeric limit leaves workload unevaluated, unless the one-minute bound already exceeds the limit. Explicit unrestricted workload is a different input and is not blocked by a null duration.
- A verified partial subset is not, in general, a globally optimal subset. A per-step capacity bound can prove the maximum for one stated eligible set.
- Phase 3F figures describe those twelve scenarios. They are not a general scalability law.
- `SEARCH_FAILED` is not the counting proof for `overflow-28` and `halfcap-48`.

### Claims the records support

- Phase 3E rule V3: label match 30/30, verified 22/43.
- Phase 3F rule V3: label match 10/12, verified 202/308, on that constructed set.
- Task 37 rule and final hybrid: label match 40/42, verified 224/351, feasible-only 224/224.
- Consolidation rescues 0/42. Strict improvements 0/42.
- Fixture MCP parity 42/42. Warm paired overhead median 4.42 ms, inference excluded.
- Mathematics external session: reported 7/11, isolation not established. The applied 7/11 used the rule planner.
- Push-ups: 8/16 proposed, 0/16 verified, `UNKNOWN`.

### Claims that must not be made

- That any live session was a verified isolated unseen-context experiment.
- That MCP transport improved model reasoning.
- That hybrid consolidation raised verified coverage.
- That the heuristic search is globally optimal.
- That one prompt result ranks the models.
- That the slack difference is statistically significant.
- That `UNKNOWN` is a pass or a proof of infeasibility.
- That `SEARCH_FAILED` is an infeasibility proof.
- That historical full-recovery fractions and product partial recovery are the same contract.
- That Task 40.2’s read-only sentence describes HEAD. HEAD can prepare a proposal. A person still has to apply it.
- That Task 38.1’s 48-miss rejection is the current 100-item contract.

### Evidence still absent

Prompt bodies v1 and v4–v7. The v3 body. Per-version rule source. Original November provider requests and their dollar costs. Live model identifiers, raw MCP bodies, and host memory settings. A repository copy of Part 1 did not exist before this file. The chat transcript remains the source of Part 1. Screenshots of the live sessions are absent. `docs/TDK_RESEARCH_CONTEXT.md` and `docs/SMARTGOAL_CURRENT_STATE.md` were later found on disk. Part 1’s statements that they were missing describe the audit as delivered. They are historical files, ignored by Git, and they are not the current protocol.

### Reading documents written after Part 1

[EXPERIMENT_HISTORY.md](EXPERIMENT_HISTORY.md) is the accepted research narrative. [RESEARCH_DECISIONS.md](RESEARCH_DECISIONS.md) explains the decisions. [EXPERIMENT_HISTORY_DETAILED.md](EXPERIMENT_HISTORY_DETAILED.md) and both Task 37 reports were not rewritten.
