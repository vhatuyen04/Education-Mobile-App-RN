# Final research synthesis

Registered title: **Progress-Aware and Constraint-Verified Goal Recovery Using Large Language Models and Model Context Protocol (MCP)**.

The study focuses on the application and comparative evaluation of established planning and constraint-solving techniques within the personal goal recovery domain.

The work is applied computer science. It formulates recovery of missed occurrences from a progress snapshot, compares a bounded rule search, a pinned language-model generator, a hybrid selector, and an exact CP-SAT reference, and implements those operations in a mobile application with authenticated MCP access and human-approved persistence. It does not claim a new general-purpose scheduling algorithm. Reviewers can judge the originality of the combination. This synthesis does not assign a novelty score.

Datasets from different stages are not one statistical population. Phase 3G, protocol `41.3A-v1`, is the principal controlled evidence. Earlier phases explain how the method was built.

## Stage A — Problem

A goal has a deadline and steps. An occurrence is one step on one civil date. The snapshot marks each occurrence DONE, MISSED, TODO, or FUTURE. DONE is a self-report, not an observed achievement. Recovery moves a missed occurrence onto a later eligible date without deleting completed history. The planner sees durations, availability, the deadline, occupancy, and the daily limit. It is not given a title and asked to invent a timetable.

The hard constraints used throughout are: a recovery date is on or after the as-of date and on or before the deadline; an unavailable date is closed; one step occurs at most once on a date; completed dates of an edited step stay; a known daily limit is not exceeded; a missing duration, limit, availability value, or schedule is not invented.

Two contracts must stay apart. Full recovery assigns every item in a declared required set. Partial recovery returns a verified subset after a full assignment is impossible. Phases 3A–3F and Task 37 score full recovery. The product scores partial recovery under a different occupancy rule and a different workload scope.

## Stage B — Early experiments

Phase 3A scored hand-written proposals on 13 scenarios. The date verdict was PASS on 4, FAIL on 6, and UNKNOWN on 3. Verified coverage was 9 of 19 required misses. The verifier already separated an acceptable plan, a rejected plan, and a plan with a missing fact.

Phase 3B ran an early rule planner on the same tasks. It returned `INSUFFICIENT_INFORMATION` on 11 scenarios and generated only two empty recoveries. Verified coverage was 0/19. Durations were not supplied to that planner. That binary is not the later search.

Phase 3C compared an unverified and a verified model loop on a mock of all 13 tasks and a live call on two tasks, prompt `tdk-recovery-prompt-v2`, model `gpt-4o-mini`. The mock recovered nothing. The one live required miss became a verified full recovery only after the verifier loop. Two live scenarios do not support a model comparison.

Product calendar edits then made Phase 3D a new 12-scenario set, not an edit of Phase 3A. The rule run on that set still used an earlier planner. Author labels on Phase 3D and Phase 3E are written by the scenario author. They are not solver proofs.

## Stage C — Rule and model development

Phase 3E is a 30-scenario development set. It reuses the Phase 3D identifiers and then hosts every later prompt revision, so it is not an independent holdout. Rule versions gained duration handling, backtracking, a 256-node cap, and a refusal to invent missing facts. Prompt v4 and v5 verified 0 of 43 required occurrences. Prompt v7, which shows eligible dates and remaining minutes without choosing a date, is the best stored one-shot configuration on that set: `gpt-5.4` with medium reasoning verifies 18/43, against the rule's 22/43. Prompt v8, which numbers required items, moves `gpt-4o-mini` from 15/43 to 17/43 and drops that `gpt-5.4` configuration from 18/43 to 3/43. Prompt bodies v1 and v3–v7 were not recovered. These rows are one request each. They are not a controlled ranking of models.

Phase 3F is a separate 12-scenario set with 308 required occurrences, built after the prompts existed. The references are counting arguments or concrete assignments, excluded from planner inputs. They are not an external user sample and they are not the Phase 3G CP-SAT table.

| Configuration | Verified occurrences |
|---|---|
| Rule v3, node cap 256 | 202/308 |
| `gpt-5.4`, prompt v7, reasoning effort medium, temperature omitted, one call | 202/308 |
| `gpt-4o-mini`, prompt v8, temperature 0, one call | 4/308 |

Rule proves `oversize-10` and `pigeon-20` infeasible and stops at 256 nodes on `overflow-28` and `halfcap-48`, which were constructed as infeasible. `gpt-5.4` matches the rule's verified count and still calls `pigeon-20` feasible; the verifier rejects that assignment. Its infeasible labels on the two search-failure cases still contain assignments and fail `REQUIRED_MISSING`. `gpt-4o-mini` calls both search-failure cases feasible, and verification fails. The 4/308 figure belongs only to the mini v8 row. It is not the result of every historical model.

## Stage D — Hybrid and MCP in Task 37

Task 37 compares Rule A, an independent model candidate B, Best Verified A/B, Consolidation C, and Final Hybrid on 42 fixture scenarios, 351 required occurrences. Verified coverage is 224/351 for Rule, for Best A/B, and for Final Hybrid. The hybrid's raw count is 232/351. The extra raw placements do not survive the date verdict. Four final outcomes are `UNKNOWN`. On the author-feasible subset the verified count is 224/224 for the rule and for the hybrid. The historical coverage gain of consolidation is zero.

Direct dispatch and the fixture MCP server agree on 42/42 captured workflows. Warm paired overhead, excluding inference, has median 4.42 ms and 95th percentile 9.54 ms over 840 pairs. Cold connect-and-list has median 666.93 ms over five samples. That is Task 37 transport evidence. It is not a Phase 3G timing result, and it is not a measurement of the product HTTP server.

## Stage E — Product and external sessions

The product recovery route uses a 14-day lookback, a 366-day horizon, at most 100 selected misses, workload scope `recovery_dates`, a 256-node full probe, and, only after `INFEASIBLE`, a partial search of at most 16 probes and 2,048 nodes. A shadow step keeps the original TODO, FUTURE, and DONE load in the daily total, and every date the original step occupies is closed. Completing a recovered occurrence changes progress. XP, ranking, and Goal Streak are not awarded for that step completion.

The product MCP server authenticates with revocable `sgmcp_` bearer tokens. Scopes are `goals:read`, `recovery:compute`, and optional `recovery:write`. Preparation recomputes the plan. A verdict other than date `PASS` yields no confirmation URL. A passing proposal waits for a signed-in person, expires, and is consumed once. Apply locks the row, recomputes the context fingerprint, and writes the moves in one transaction. A consumed or stale confirmation returns HTTP 409.

The live Study Mathematics Daily goal is the human-approval evidence. Eleven misses, a Monday-to-Saturday step, and three remaining Sundays cannot all move. A session that called the rule planner received date `PASS` for seven moves. A person applied them. A replay of the consumed confirmation returned HTTP 409. Four mathematics misses stayed. This is a verified subset, not a full-recovery score, and the applied plan came from the rule planner.

A separate session that did not call the rule planner submitted seven mathematics assignments before verification. It is a `SEPARATE_SESSION_DEMONSTRATION`, not a verified isolated experiment. The push-up session proposed 8 of 16 moves, received `UNKNOWN` because workload and schedule were not fully known, verified 0 of 16, and wrote nothing. Inline MCP Apps rendering and a completed OAuth flow are not established. One-click connection and public deployment are future work.

## Stage F — Phase 3G

The protocol, metric dictionary, statistical plan, and configuration were hashed before the holdout evaluation. That is a prespecified protocol. It is not registration with an external registry. The holdout has 100 synthetic scenarios that were not used to tune the planner or the prompts. Twelve development fixtures were used only to check the runner. The CP-SAT reference does not call the rule planner. Shared eligibility preprocessing still limits how independent the encoding is from the date rules.

Each scenario has five trial slots. Direct LLM B is an independently generated candidate under a Rule-conditioned execution policy: the runner skips B and C when Rule has proved infeasibility or has verified an empty plan. The pinned model is `gpt-4o-mini-2024-07-18`, temperature 0, JSON object, 2,000 output tokens. Five hundred slots were completed. Four hundred and ten were Direct LLM calls and 390 were consolidation calls, 800 logical calls and 801 physical attempts. One timeout was retried inside the same logical slot. Estimated cost is USD 0.3411141. No response reached the output-token ceiling.

Track F has 69 nonempty reference-feasible scenarios, 14 proved infeasible scenarios, 13 domain-information-unknown scenarios, and 4 empty scenarios. Rule verifies every nonempty feasible instance and returns a verified empty plan on the four empty instances. It does not verify a proved infeasible instance, and it does not hit the node cap. On the 82 scenarios where the model was called, the scenario-mean verified fraction is 69/82 for Rule and 302/410 for Direct LLM. The paired difference is about \(-0.105\), interval \([-0.173, -0.046]\), Holm-adjusted \(p = 0.00315\). Final Hybrid matches Rule on every paired scenario. The observed difference is zero. The signed-rank statistic is undefined. That is not a conventional negative test and it is not equivalence.

Best Verified A/B raises minimum remaining minutes by 7.74 minutes on 66 matched-coverage scenarios. The same subset shortens the deadline buffer by 1.02 days on average. The shorter buffer is a loss of scheduling flexibility. The nonnegative minutes differences are produced by a selector that keeps Rule whenever B is not preferable. They do not show that an independently generated model plan is generally a better schedule than a rule plan.

On Track P, the product matches the proved maximum on 44/44 positive optima and on 37/37 zero nonempty optima. Two scenarios above the product cap are rejected. The 13 unknown references stay outside exact-gap comparisons. The product can still return `INFEASIBLE` from an empty eligible-date set when a duration or limit is missing. That label is not the solver's `UNKNOWN`.

No archived Phase 3G or Phase 3F case has a feasible reference, a failed Rule plan, and a verified model rescue. MCP payload agreement on the research tools is 100/100, negotiated revision `2025-11-25`. No Phase 3G transport latency was stored.

## Reporting corrections for the final text

1. H4b remains the protocol table 69 / 0 / 4 / 14 on 87 scenarios, exact \(p = 0.125\), adjusted \(p = 0.25\). The four discordances are empty required sets. Satisfiability of the empty assignment is not recovery of a nonempty set. The nonempty split, 69 / 0 / 0 / 14 on 83 scenarios, is a supplementary descriptive result. It is not a second confirmatory test.
2. The deadline-buffer change is a trade-off under the lexicographic policy, not a second improvement.
3. H3 quantifies the derived selector. Independent B, Best Verified A/B, and Final Hybrid stay separate.
4. The H1 scenario means are 69/82 and 302/410. The pooled counts 624/642 and 301.4/642 are a different statistic and are not placed in parentheses after the scenario means.
5. Phase 3F states both model rows. It does not say that every historical model verified 4/308.
6. The protocol is prespecified. Internal hashing is not external preregistration. One sentence in `task41.3D/HYPOTHESIS_TEST_RESULTS.md` uses the word "preregistered". The report must not copy that word.
7. Product infeasibility from an empty eligible set is not the same classification as CP-SAT `UNKNOWN`.
8. Task 37 transport times stay historical. Phase 3G did not time the product HTTP server through the research stdio adapter.
9. H2 and H4 report observed equality and a degenerate test. They do not report equivalence, and they do not present an undefined statistic as a failed significance test.
