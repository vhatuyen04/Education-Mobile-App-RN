# TDK research navigation guide

First inspection: 3 December 2026, when this guide was created. A later inspection the same day, after Task 41.1B consolidation, updated the document index, the reading routes, and the handover. The earlier repository-status row is kept. This guide indexes the repository. It does not add measurements, and it does not replace `backend/research-output/EXPERIMENT_HISTORY.md` or `backend/research-output/RESEARCH_DECISIONS.md`.

## Where this file lives

`AGENTS.md` names `docs/` for the TDK research context. The first inspection did not find `docs/TDK_RESEARCH_CONTEXT.md` or `docs/SMARTGOAL_CURRENT_STATE.md` because `docs/` is ignored by Git and those files were not in the tracked tree. A later check found both files on disk. They are historical context. They are not authoritative descriptions of the current protocol or the current source. Experiment history and research decisions stay under `backend/research-output/`. This guide remains `docs/TDK_RESEARCH_NAVIGATION_GUIDE.md`.

## How to read line numbers

Source line numbers below are from the working tree at commit `de511961e91046a1948fc24d95f1199a70535ad6`, tag `tdk-implementation-final-v1`. They are the lines of that revision. They are not the line numbers of `6f1791d`, which is the `sourceCommit` stored in the Task 37 manifests. Where a later commit changed a file, the guide says so.

Do not run a freeze or experiment command against `backend/research-output/` in order to “check” a result. Several runners write the historical filenames in place. Reproduction commands are listed so they can be read. They were not executed for this guide.

# 1. Repository status

| Item | Value |
|---|---|
| Branch | `research/tdk` |
| HEAD | `de511961e91046a1948fc24d95f1199a70535ad6` |
| HEAD subject | `feat(tdk): complete secure MCP recovery and end-to-end validation` (2026-12-03 04:39 +0100) |
| Tag `tdk-implementation-final-v1` | Same commit as HEAD |
| Tag `tdk-mcp-readonly-v1` | `21be207dc25bf3d2daa117cdcae5814ea9f86b0f` |
| Task 37 `sourceCommit` | `6f1791d3b17ce17a76a0eca00e4408f67953ea27` |
| Pipeline introduction | `d805b17` (2026-11-22), Phases 3A–3C |
| Working tree at the first inspection | Untracked `backend/research-output/task41.1A/` only, before this guide. This guide was a further untracked file. No historical artefact was modified. |
| Later inspection, same day, after documentation consolidation | HEAD is still `de51196`. Documentation files were added or revised. Production source, datasets, manifests, and historical JSON were not part of that edit. Run `git status` for the current tree. Do not treat the first-inspection row as the current tree. |
| Context-file correction, same day | `docs/TDK_RESEARCH_CONTEXT.md` and `docs/SMARTGOAL_CURRENT_STATE.md` are present on disk and ignored by `.gitignore`, together with `AGENTS.md` and this guide. They are historical. The current research reading order is the history, the decisions, the audit, and this guide. |

`RESEARCH_DECISIONS.md` records that Task 37 manifest digests are SHA-256 of working-tree bytes, not Git blob ids. `hybridRecovery.ts` is the unresolved case: the manifest digest `02a600a8858e6fd002879343af6f4acc1971cb9f04e74b885bb84db9254b1953` cannot be rebuilt from Git. The current disk SHA-256 recorded there is `c369cb846d9c75548a2220b0e0a3fa1597e537401d305b70645d13fa33da2731`. Exact byte reproduction of that file is not claimed. See the Task 40.2 section of `backend/research-output/RESEARCH_DECISIONS.md`.

# 2. Research documentation

| Document | Path | What it is | What it is not |
|---|---|---|---|
| Research history | `backend/research-output/EXPERIMENT_HISTORY.md` | Accepted reading document: definitions, the mathematical formulation, datasets, methods, results, and live sessions. Read this first | A byte copy of the old log. Section 15 lists corrections against the primary artefacts |
| Detailed historical archive | `backend/research-output/EXPERIMENT_HISTORY_DETAILED.md` | Byte copy of the history before Task 41.1B. SHA-256 `ecba5770494b03d884dfe8923ce956c184c386f2aca98f1f79a58c1792b1fcd0` | A second analysis. Do not edit it to match the reading history |
| Primary raw artefacts | `backend/research-output/phase3a/` through `phase3f/`, `task34.2/`, `task37/` | Tasks, results, responses, summaries, reports, and manifests | Replaced by either history file |
| Research decisions | `backend/research-output/RESEARCH_DECISIONS.md` | Why each decision was made. Task 40.2 is kept as the historical read-only decision. A later section describes `prepare_recovery_application` at the freeze tag | A second copy of the experiment chronology |
| README TDK section | `README.md` lines 174–190, and the research commands at lines 226–233 | How the research tree is separated from the Bachelor UI, and which commands exist | The measurement record |
| Android acceptance | `RECOVERY_ANDROID_ACCEPTANCE.md` | Fifteen seeded product scenarios, isolated database, REST validator | A scientific dataset. The file contains fixture credentials. Do not copy them into the thesis. |
| Fresh-agent account | `backend/research-output/task41.1A/FRESH_AGENT_EVIDENCE.md` | Readable record of the mathematics external-planning sessions and their classes | An isolation proof |
| Push-up review | `backend/research-output/task41.1A/UNSEEN_GOAL_EXPERIMENT.md` | Separate-session demonstration and the UNKNOWN analysis. The filename is unchanged | A verified unseen-context experiment, and not a new run |
| Task 37 pilot report | `backend/research-output/task37/pilot-v1/report.md` | Immutable ten-case report, including case C18 | A summary that replaces the JSON |
| Task 37 full report | `backend/research-output/task37/full-v1/report.md` | Immutable 42-case report. It includes the pilot cases | An independent experiment on 42 new cases |
| Comprehensive Research Audit | `backend/research-output/TDK_RESEARCH_AUDIT.md` | Part 1 is the Task 41.0 chat text, preserved. Part 2 is the later addendum | A new implementation audit. Part 1 is not rewritten |
| Agent guide | `AGENTS.md` | Current instructions for the frozen tree. Ignored by Git | The 10 November architecture. Do not follow its “no tests” or “edit only `auth.ts`” rules |
| Earlier research proposal | `docs/TDK_RESEARCH_CONTEXT.md` | Original direction: recommendation, recovery interventions, and user-outcome metrics. On disk, Git-ignored | The protocol of Phases 3A–3F. Its proposals are not completed studies |
| Implementation snapshot | `docs/SMARTGOAL_CURRENT_STATE.md` | Reconstruction of 10 November 2026. On disk, Git-ignored | A verified description of the current source, including its bugs and line numbers |
| Mathematical formulation | `EXPERIMENT_HISTORY.md`, section “Mathematical formulation” | Symbols, the two contracts, the capacity bound, and a two-date example | A claim that the heuristic search is optimal |
| Known limitations | `README.md` “Known limitations”, the “Unavailable” section of `EXPERIMENT_HISTORY_DETAILED.md`, `RESEARCH_DECISIONS.md` “Unavailable” | Recorded gaps | A complete list of Task 41.1A gaps. Those are in section 11 of this guide |

The detailed archive cites an external copy at `C:\Thesis_1\tdk-research-backup-2026-11-28`. That directory was opened during the final history review. It holds the 28 November phase copies and the history of that day. It has no source tree. It records the prompt identifier `tdk-recovery-prompt-v3` and not the prompt body. `EXPERIMENT_HISTORY.md` is the Task 41.1B reading document. Its mathematical formulation is the subsection under Foundations. It does not replace the JSON and JSONL artefacts. Feasible-only coverage in that document follows the author label `FEASIBLE`. The combined slack means 12.14 and 13.10 minutes are the 21 verified plans in `task37/full-v1/summary.json`, not a Phase 3E-only subset.

# 3. Datasets

Historical phases use a full-recovery contract: every declared required item must be placed, and workload is judged across the relevant dates. The product API uses a different contract: a 14-day lookback, a 366-day horizon, at most 100 eligible misses, and workload on `recovery_dates`. Do not score a product partial plan with a historical full-recovery denominator.

## Phase 3A — manual baseline

| Role | Location |
|---|---|
| Scenario source | `backend/src/research/fixtures/pipelineFixtures.ts` (goals A–E) and `backend/src/research/experiment/manualExperiment.ts` |
| Runner | `backend/src/research/runOfflineExperiment.ts` |
| Frozen tasks | `backend/research-output/phase3a/phase3a-manual.tasks.json` |
| Proposals | `backend/research-output/phase3a/phase3a-manual.proposals.json` |
| Results | `backend/research-output/phase3a/phase3a-manual.results.jsonl` |
| Summary | `backend/research-output/phase3a/phase3a-manual.summary.json` |
| Git | `d805b17` |
| Validation test | No phase3a dataset test. Pipeline behaviour is `backend/test/recoveryPipeline.test.ts` |

Thirteen scenario ids: `goal-a-valid-recovery`, `goal-a-after-deadline`, `goal-a-past-date`, `goal-a-done-dropped`, `goal-a-unknown-step`, `goal-a-duplicate-activity`, `goal-b-workload`, `goal-b-time-conflict`, `goal-a-missing-constraints`, `goal-d-ambiguous-schedule`, `goal-a-constraints-without-recovery`, `goal-c-off-schedule-completion`, `goal-e-synthetic-conflict`.

There is no expected-feasibility field that the history treats as comparable. The history marks expected comparison `unavailable`. Date verdicts stored after standardisation: PASS 4, FAIL 6, UNKNOWN 3. Required items 19, covered 9. No separate reference-assignment file and no manifest hash for this phase.

Documented command, from the runner comment: `npx tsx src/research/runOfflineExperiment.ts --recorded-at 2026-11-22T00:18:00.000Z`. The default output directory is `research-output/phase3a`. The README example sends a copy to `tmp/tdk-manual`. Use a copy directory.

## Phase 3B — early rule baseline

Same 13 frozen tasks. Runner `backend/src/research/runRuleExperiment.ts`, which calls `evaluateRuleTasks` in `backend/src/research/experiment/ruleExperiment.ts`. Outputs: `phase3b-rule.tasks.json`, `phase3b-rule.results.jsonl`, `phase3b-rule.summary.json`. Git `d805b17`.

The summary is the early planner: PLAN_GENERATED 2, INSUFFICIENT_INFORMATION 11, INFEASIBLE 0, raw and verified coverage 0/19. The history reconstructs that this planner did not receive step durations. There is no later rerun of these 13 tasks. Documented command: `npx tsx src/research/runRuleExperiment.ts --recorded-at 2026-11-22T00:35:00.000Z`. Default output is `research-output/phase3b`.

## Phase 3C — mock and two-scenario live smoke

Dataset id `frozen-phase3a-scenarios`, the Phase 3A tasks. Runner `backend/src/research/runLlmExperiment.ts`. Mock files `phase3c-llm-mock.*`. Live files `phase3c-llm-live.*`. Git `d805b17`.

The live file contains only `goal-d-ambiguous-schedule` and `goal-b-workload`. The runner comment caps `--live` at two scenarios, and the source constant `LIVE_SCENARIO_IDS` names those two. Prompt name stored in the summaries: `tdk-recovery-prompt-v2`. Model on the live summary: `gpt-4o-mini`. Cost null. No raw provider body beyond the stored results. Prompt v2 text is not in the current source.

Documented commands are in the runner header. `--mock` does not call a model. `--live` reads `OPENAI_API_KEY`. Do not point `--out` at the preserved `phase3c` directory.

## Phase 3D — first labelled workload set, used while the planner was being corrected

| Role | Location |
|---|---|
| Definition and labels | `backend/src/research/fixtures/phase3dScenarios.ts` |
| Bound function | `workloadBoundFor`, line 340 |
| Freeze script | `backend/src/research/freezePhase3dDataset.ts` |
| Frozen tasks | `backend/research-output/phase3d/phase3d-scenarios.tasks.json` |
| Rule-v0 results | `phase3d-rule.summary.json`, `phase3d-rule.results.jsonl` |
| Runner | `backend/src/research/runPhase3dRule.ts` |
| Test | `backend/test/phase3dDataset.test.ts` |
| Git of the frozen files | `6f1791d` |

Recorded at `2026-11-27T23:52:00.000Z`, as-of `2026-11-21`, 12 scenarios. Labels are author workload bounds, not planner outputs. The file header states that a null duration or a null daily limit is `NOT_EVALUABLE`. Stored bound counts in the rule summary: FEASIBLE 5, INFEASIBLE 3, NOT_EVALUABLE 4.

Ids: `daily-feasible`, `daily-infeasible-workload`, `daily-missing-duration`, `daily-approaching-deadline`, `daily-deadline-too-tight`, `weekly-many-days`, `monthly-many-days`, `monthly-infeasible-workload`, `custom-dates`, `mixed-schedules-mixed-durations`, `ambiguous-weekly`, `conflicting-schedule`.

No reference-assignment file. No LLM run. The rule summary sets `durationReadFromSnapshot` false. Nine scenarios are named `planner_ignores_taskDurationMinutes`. Planner INFEASIBLE count is 0. This run was not repeated after the planner learned durations. The freeze script writes `research-output/phase3d` and refuses to write into 3A–3C. Do not run it against the preserved file.

## Phase 3E — development and prompt-tuning set

`phase3eScenarios.ts` function `reusedTasks` (line 323) copies all 12 Phase 3D tasks and marks `unverified: ['availability']`. Eighteen further scenarios are defined in the same file. Frozen tasks: `backend/research-output/phase3e/phase3e-scenarios.tasks.json`, recorded at `2026-11-28T02:40:00.000Z`, 30 scenarios, as-of `2026-11-21`. Validator: `validatePhase3eDataset` at line 339. Test: `backend/test/phase3eDataset.test.ts`. Freeze: `freezePhase3eDataset.ts`, which refuses to write into 3A–3D.

Added ids: `unavailable-saturday`, `unavailable-specific-dates`, `unavailable-no-open-day`, `blocked-weekday-and-date`, `limit-30-separate-days`, `limit-50-shared-day`, `limit-zero`, `mixed-existing-room`, `mixed-durations-two-steps`, `existing-only-day-exceeds`, `backtrack-mixed-load`, `duration-exceeds-limit`, `deadline-already-past`, `one-day-two-recoveries`, `missing-workload-limit`, `unspecified-availability`, `partial-step-duration`, `ambiguous-explicit-empty`.

Every task has `requiredRecovery` and `expectedFeasibility`. The label is written by the author. `backtrack-mixed-load` sets `requiresBacktracking`. There is no separate reference-solution file for Phase 3E. The history states that prompt versions v4 through v8 were tuning iterations on this same set. It is a development set. It is not a holdout.

Phase 3E rule outputs and the LLM outputs are listed in section 6. Task 37 maps these 30 scenarios to cases `C01`–`C30` in frozen file order (`runTask37Full.ts` lines 30–36).

## Phase 3F — twelve constructed scenarios, 308 required misses, built after Phase 3E

Separate 12 scenarios. They do not reuse Phase 3D or 3E ids. Definition: `backend/src/research/fixtures/phase3fScenarios.ts`. Validator: `validatePhase3fDataset` at line 473. Test: `backend/test/phase3fDataset.test.ts`. Freeze: `freezePhase3fDataset.ts`, which writes tasks and references separately and refuses to write into 3A–3E.

Frozen tasks: `backend/research-output/phase3f/phase3f-scenarios.tasks.json`. References: `backend/research-output/phase3f/phase3f-scenarios.references.json`. The freeze header sets `excludedFromPlannerInputs: true`. Recorded at `2026-11-28T05:04:07.163Z`, as-of `2026-11-21`.

| Id | Label | Evidence kind in the fixture |
|---|---|---|
| `backtrack-17` | FEASIBLE | `assignment` |
| `fit-4` | FEASIBLE | `assignment` |
| `mix-8` | FEASIBLE | `assignment` |
| `oversize-10` | INFEASIBLE | `item_exceeds_daily_limit` |
| `pigeon-20` | INFEASIBLE | `same_step_exceeds_dates` |
| `fit-24` | FEASIBLE | `assignment` |
| `overflow-28` | INFEASIBLE | `exclusive_days_exceed_dates` |
| `tight-32` | FEASIBLE | `assignment` |
| `fit-36` | FEASIBLE | `assignment` |
| `weekend-40` | FEASIBLE | `assignment` |
| `backtrack-41` | FEASIBLE | `assignment` |
| `halfcap-48` | INFEASIBLE | `exclusive_days_exceed_dates` |

Eight labels are feasible by a constructed assignment. Four are infeasible by a counting argument. `overflow-28` and `halfcap-48` are infeasible by counting. A planner `SEARCH_FAILED` on those two is not a discovery of a feasible plan, and it is not the counting proof. Task 37 maps these 12 scenarios to `C31`–`C42`.

## Which set was used for what

| Use | Dataset |
|---|---|
| Manual baseline | Phase 3A |
| First rule and first LLM smoke | Phase 3A tasks, as Phases 3B and 3C |
| Planner development before durations were read | Phase 3D rule-v0. Not rerun |
| Planner iterations v1, v2, v3 and all prompt tuning | Phase 3E. The same 30 scenarios |
| Scalability, after the 3E prompts existed | Phase 3F |
| Offline verifier replay | Phase 3E and 3F stored candidates, Task 34.2 |
| Comparative Rule / LLM / Hybrid evaluation | All 42 frozen tasks, Task 37.2. The ten-case pilot is a purposive subset |

No dataset manifest with a content hash exists before Task 37. Task 37 stores SHA-256 of the frozen task files inside `task37/full-v1/manifest.json` and `task37/pilot-v1/manifest.json`.

# 4. Algorithms

Historical research code plans a declared required set and returns a full plan or no plan. Product code can return a verified subset after full recovery is infeasible. Both call `verifyRecoveryPlan` and `planRuleRecovery`.

## Shared progress and verification

| Component | File | Function | Lines at `de51196` | Input | Output | Role |
|---|---|---|---|---|---|---|
| Recovery context | `backend/src/goals/recoveryContext.ts` | `loadRecoveryContext` | 14–64 | Owner, goal, clock | Snapshot, eligible misses, fingerprint | Product. Lookback 14, horizon 366, item limit 100 (lines 8–10). Fingerprint at line 53. Research fixtures do not use this loader |
| Public context | same | `publicRecoveryContext` | 105 | Full context | Context without fingerprint | MCP and API responses |
| Move overlay | same | `overlayRecoverySnapshot` | 82 | Snapshot, moves | Snapshot with sources removed and targets inserted | Product projection |
| Snapshot build | `backend/src/goals/progressSnapshot.ts` | `buildProgressSnapshot` | 226 | Goal, steps, completions, as-of, horizons | Occurrences and step classes | Research fixtures and product both use it |
| Schedule class | same | `classifySchedule` | 417 | One step | `scheduled`, `unscheduled`, or `ambiguous` | Blank repeat and blank due date return `unscheduled` at lines 432–435 |
| Occurrence expansion | same | loop inside `buildProgressSnapshot` | 313–325 | Classified steps | One occurrence per definite scheduled date | A step with `schedule === null` is skipped at line 317 |
| Missed status | same | `statusFor` | 595 | Civil date, as-of | Occurrence status | Dates before as-of can be missed |
| Repeat selection | `backend/src/goals/recurrenceSchedule.ts` | `selectedRepeatDays` | 141 | Stored step | Weekday or month-day list | `repeatDays` wins, otherwise `repeatDay` |
| Progress percent | same | `dashboardProgressPercent` | 565–628 | Steps, completions, deadline | 0–100 | Each recovery move decreases expected when the missed date is inside the window and increases it when the recovery date is inside the window (lines 599–603). Completions count only on a date the step is still scheduled |
| Verifier | `backend/src/goals/verifyRecoveryPlan.ts` | `verifyRecoveryPlan` | 102 | Snapshot, plan, constraints | Checks, violations, date verdict | Shared by research and product |
| Schedule check | same | filter and `SCHEDULE_KNOWN` check | 424–426 and 547–559 | Steps | `PASS` or `NOT_EVALUATED` | If `requiredRecovery` is present, every step is checked. One non-scheduled step blocks the goal |
| Workload check | same | `resolvedDailyLimit` and `WORKLOAD` | 387–388, 534–545, 588 | Constraints, durations | `PASS`, `FAIL`, or `NOT_EVALUATED` | No numeric limit and no explicit `UNRESTRICTED` status stays unevaluated. The one-minute lower bound runs only when a limit exists |
| Verdict | same | aggregation and `rollup` | 563–586 | Checks | `FAIL`, else `UNKNOWN`, else `PASS` | `TIME_CONFLICT` is removed from the date verdict |
| Date-level record | `backend/src/research/experiment/experimentRunner.ts` | `dateLevelRecord` | 22–31 | Verifier result | Date verdict and codes | Research metric. Time-overlap codes are dropped |
| Coverage count | `backend/src/research/experiment/coverage.ts` | `measureRecoveryCoverage` | 21 | Required items, plan, as-of | Covered and uncovered | Does not consult deadline or workload. Research coverage is not the verdict |

`UNKNOWN` is never `PASS`. Verified coverage in the product report is 0 unless `dateVerdict` is `PASS` (`reportRecovery` in `backend/src/mcp/tools.ts`, lines 66–78).

## Historical rule search

File: `backend/src/research/rulePlanner.ts`. Entry: `planRuleRecovery` at line 49. Outcomes at line 30: `PLAN_GENERATED`, `INSUFFICIENT_INFORMATION`, `INFEASIBLE`, `SEARCH_FAILED`.

| Piece | Function | Lines | Behaviour |
|---|---|---|---|
| Node cap and horizon | constants | 17–18 | 256 nodes, 366 candidate days |
| Missing inputs | `missingConstraints` | 337 | Deadline, limit, duration, schedule, availability |
| Non-scheduled steps | `scheduleBlockers` | 349–366 | Every step with `occurrenceStatus !== 'scheduled'` is ambiguous, including steps outside the required set |
| Preserved work | `preservedByStep` | 369 | DONE and non-required TODO or FUTURE dates stay occupied |
| Greedy order | `orderRecovery` | 383–406 | Fewest feasible dates, then longer duration, then missed date, then step id |
| Date count | `feasibleDateCount` | 408 | Open dates for one item |
| Prefix bound | `longestFeasiblePrefix`, `prefixFits` | 443 and 451 | A prefix that cannot fit is not searched as a full plan |
| Past overload | `pastOverload` | 473 | Existing load already over the cap |
| Search | `searchAssignments` | 520 | Earliest date first, backtrack, stop at `maxSearchNodes` |
| Plan build | `buildPlan` | 574 | Activities only for a complete placement |
| Classification | returns inside `planRuleRecovery` | 75, 152, 176, 192, 281, 329 | `INSUFFICIENT_INFORMATION` for missing inputs. `INFEASIBLE` only for a finished bound or a finished search. `SEARCH_FAILED` at the node cap. A partial placement is recorded with `plan: null` |

The current file is the later planner. Phase 3D `phase3d-rule.summary.json` is an earlier planner state and must not be described as this function’s output. The history says no planner version string is stored in the summaries. The names rule-v1, rule-v2, and rule-v3 are file names, not strings inside the planner.

Tests: `backend/test/rulePlanner.test.ts`, `backend/test/verifyRecoveryPlan.test.ts`.

## Historical LLM, hybrid, and scoring

| Piece | File | Function | Lines | Role |
|---|---|---|---|---|
| Prompt v8 | `backend/src/research/llm/recoveryPrompt.ts` | `RECOVERY_SYSTEM_PROMPT`, `buildInitialMessages` | 15–24 and 40 | Current research prompt only |
| Scheduling view | `backend/src/research/llm/schedulingContext.ts` | `buildSchedulingContext` | 17 | Eligible dates and remaining minutes. A null means the fact is unknown |
| Parser | `backend/src/research/llm/parseRecoveryPlan.ts` | `parseRecoveryPlan`, `mapRecoveryItems` | 23 and 63 | Rejects unknown ids and invalid dates. Does not repair them |
| Merge | `backend/src/research/llm/mergeRecoveryAssignments.ts` | `mergeRecoveryAssignments` | 13 | Puts DONE history and unaffected occurrences back around model assignments |
| One-shot and verified loop | `backend/src/research/llm/llmRecoveryLoop.ts` | `runLlmRecovery`, `runPairedLlmMethods` | 91 and 309 | Dataset id still says `frozen-phase3a-scenarios` at line 24. Maximum generations 3 at line 25 |
| Client | `backend/src/research/llm/llmClient.ts` | `createOpenAiRecoveryClient` | 46–56 and 83 | Temperature 0. Max output 2000. Reasoning models use `max_completion_tokens` at least 16000 and default effort `medium` |
| Hybrid | `backend/src/research/hybridRecovery.ts` | `createHybridPlanner` | 90 | A is the rule tool, B is one direct request, C is one consolidation request |
| Slack score | same | `makeScorer` | 36 | Minimum remaining minutes, then deadline buffer in civil days |
| Selection | same | `bestCandidate` | 66–77 | A metric is used only when every candidate has it. Ties keep the earlier of A, then B, then C |
| Prompt id | same | `HYBRID_PROMPT_VERSION` | 9 | `tdk-hybrid-v1` |

Consolidation does not change the verifier. A provisional `UNKNOWN` candidate is recorded separately and adds no verified coverage. The research runner does not apply plans.

## Product planning, which the historical runs did not use

| Piece | File | Function | Lines | Role |
|---|---|---|---|---|
| Per-step date bound | `backend/src/goals/recoveryPlanning.ts` | `findDateShortfalls` | 19 | Dates in range that are not blocked and not already occupied by that step. If available dates are fewer than required items, full recovery of that step is impossible |
| Product planner | same | `recoveryPlanner` | 52 | Shadows recovered steps so background work stays existing load. Default workload scope `recovery_dates` (line 54) |
| Check | same | `check` inside `recoveryPlanner` | 81–123 | Maps assignments, verifies, counts coverage only on `PASS` |
| Rule call | same | `runRule` | 125 | Returns `INFEASIBLE` with reason `step_exceeds_available_days` before search when the date bound fails |
| External moves | same | `verifyRecoveryMoves` | 224 | Verifies a submitted subset. `SCHEDULE_KNOWN` still sees every projected step |
| Partial search | `backend/src/goals/partialRecovery.ts` | `searchPartialRecovery` | 16 | After full recovery is infeasible. Probe limit 16 and node limit 2048 (lines 5–6). Not an optimality proof |
| API | `backend/src/routes/recovery.ts` | `createRecoveryRouter` | 163, routes 192, 198, 270 | Mounted at `/auth/goals/:goalId/recovery` from `auth.ts` line 840 |
| Apply and fingerprint | same | `commitRecoveryApplication` | 105–134 | Recomputes context. Fingerprint mismatch is HTTP 409 “Recovery context changed”. A non-`PASS` plan is HTTP 409 “Recovery plan is no longer applicable” |
| Proposal lifetime | same | `RECOVERY_APPLICATION_TTL_MS` | 73 | 15 minutes |

# 5. Models and prompts

The current source contains one direct prompt, `tdk-recovery-prompt-v8`, and one hybrid prompt, `tdk-hybrid-v1`. Prompt v2 is in commit `d805b17`. Prompt v8 is quoted in full from the current source. Prompts v1 and v4–v7 are not in Git. The 28 November backup names v3 and does not contain its text. `EXPERIMENT_HISTORY.md` marks v2 and v8 as complete system-prompt constants and v4–v7 as documented behaviour.

| Version | Recoverable text | Recorded use |
|---|---|---|
| v1 | No source and no run | History lists it under Unavailable |
| v2 | Complete system-prompt constant in commit `d805b17`, quoted in `EXPERIMENT_HISTORY.md` | Mock and the two-scenario live run. Model `gpt-4o-mini`, temperature 0 |
| v3 | No source and no run | History: no stored run used `tdk-recovery-prompt-v3` |
| v4 | Description only | Phase 3E `phase3e-llm-v1.*`, `gpt-4o-mini`, temperature 0, JSON, 2000 tokens, one request, no repair |
| v5 | Description only | `phase3e-llm-v2.*`, same client settings |
| v6 | Description only | `phase3e-llm-v3.*`. Model returns assignments. Backend merges history |
| v7 | Description only | `phase3e-llm-v4.*` (`gpt-4o-mini`), `phase3e-llm-gpt-4.1.*`, `phase3e-llm-gpt-5.4.*`, and Phase 3F `phase3f-llm-v7-gpt-5.4.*` |
| v8 | Complete constant in `recoveryPrompt.ts` lines 24–34, quoted in full in `EXPERIMENT_HISTORY.md` | Phase 3E v8 trio, Phase 3F mini v8, and the Task 37 historical comparator |
| hybrid v1 | `hybridRecovery.ts` | Task 37 independent B and consolidation C. The manifest calls the independent prompt `v8-system+hybrid-v1-projected-context` |

Client settings in current `llmClient.ts`: temperature 0 for models that accept it; `gpt-5` and `o`-series omit temperature and send `reasoning_effort`, default `medium`. Phase 3E and 3F summaries are the record of which setting each run used. Dollar cost is null on every Phase 3C, 3E, and 3F summary. Task 37 is the run with an estimated cost.

Provider adapter: `createOpenAiRecoveryClient` in `llmClient.ts`. Research recovery uses `RECOVERY_OPENAI_API_KEY` when set, otherwise `OPENAI_API_KEY`, and `RECOVERY_OPENAI_MODEL`. The README says the recovery route defaults to `gpt-4o-mini-2024-07-18`. Task 37 pinned that snapshot. Earlier Phase 3E files say `gpt-4o-mini` without a dated snapshot. Do not treat those names as the same pinned model.

Structured output for v8 is the schema string in `RECOVERY_SYSTEM_PROMPT`: `feasibility` plus `assignments` of `itemId` and `recoveryDate`. There is no separate JSON Schema file.

# 6. Experimental results

The reading history explains the metrics and links each summary. Per-run diagnostics, timestamps, and tokens remain in `EXPERIMENT_HISTORY_DETAILED.md`. This section is the file index. Raw provider request payloads for the November runs are not stored. Response JSONL files are the preserved replies where the history says a responses file exists.

| Experiment | Runner | Input | Configuration as recorded | Raw and per-scenario | Summary | Report | Manifest | Commit or tag |
|---|---|---|---|---|---|---|---|---|
| 3A manual | `runOfflineExperiment.ts` | 13 manual scenarios | `recordedAt` `2026-11-22T00:18:00.000Z`, method `manual` | `phase3a-manual.results.jsonl`, proposals file | `phase3a-manual.summary.json` | History section “2026-11-22” | None | `d805b17` |
| 3B rule | `runRuleExperiment.ts` | Same tasks | `2026-11-22T00:35:00.000Z` | `phase3b-rule.results.jsonl` | `phase3b-rule.summary.json` | History | None | `d805b17` |
| 3C mock | `runLlmExperiment.ts --mock` | Same tasks | Prompt v2, empty plan, `2026-11-22T00:57:00.000Z` | `phase3c-llm-mock.results.jsonl` | `phase3c-llm-mock.summary.json` | History | None | `d805b17` |
| 3C live | `runLlmExperiment.ts --live --max-scenarios 2` | Two ids only | `gpt-4o-mini`, prompt v2, `2026-11-22T01:25:00.000Z` | `phase3c-llm-live.results.jsonl` | `phase3c-llm-live.summary.json` | History | None | `d805b17` |
| 3D rule-v0 | `runPhase3dRule.ts` | `phase3d-scenarios.tasks.json` | `2026-11-27T23:57:00.000Z`, durations not read | `phase3d-rule.results.jsonl` | `phase3d-rule.summary.json` | History | None | `6f1791d` |
| 3E rule-v1 | `runPhase3eRule.ts` | `phase3e-scenarios.tasks.json` | `2026-11-28T02:50:00.000Z` | `phase3e-rule-v1.results.jsonl` and the unsuffixed `phase3e-rule.results.jsonl` | matching summaries | History | None | `6f1791d` |
| 3E rule-v2 | Same runner after planner edits. The v2 files were copied aside | Same tasks | `2026-11-28T02:57:42.484Z` | `phase3e-rule-v2.results.jsonl` | `phase3e-rule-v2.summary.json` | History | None | Not a separate stored commit message for the copy |
| 3E rule-v3 | Same runner after further edits | Same tasks | `2026-11-28T03:28:43.399Z`, node cap 256 | `phase3e-rule-v3.results.jsonl` | `phase3e-rule-v3.summary.json` | History | None | Current planner file is later than this run |
| 3E v3 date coverage | None. Calculated from the v3 JSONL | v3 results | Planner not rerun | `phase3e-rule-v3.date-coverage.json` | That file | History | None | — |
| 3E prompt v4–v8 and model variants | No dedicated runner file beyond `llmRecoveryLoop.ts`. The history records one-shot calls | Same 30 tasks | See section 5. Temperature 0 except `gpt-5.4`, where temperature is omitted and effort is `medium` | `phase3e-llm-*.results.jsonl` and `phase3e-llm-*.responses.jsonl` | matching `summary.json` | History lines 39–57 | None | Artefacts at `6f1791d` and later history edits |
| 3F rule-v3 | Not a separate runner name in the history. Results are the stored JSONL | 12 Phase 3F tasks | Node cap 256, `2026-11-28T05:07:03.033Z` | `phase3f-rule-v3.results.jsonl` | `phase3f-rule-v3.summary.json` | History lines 59 | None | — |
| 3F mini v8 and gpt-5.4 v7 | Stored one-shot outputs | Phase 3F tasks. References were not inputs | Prompt and model in the filenames | `phase3f-llm-*.results.jsonl` and `responses.jsonl` | matching summaries | History lines 61–63 | None | — |
| Task 34.2 | `backend/src/research/revalidateTask34_2.ts` | Frozen 3E and 3F tasks plus historical JSONL | Offline. `modelCalls` 0 in the design. Search cap 256 | `backend/research-output/task34.2/*.revalidated.results.jsonl` | `task34.2/summary.json` | History lines 129–155 | Hashes inside `summary.json` | History says the writer was run with `node --import tsx src/research/revalidateTask34_2.ts 2026-11-30T20:50:13.169Z --write`. `--write` refuses to replace an existing version directory. Omit `--write` for a dry run. Do not rerun `--write` |
| Task 37 pilot | `backend/src/research/runTask37.ts` | Ten cases from 3E and 3F | `freeze`, `offline`, `capture`, `replay`, `score` | `task37/pilot-v1/cases/`, `calls/` | `pilot-v1/summary.json` | `pilot-v1/report.md` | `pilot-v1/manifest.json` | `sourceCommit` `6f1791d` |
| Task 37.2 | `backend/src/research/runTask37Full.ts` | `C01`–`C42` | Model `gpt-4o-mini-2024-07-18`, temperature 0, JSON, 2000 tokens, 0 retries, 72-attempt ceiling, node cap 256 | `task37/full-v1/cases/`, `calls/`, `case-scores.jsonl` | `full-v1/summary.json` | `full-v1/report.md` | `full-v1/manifest.json` | Same `sourceCommit`. Commands: `freeze`, `offline`, `reuse-pilot`, `capture`, `replay`, `score` |
| MCP parity and latency | `replay` / `benchmark` inside `runTask37Full.ts` | The 42 captured workflows | Direct dispatch and the fixture stdio server | `task37/full-v1/mcp-parity.json` | History lines 172 | `report.md` | Manifest | Transport only |

Headline figures, taken from the detailed archive and explained in the reading history. They were not recomputed here:

- Phase 3E rule-v3: feasibility 30/30, date PASS 13, notRun 17, verified coverage 22/43.
- Phase 3E best stored one-shot verified coverage: `gpt-5.4` prompt v7, 18/43. Prompt v8 on the same model family: verified 3/43.
- Phase 3F rule-v3: feasibility matches 10/12, verified 202/308. Proven `INFEASIBLE`: `oversize-10` (0 nodes) and `pigeon-20` (12 nodes). `SEARCH_FAILED` at 256 nodes: `overflow-28` and `halfcap-48`.
- Phase 3F `gpt-5.4` prompt v7: verified 202/308, and `pigeon-20` was labelled feasible and failed verification. `gpt-4o-mini` prompt v8: verified 4/308.
- Task 34.2: every feasibility, verdict, and coverage figure in its table is unchanged from the historical row. Two Phase 3E diagnostics moved from `STEP_DURATION` into `WORKLOAD` and stayed `UNKNOWN`.
- Task 37.2: Rule and Final Hybrid both 40/42 feasibility matches and 224/351 verified coverage, which is 224/224 of the independently feasible items. Consolidation rescues 0. Strict improvements 0. Four provisional `UNKNOWN` proposals add no verified coverage. Tokens 185152 input and 8943 output. Estimated cost 0.02830 USD, of which 0.02030 USD is incremental beyond the pilot. Pilot estimated cost 0.00800 USD is in `RESEARCH_DECISIONS.md`.
- MCP: 42/42 replay parity. Cold median 666.93 ms over five samples. Warm paired overhead median 4.42 ms, p95 9.54 ms, over 840 pairs, inference excluded.

The November one-shot runs have `estimatedCostUsd` null. Do not invent a dollar cost for them.

# 7. Product MCP and live demonstrations

## Two servers

| Server | Path | Name | Tools | Writes |
|---|---|---|---|---|
| Research fixture | `backend/src/research/mcp/server.ts` and `service.ts` | `smartgoal-research` | `get_recovery_context`, `generate_rule_recovery_plan`, `verify_recovery_plan` (`service.ts` lines 129–131) | None. `readOnlyHint: true` at line 149. Cases `C01`–`C42` from the two frozen task files. No database and no model key |
| Product | `backend/src/mcp/http.ts` mounted at `/mcp` by `serverFactory.ts` lines 15–16 | `smartgoal` | `list_goals`, `get_recovery_context`, `generate_rule_recovery_plan`, `verify_recovery_plan`, `prepare_recovery_application` (`tools.ts` lines 165–189) | Prepare stores a pending confirmation. It does not insert `GoalRecoveryMove` |

Start the fixture server with `npm run research:mcp` from `backend/`. It waits for a stdio client. Test: `npm run test:mcp`, which runs `backend/test/researchMcp.test.ts`.

Product authentication is a revocable `sgmcp_` token (`tokens.ts` lines 4–11). Read scopes are `goals:read` and `recovery:compute`. Write scope `recovery:write` is optional at issue time (`includeWrite` on `issueMcpToken`, line 59). TTL is 30 days. This is not OAuth. `RESEARCH_DECISIONS.md` Task 40.2 describes the read-only checkpoint at tag `tdk-mcp-readonly-v1`. HEAD adds preparation. Use the source at HEAD for the confirmation claim, and use Task 40.2 only for the read-only checkpoint.

## Confirmation path at HEAD

| Step | File | Function | Lines | What it does |
|---|---|---|---|---|
| Prepare gate | `backend/src/mcp/tools.ts` | `createProductTools` | 315–328 | Requires `recovery:write`. If `dateVerdict` is not `PASS`, returns `prepared: false` and no `confirmUrl` |
| Store | `backend/src/mcp/confirmations.ts` | `storeRecoveryConfirmation` | 83 | Pending row bound to the credential. Expiry uses the 15-minute TTL |
| Browser page | `backend/src/routes/recoveryConfirmationPage.ts` | `createRecoveryConfirmationPage` | 110–117 | Signed-in page lists step text, missed date, recovery date, and whether every eligible miss is covered, then an Apply button |
| Apply | `backend/src/mcp/confirmations.ts` | `applyOwnedConfirmation` | 113–148 | Row lock, then `commitRecoveryApplication`, then `consumedAt`. A second submit is HTTP 409 “Recovery proposal is no longer applicable” |
| Fingerprint | `backend/src/routes/recovery.ts` | `commitRecoveryApplication` | 123 | Recomputed context must match the token |
| Card resource | `backend/src/mcp/card.ts` | `RECOVERY_CARD_URI` | 1–2 | `ui://smartgoal/recovery-confirmation`, MIME `text/html;profile=mcp-app`. Declaration is source. Live inline rendering is not a stored observation |
| Tests | `backend/test/mcpHttp.integration.ts`, `backend/test/mcpConfirm.integration.ts` | — | — | Source tests for scope, read-only rejection, CSRF, origin, cookie, and no schedule write on prepare. Not re-run for this guide |

`generate_rule_recovery_plan` in the product tool calls `searchPartialRecovery` only after the full probe is `INFEASIBLE` (`tools.ts` line 277). That partial search is product behaviour. The historical fixture tool does not call it.

## Evidence classes for live work

| Claim | Class | Where to look | Limit |
|---|---|---|---|
| Fixture tools and parity | Historical execution | `task37/full-v1/mcp-parity.json` | Transport on identical calls. Not a reasoning effect |
| Product route shapes | Source | `recovery.ts`, `tools.ts`, `confirmations.ts` | Line numbers are `de51196` |
| Security tests exist | Source | the two integration files | Pass counts are not archived in `research-output`. History says historical test pass counts are unavailable |
| Android T01–T15 | Acceptance script | `RECOVERY_ANDROID_ACCEPTANCE.md`, `backend/test/recoveryAndroid.ts`, `backend/test/recoveryAndroidFixtures.ts` | Product acceptance, not a benchmark |
| Mathematics 7/11 | Live assistant report, indexed | `FRESH_AGENT_EVIDENCE.md` | Separate session. Not isolated. The trace has two verification calls |
| Push-up 8 proposed, 0 verified | Live assistant report plus current rows, indexed | `UNSEEN_GOAL_EXPERIMENT.md` | Separate session. Not isolated. `UNKNOWN` is the contract |

No screenshot archive was found under `backend/research-output/`. Raw MCP tool bodies for the live sessions are not in the repository. The transcripts sit outside Git, at the paths named in the two Task 41.1A files.

## Task 41.1A evidence

### Fresh-agent sessions

Index: `backend/research-output/task41.1A/FRESH_AGENT_EVIDENCE.md`.

| Session | Created (UTC) | Classification in that file |
|---|---|---|
| `6ed01e21-a376-402b-b9b9-957dde8d0e7f` | 2026-12-03T02:23:46.260Z | `SEPARATE_SESSION_DEMONSTRATION` |
| `4f4999c1-a127-452c-9f51-783d5a9dc313` | 2026-12-03T03:02:46.141Z | `SEPARATE_SESSION_DEMONSTRATION` |
| `43737710-0ef0-48de-8b68-efd112e1cf47`, turn at 03:21 UTC+1 | 2026-12-03T02:12:52.171Z | `SAME_SESSION_CONTAMINATED_DEMONSTRATION` |
| `98d31c14-486b-452d-a81c-3f920cf97b95` | 2026-12-03T03:21:46.283Z | Not an independent-planning candidate. It called `generate_rule_recovery_plan` |

No session is `VERIFIED_ISOLATED_DEMONSTRATION`.

The primary transcript path recorded in the index is `agent-transcripts/6ed01e21-a376-402b-b9b9-957dde8d0e7f/6ed01e21-a376-402b-b9b9-957dde8d0e7f.jsonl`, with metadata `sessions/6ed01e21-a376-402b-b9b9-957dde8d0e7f/meta.json`. Those paths are outside this Git working tree. The assistant’s final text says `PASS`, 7 of 11, mathematics 3 of 7, literature 4 of 4, and one verification attempt. The trace contains two `verify_recovery_plan` calls of the same seven moves. The first is described by the assistant as an argument-shape rejection. `get_recovery_context` does not attach a rule plan (`tools.ts` context tool around lines 229–236). Identical dates do not prove copying. Absence of the rule planner does not prove isolation, because session `43737710` had already displayed the same seven assignments about one minute earlier. Model id, raw tool JSON, and host memory settings are absent.

### Push-up session

Index: `backend/research-output/task41.1A/UNSEEN_GOAL_EXPERIMENT.md`.

Session `7e7c2551-43af-45b8-a02c-94b95b039965`, created 2026-12-03T11:42:47.840Z. Classification in that file: `SEPARATE_SESSION_DEMONSTRATION`. It is not a genuinely isolated unseen-goal experiment. Session `43737710` had already called `get_recovery_context` for goal `9a1b96dd-2a8f-46ad-9e59-155a0806dd8f`.

The first turn halted on the unsubstituted placeholder `[INSERT GOAL NAME]`. That halt is a setup error. The planning turn submitted one candidate and one evaluated `verify_recovery_plan` call. Eight assignments were proposed for 16 requested occurrences. The assistant reports `UNKNOWN`, unevaluated checks `WORKLOAD` and `SCHEDULE_KNOWN`, no violation codes, and 0 verified. The rule planner and `prepare_recovery_application` were not called.

Established causes, from the frozen verifier plus the stored goal rows:

- `SCHEDULE_KNOWN` is unevaluated because product verification passes `requiredRecovery`, so every step is checked (`verifyRecoveryPlan.ts` lines 424–426 and 547–559). Step `New step` (`6f338bae-81ff-4c1d-8ec3-e75742ff1fb4`) has no repeat and no due date, so `classifySchedule` returns `unscheduled` (lines 432–435). The daily, custom, and Sunday steps are formally scheduled. The agent could describe them because they have occurrences. The raw tool sentence that would name the step id was not archived.
- `WORKLOAD` is unevaluated because the call sent neither `dailyWorkloadLimitMinutes` nor availability with workload status `UNRESTRICTED` (lines 387–388 and 534–545). That is an omitted setting. It is not an explicit unrestricted setting. All four stored durations are null. They do not decide this call, because the minute loop runs only when a limit exists. A later numeric limit would still leave the check unevaluated until durations are set or unrestricted workload is explicit.
- `UNKNOWN` is the implemented aggregation (lines 563–569). `reportRecovery` counts verified moves only on `PASS` (`tools.ts` lines 75–76). Eight proposed moves therefore contribute 0 verified occurrences. Proposed, verified, and applied are three different states. Nothing was applied. A current read found 0 recovery moves and 0 confirmation rows.
- No confirmation URL, because the protocol forbade preparation and because a non-`PASS` verdict returns `prepared: false` (`tools.ts` lines 326–328).

No implementation defect is confirmed. The same goal-wide schedule check already makes indefinite historical fixtures not evaluable (`scheduleBlockers` at `rulePlanner.ts` lines 349–356). This live goal does not change 22/43, 202/308, or 224/351. The audit addendum is section R of `UNSEEN_GOAL_EXPERIMENT.md`. It adds the 41.1A-1 correction and this experiment. It does not replace the Task 41.0 chat.

# 8. Claim-to-evidence map

Line ranges are `de51196` unless the limitation says otherwise.

| Research component or claim | Implementation path | Function or line range | Dataset | Experiment runner | Raw evidence | Summary artefact | Git commit or tag | Limitation |
|---|---|---|---|---|---|---|---|---|
| Manual baseline, date PASS 4 / FAIL 6 / UNKNOWN 3, coverage 9/19 | `experiment/manualExperiment.ts`, `experimentRunner.ts` | `dateLevelRecord` 22–31 | Phase 3A, 13 scenarios | `runOfflineExperiment.ts` | `phase3a-manual.results.jsonl` | `phase3a-manual.summary.json` | `d805b17` | Expected comparison unavailable |
| Early rule ignores durations, coverage 0/19 | `experiment/ruleExperiment.ts` | `evaluateRuleTasks` | Phase 3A tasks | `runRuleExperiment.ts` | `phase3b-rule.results.jsonl` | `phase3b-rule.summary.json` | `d805b17` | Not the current `rulePlanner.ts` behaviour |
| Verified loop can pass when one-shot does not, on two scenarios | `llm/llmRecoveryLoop.ts` | `runPairedLlmMethods` 309 | Two Phase 3A ids | `runLlmExperiment.ts` | `phase3c-llm-live.results.jsonl` | `phase3c-llm-live.summary.json` | `d805b17` | Not a 13-scenario live run. Prompt v2 is quoted in the history. Cost null |
| Phase 3D labels are author bounds | `fixtures/phase3dScenarios.ts` | `workloadBoundFor` 340 | 12 scenarios | `freezePhase3dDataset.ts` | `phase3d-scenarios.tasks.json` | `phase3d-rule.summary.json` | `6f1791d` | Rule-v0 was not rerun after durations were read |
| Rule v3 matches all 30 Phase 3E labels and verifies 22/43 | `rulePlanner.ts` | `planRuleRecovery` 49 | Phase 3E | `runPhase3eRule.ts` | `phase3e-rule-v3.results.jsonl` | `phase3e-rule-v3.summary.json`, `phase3e-rule-v3.date-coverage.json` | Artefacts from the 28 Nov run. Current file is later | Running the runner overwrites `phase3e-rule.*` |
| One-shot models on 3E do not exceed 22/43 verified | `llm/recoveryPrompt.ts` current v8 only | `PROMPT_VERSION` 15 | Phase 3E | No single checked-in v4–v7 runner | `phase3e-llm-*.responses.jsonl` | matching summaries and history lines 39–57 | `6f1791d` plus later history text | Prompt v4–v7 texts are not recoverable. v7 `gpt-5.4` is 18/43. v8 `gpt-5.4` is 3/43. Cost null |
| Phase 3E is a development set | `fixtures/phase3eScenarios.ts` | `reusedTasks` 323 | 3D ids plus 18 | — | Frozen tasks | `RESEARCH_DECISIONS.md` LLM section | — | Not a holdout |
| Phase 3F counting labels | `fixtures/phase3fScenarios.ts` | `phase3fReferences` 550 | 12 scenarios | `freezePhase3fDataset.ts` | `phase3f-scenarios.references.json` | `phase3f-rule-v3.summary.json` | — | References are not planner inputs |
| `SEARCH_FAILED` is the node cap, not a proof | `rulePlanner.ts` | lines 8–9 and 192, 329 | `overflow-28`, `halfcap-48` | stored 3F rule run | `phase3f-rule-v3.results.jsonl` | History line 59 | — | Both cases are infeasible by `exclusive_days_exceed_dates` |
| Task 34.1 unknown workload stays `UNKNOWN` | `verifyRecoveryPlan.ts` | 387–388, 534–545 | Replayed 3E and 3F candidates | `revalidateTask34_2.ts` | `task34.2/*.revalidated.results.jsonl` | `task34.2/summary.json` | Replay at the 30 Nov writer | Headlines unchanged. Two diagnostics moved and stayed `UNKNOWN` |
| Rule and final Hybrid tie at 224/351 | `hybridRecovery.ts` | `createHybridPlanner` 90, `bestCandidate` 66 | C01–C42 | `runTask37Full.ts` | `task37/full-v1/cases/`, `calls/` | `summary.json`, `report.md` | Manifest `sourceCommit` `6f1791d` | `hybridRecovery.ts` bytes are not recoverable. Consolidation rescues 0 |
| MCP parity is transport, not reasoning | `research/mcp/server.ts`, `service.ts` | `createResearchService` 146 | C01–C42 | `runTask37Full.ts replay` | `mcp-parity.json` | History line 172 | `tdk-mcp-readonly-v1` is a later product checkpoint, not this measurement | Median cold 666.93 ms. Warm median 4.42 ms |
| Product partial recovery is a different contract | `partialRecovery.ts`, `recoveryPlanning.ts` | `searchPartialRecovery` 16, `recoveryPlanner` 52 | Live goals, not 3E/3F | Product API and MCP | Not a historical JSONL | `README.md` TDK section | `de51196` | Do not mix with 22/43 or 224/351 |
| `PASS` is required before a confirmation URL | `mcp/tools.ts` | 315–328 | — | — | Source | Task 41.1A-2 section I | `de51196` | Task 40.2 text still says read-only |
| Human apply is single-use | `mcp/confirmations.ts` | `applyOwnedConfirmation` 113–148 | — | — | Source and `mcpConfirm.integration.ts` | Decisions do not yet describe this final path | `de51196` | Live replay 409 for confirmation `cmx6zpsbc0001obc4ahzqzbfb` is a prior observation, not re-executed here |
| Mathematics 7/11 without the rule planner | Product `get_recovery_context` and `verify_recovery_plan` | `tools.ts` 171–185 | One live goal | None. External session | Transcript outside Git | `FRESH_AGENT_EVIDENCE.md` | — | `SEPARATE_SESSION_DEMONSTRATION`. Not isolated. Two verify calls in the trace |
| Push-up `UNKNOWN`, 0 of 16 verified | `verifyRecoveryPlan.ts`, `classifySchedule` | 424–426, 432–435, 534–545, 563–569 | Goal `9a1b96dd-2a8f-46ad-9e59-155a0806dd8f` | None. External session | Transcript outside Git. Raw tool JSON missing | `UNSEEN_GOAL_EXPERIMENT.md` | `de51196` for the verifier | `SEPARATE_SESSION_DEMONSTRATION`. Not isolated. No confirmed defect |
| Progress accounting moves the obligation | `recurrenceSchedule.ts` | `dashboardProgressPercent` 565–628 | — | — | Source | Android acceptance T11, not re-run here | `de51196` | Product behaviour |

# 9. Reading guide

Three routes. Stop at the end of a route. The next route assumes the previous one.

## Route A — research overview, about 30 minutes

Start with the current research documents. Do not start with `docs/TDK_RESEARCH_CONTEXT.md` or `docs/SMARTGOAL_CURRENT_STATE.md`. Those are historical. The aim of this route is the problem, the methods, the main numbers, the negative findings, and the limits.

1. `README.md` lines 174–190. What the TDK tree is, and that the Bachelor UI hides the recovery action.
2. `backend/research-output/EXPERIMENT_HISTORY.md`, sections 1, 2, 3, and 16. Definitions, the two contracts, the mathematical formulation, the timeline, and the defence numbers.
3. `backend/research-output/RESEARCH_DECISIONS.md`, sections 2, 3, and 6. Why the datasets, the verifier, and the hybrid score were chosen. Section 6 includes case C18.
4. `backend/research-output/TDK_RESEARCH_AUDIT.md`, Part 2 only, for the claims that must not be made. Part 1 is the original audit and is not required for this route.
5. Open `EXPERIMENT_HISTORY_DETAILED.md` only for a timestamp, a token total, or a per-scenario diagnostic.

## Route B — methodology, about two to three hours

After Route A. The aim is to be able to explain each method before opening every source file.

1. `EXPERIMENT_HISTORY.md` sections 4–14. Each phase, the rule revisions, the prompt changes, verification, Phase 3F, hybrid, both MCP servers, partial recovery, and the live sessions.
2. `RESEARCH_DECISIONS.md` sections 4, 5, 7, 8, and 9. Rule versions, prompts, pilot versus full evaluation, MCP, and the product contract. Section 10 is the provenance list.
3. The mathematical formulation in the history, beside `verifyRecoveryPlan.ts` lines 424–426, 534–559, and 563–586. `UNKNOWN` is not a pass, and `FAIL` precedes it.
4. `rulePlanner.ts` lines 1–18 and 49–90, then `searchAssignments` at line 520. Full plan, node cap, `SEARCH_FAILED` versus `INFEASIBLE`.
5. `recoveryPrompt.ts` lines 24–34 and `schedulingContext.ts`. Only v8 is the current prompt text.
6. `hybridRecovery.ts` `makeScorer` at 36 and `bestCandidate` at 66, then the C18 rows in both Task 37 reports.
7. `runTask37Full.ts` lines 589–595 and 722. Why the pilot class count moved from 7/10 to 9/10 without a coverage change.
8. `partialRecovery.ts` lines 5–16 and `recoveryPlanning.ts` `recoveryPlanner` at 52. Full recovery first. The probe budget is not an optimality proof.
9. `FRESH_AGENT_EVIDENCE.md` and `UNSEEN_GOAL_EXPERIMENT.md` sections A, E, F, and H. State the session class before quoting 7/11 or 0/16.

## Route C — detailed technical inspection

After Route B. Open a file when the narrative names a function. Do not read every raw response in order to understand the research.

The implementation order is:

1. `phase3dScenarios.ts` lines 1–21 and `workloadBoundFor` at 340. What a label is.
2. `phase3eScenarios.ts` `reusedTasks` at 323 and `validatePhase3eDataset` at 339. Why 3E is not a holdout.
3. `phase3fScenarios.ts` lines 220–247 and `phase3fReferences` at 550. Assignment versus counting proof.
4. `rulePlanner.ts` `orderRecovery` 383, `scheduleBlockers` 349, and the outcome returns at 176, 192, and 329.
5. `recoveryPrompt.ts` lines 15–40. Only v8 is in source. Say explicitly that v4–v7 are described, not preserved.
6. `hybridRecovery.ts` `makeScorer` 36, `bestCandidate` 66, and `createHybridPlanner` 90–138. A, B, C and the tie order.
7. `runTask37Full.ts` lines 18–22 and 797–804, then `task37/full-v1/manifest.json` settings and `sourceCommit`, then `report.md` and `summary.json`.
8. `task34.2/summary.json` beside the Task 34.2 section of `EXPERIMENT_HISTORY.md`.
9. Product boundary: `recoveryContext.ts` lines 8–14, `recoveryPlanning.ts` `findDateShortfalls` 19 and `recoveryPlanner` 52, `partialRecovery.ts` lines 5–16.
10. MCP boundary: `research/mcp/service.ts` lines 129–149 versus `mcp/tools.ts` lines 165–189 and 315–328, then `confirmations.ts` `applyOwnedConfirmation` 113–148.
11. Both Task 41.1A files, including the classification tables. State the session class before any coverage fraction.

### Source files, tests, and artefacts

Read a file when the checklist above names it. The full index is:

- `backend/src/goals/progressSnapshot.ts`
- `backend/src/goals/recurrenceSchedule.ts` (`dashboardProgressPercent` 565)
- `backend/src/goals/verifyRecoveryPlan.ts`
- `backend/src/research/rulePlanner.ts`
- `backend/src/research/availability.ts`
- `backend/src/research/experiment/requiredRecovery.ts`, `coverage.ts`, `experimentRunner.ts`, `ruleExperiment.ts`, `manualExperiment.ts`, `writeExperiment.ts`
- `backend/src/research/llm/recoveryPrompt.ts`, `schedulingContext.ts`, `parseRecoveryPlan.ts`, `mergeRecoveryAssignments.ts`, `llmRecoveryLoop.ts`, `llmClient.ts`
- `backend/src/research/hybridRecovery.ts`
- `backend/src/research/fixtures/phase3dScenarios.ts`, `phase3eScenarios.ts`, `phase3fScenarios.ts`, `pipelineFixtures.ts`
- `backend/src/research/mcp/server.ts`, `service.ts`
- `backend/src/goals/recoveryContext.ts`, `recoveryPlanning.ts`, `partialRecovery.ts`
- `backend/src/routes/recovery.ts`, `recoveryConfirmationPage.ts`, `recoveryConfirmationApi.ts`, `mcpTokens.ts`
- `backend/src/mcp/tools.ts`, `http.ts`, `tokens.ts`, `confirmations.ts`, `card.ts`
- `backend/src/serverFactory.ts` lines 15–19
- `backend/src/routes/auth.ts` lines 813 and 840 for the mounts

Tests, not re-run here: `phase3dDataset.test.ts`, `phase3eDataset.test.ts`, `phase3fDataset.test.ts`, `rulePlanner.test.ts`, `verifyRecoveryPlan.test.ts`, `llmRecovery.test.ts`, `hybridRecovery.test.ts`, `researchMcp.test.ts`, `recoveryPipeline.test.ts`, `experimentRunner.test.ts`, `dateLevelCoverage.test.ts`, `mcpHttp.integration.ts`, `mcpConfirm.integration.ts`, `recoveryHttp.integration.ts`. The recovery HTTP test needs the isolated database named in `RESEARCH_DECISIONS.md` Task 38.1 and `README.md`. It uses mocked model replies.

Artefacts:

- `backend/research-output/phase3a/` through `phase3f/`
- `backend/research-output/task34.2/`
- `backend/research-output/task37/pilot-v1/` and `task37/full-v1/`
- `backend/research-output/task41.1A/`
- `backend/research-output/EXPERIMENT_HISTORY.md` (comprehensive reading history; read first)
- `backend/research-output/EXPERIMENT_HISTORY_DETAILED.md` (unchanged detailed archive)
- `backend/research-output/RESEARCH_DECISIONS.md`

Commits worth naming, and not re-checking out during writing: `d805b17` pipeline, `6f1791d` Task 37 source commit, `8e36a0c` MCP and recovery UI, `72520c4` recovery UI feasibility fix, `21be207` tag `tdk-mcp-readonly-v1`, `de51196` tag `tdk-implementation-final-v1`.

# 10. Handover

## Completed research

Phases 3A, 3B, 3C, 3D, 3E, and 3F. Task 34.2 offline revalidation. Task 35 fixture MCP and Task 35.1 custom-date regression, as decisions and tests. Task 36 hybrid design. Task 37 pilot and Task 37.2 full comparison. Tasks 38 and 40 product API and authenticated MCP, through the secure confirmation work at `de51196`. Task 41.0 audit, preserved as Part 1 of `TDK_RESEARCH_AUDIT.md`. Task 41.1A-1 and 41.1A-2 evidence files. Task 41.1A-3 navigation guide. Task 41.1B documentation consolidation, including the decision record and Part 2 of the audit.

Phase 3G has no source file, dataset, or result. Google OR-Tools and CP-SAT are not in this repository as an experiment. Related-work writing has not been done.

## Available evidence

The frozen JSON and JSONL under `backend/research-output/`, the two decision documents, the Task 37 reports and manifests, the two Task 41.1A indexes, and the source at `de51196`. Live transcripts are outside Git and are indexed, not copied.

## Established findings, including negative results

- Date-level `UNKNOWN` is not a pass, and it adds no verified coverage.
- Phase 3E rule-v3 verifies 22/43 and matches 30/30 labels. The best stored one-shot on that set verifies 18/43. Prompt v8 reduced the `gpt-5.4` verified coverage from 18/43 to 3/43.
- Phase 3F rule-v3 verifies 202/308. `gpt-5.4` prompt v7 matches that coverage and mislabels `pigeon-20`. `gpt-4o-mini` prompt v8 verifies 4/308.
- `SEARCH_FAILED` on `overflow-28` and `halfcap-48` is the 256-node cap. The counting references already mark both infeasible.
- Task 34.2 did not change headline feasibility or coverage.
- Task 37.2 Rule and Final Hybrid both verify 224/351. Consolidation rescues 0 of 42 and produces 0 strict improvements.
- Fixture MCP replay matches direct dispatch on 42 of 42 captured workflows. That is a transport result.
- The mathematics session is a separate-session demonstration of a reported 7/11 pass. It is not shown to be isolated.
- The push-up session proposed 8 of 16 and verified 0. `UNKNOWN` follows an omitted workload setting and one unscheduled step under the goal-wide check. No defect was confirmed, and the historical fractions stand.

## Unresolved methodological weaknesses

- Phase 3E was used for planner edits and prompt tuning. It is not an unseen test.
- One reply per request. No repeated sample and no statistical interval.
- November dollar costs are null. Model ids before Task 37 are not all dated snapshots.
- Prompt text v1 and v3–v7 cannot be rebuilt from Git. Prompt v2 can. It is quoted in the history.
- `hybridRecovery.ts` cannot be rebuilt byte for byte from the Task 37 manifest.
- Host memory and cross-session context for the live demonstrations were not recorded.
- The product contract and the historical full-recovery contract answer different questions.

## Missing evidence

- Any experiment before Phase 3A.
- A 13-scenario live Phase 3C run.
- Prompt v1 text, prompt v3 text, and any v3 run.
- Prompt v4, v5, v6, and v7 source text.
- A Phase 3D LLM run, and a Phase 3D rule rerun after durations were read.
- Wall-clock times for CLI `--recorded-at` runs.
- Original provider request payloads for the November calls.
- Dollar costs for those calls.
- The two context files are no longer missing. They are historical and Git-ignored. They do not fill the gaps below.
- Model ids, raw tool JSON, and isolation settings for sessions `6ed01e21` and `7e7c2551`.
- Screenshots of the live MCP sessions.
- Archived historical pass counts for the unit tests.
- The backup `C:\Thesis_1\tdk-research-backup-2026-11-28` was opened. It did not recover prompt bodies or planner source revisions.

## Claims that must not be made

- MCP improves model reasoning, or hybrid planning covers more than the rule planner, on the stored evaluation.
- The eight push-up dates are feasible, optimal, or verified.
- Either live session is a genuinely isolated unseen-goal experiment.
- Phase 3E is a holdout.
- `SEARCH_FAILED` proves that no plan exists, or that a plan exists.
- November runs have a dollar cost.
- `UNKNOWN` is a pass.
- Prompt v4–v7 can be quoted from the current source.
- `hybridRecovery.ts` is byte-identical to the Task 37 manifest digest.
- The product uses OAuth, or native MCP App rendering was confirmed live.
- Phase 3G or a CP-SAT solver has been run.
- A product partial-recovery limitation rewrites 22/43, 202/308, or 224/351.

## Documents after Task 41.1B

The reading history, the decision record, the two demonstration accounts, this guide, and `TDK_RESEARCH_AUDIT.md` are the reading set. The detailed archive and both Task 37 reports are unchanged.

Task 40.2 remains in the decision record as the historical read-only decision. The following section of that file describes `prepare_recovery_application` at the freeze tag. Task 38.1 remains as the historical 48-miss rejection. The current contract in the same file is the 100-item partial recovery described by the README. `docs/TDK_RESEARCH_CONTEXT.md` is present, historical, and Git-ignored.

## Next tasks, not started

| Task | Work |
|---|---|
| 41.2 | Related work and the research gap |
| 41.3A | Phase 3G protocol, hypotheses, and predefined metrics |
| 41.3B | An evaluation dataset that was not used to tune the planner or the prompts |
| 41.3C | Repeated comparative experiments |
| 41.3D | Statistical validation |
| 41.4 | Final evidence consolidation |
| 41.5 | Report writing |

CP-SAT stays optional until a protocol asks for it. Phase 3G must use new scenarios. None of these tasks was started by the documentation consolidation.
