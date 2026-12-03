# Research gap and scientific positioning

This note states what the frozen SmartGoal recovery research can claim, what the inspected literature already covers, and what Phase 3G would have to add. It does not relabel Phases 3A–3F or Task 37 as a preregistered study. Those phases are the recorded history in `EXPERIMENT_HISTORY.md`. The questions at the end are proposals for the next protocol.

The registered title is *Progress-Aware and Constraint-Verified Goal Recovery Using Large Language Models and Model Context Protocol (MCP)*. The stored experiments evaluate constraint-checked reassignment of missed occurrences. They do not evaluate motivation, learning, adherence, or ranking.

## Problem positioning

Recovery starts from a goal that already has a history. Each occurrence of a step is DONE, MISSED, TODO, or FUTURE relative to an as-of date. DONE here is a self-report. The planner may propose a new date for a missed occurrence. It may not delete the obligation, shorten the task, or treat a completed occurrence as open.

Two contracts share the verifier and must not share a denominator.

**Historical full recovery.** Every occurrence in a declared required set is assigned once. The assignment respects the deadline, explicit unavailability, one occurrence of a step per date, preserved completed dates, and a known daily workload. Workload is the historical all-dates contract: `all_dates`, which is also what the verifier does when `workloadScope` is omitted. If one required occurrence cannot be placed, the scenario is not a success. This is the contract of Phases 3A–3F and Task 37.

**Product partial recovery.** The product first attempts a full assignment under its own contract. Subset search starts only when that attempt returns `INFEASIBLE`. `SEARCH_FAILED`, `UNKNOWN`, and `INSUFFICIENT_INFORMATION` do not authorise it. The operational bounds are a 14-day lookback, a horizon constant of 366 days, at most 100 selected misses, workload scope `recovery_dates`, and a search of at most 16 probes and 2,048 nodes. A verified subset is the best subset the probes accepted. It is not, in general, a proof of the optimal subset. A result under `all_dates` is not a result under `recovery_dates`.

The verifier returns `PASS`, `FAIL`, or `UNKNOWN`. `UNKNOWN` means that no checked constraint failed and at least one relevant check could not be evaluated. It adds no verified coverage. The rule planner adds two further outcomes. `INFEASIBLE` is a finished bound or a finished search. `SEARCH_FAILED` is the 256-node cap. `INSUFFICIENT_INFORMATION` means a required fact was missing and was not invented. An omitted daily limit is not an explicit statement that workload is unrestricted.

## Defensible gap

The inspected literature already contains each of the following as a separate idea.

- Reactive rescheduling, including preservation of work already done \citep{artigues2026rcpsp,refanidis2011selfplanner}.
- Priority-rule search, backtracking, and constraint pruning \citep{artigues2026rcpsp}.
- An external check on a model-written plan \citep{valmeekam2023planbench,kambhampati2024llmmodulo,hao2025formalplanning}.
- A hybrid in which a model proposes and a symbolic component disposes \citep{kambhampati2024llmmodulo,hao2025formalplanning,gundawar2024llmmodulotravel}.
- A language model asked to plan from a supplied calendar \citep{zheng2024naturalplan}.
- A human decision before a schedule is committed \citep{berry2011ptime,mcp2025-06-18}.
- Tool-mediated interaction between a host and a server \citep{mcp2025-06-18,mcp2025-11-25}.

What the inspected sources do not assemble is the recovery problem as this repository defines it. The input is an existing personal goal with observed DONE, MISSED, TODO, and FUTURE occurrences. The decision is a date for a missed occurrence, under recurrence, preserved history, availability, deadlines, and daily capacity. Full recovery and occurrence-level partial recovery are different successes. Missing facts remain `UNKNOWN` rather than a default allowance. A finished infeasibility proof is distinct from a search that stopped. Rule, direct LLM, and hybrid candidates are scored by one verifier. An authenticated MCP client can prepare a passing proposal, and only a person can persist it.

That assembly is an application-specific formulation, an integration of known techniques, and an empirical comparison. It is not, on the evidence in hand, a new algorithm. SelfPlanner already reschedules personal periodic work and can return an incomplete schedule \citep{refanidis2011selfplanner}. Hao et al. already combine a model with a sound solver \citep{hao2025formalplanning}. The gap worth defending is the joint problem and the measured behaviour of this pipeline, including the places where the pipeline does not improve.

A claim that “no prior system does this” would require a systematic review. This note does not make that claim. It claims that the combination above was not established by the sources that were read.

## Established techniques and actual contributions

### 1. Established techniques that the system uses

- Deterministic priority ordering and bounded backtracking, with pruning when a remaining-capacity bound fails.
- An external validator whose verdict does not depend on the model’s own feasibility label.
- A generate-and-test pattern with one consolidation step, which is a restricted relative of a critic architecture \citep{kambhampati2024llmmodulo}.
- Subset scheduling when a complete assignment is not available \citep{refanidis2011selfplanner}.
- A human confirmation before persistent state changes \citep{berry2011ptime}.
- A standardised tool channel \citep{mcp2025-06-18,mcp2025-11-25}.

### 2. Application-specific methodological contributions

- A recovery formulation that names the occurrence, the eligible dates, same-step uniqueness, preserved occupancy, and daily workload, and that states full assignment and subset assignment as separate constraint sets.
- A verdict policy that keeps `PASS`, `FAIL`, `UNKNOWN`, `INFEASIBLE`, `SEARCH_FAILED`, and `INSUFFICIENT_INFORMATION` apart.
- A partial-recovery rule that runs only after full recovery has failed, and that does not relax the deadline, the availability list, uniqueness, or a known workload limit in order to place more items.
- A scoring rule, among verified plans, that prefers remaining daily minutes and then deadline buffer, and that drops a metric which any compared plan lacks.

These are definitions of the problem and of the experimental contract. They become scientific contributions to the extent that later work uses them unchanged and reports results against them. They are not a proof procedure for the optimal subset.

### 3. Empirical contributions

The numbers below are the stored headline results. Phase 3E was the development and prompt-tuning set. Phase 3F was written by the same project, with references constructed so that a count or an assignment could check them. Task 37 reuses both sets. None of the three is an independent sample of real goals.

| Evidence | Result |
|---|---|
| Phase 3E, rule V3 | 30/30 feasibility-label matches. 22/43 verified occurrences. 13 date-level passes and 17 scenarios not run. No `SEARCH_FAILED` |
| Phase 3E, best stored one-shot | `gpt-5.4`, prompt v7, 18/43 verified. Prompt v8 on that model family, 3/43 verified |
| Phase 3F, rule V3 | 10/12 label matches. 202/308 verified occurrences. `oversize-10` and `pigeon-20` finish as `INFEASIBLE`. `overflow-28` and `halfcap-48` stop as `SEARCH_FAILED` |
| Phase 3F, stored models | `gpt-5.4` prompt v7 verifies 202/308 and mislabels `pigeon-20`. `gpt-4o-mini` prompt v8 verifies 4/308 |
| Task 34.2 | Offline replay. Headlines unchanged. 213 reconstructed candidates match their historical raw coverage. Zero model calls |
| Task 37.2, 42 scenarios, 351 occurrences | Rule A: 40/42 label matches, 224/351 verified, 224/224 of author-feasible occurrences. Independent B: 21/351. Consolidation C: 27/351. Best verified A/B and final hybrid: 224/351. Rescues 0/42. Strict improvements 0/42 |
| Task 37.2 quality | On 21 verified plans, mean minimum remaining minutes about 12.14 for Rule A and about 13.10 for best verified A/B. Mean deadline buffer about 2.57 and about 2.52 days. No significance test. Coverage unchanged |
| Task 37.2 cost | Model `gpt-4o-mini-2024-07-18`, temperature 0. 68 attempts, of which 19 are reused pilot replies. 185,152 input tokens and 8,943 output tokens. Estimated cost $0.02830, of which $0.02030 is incremental. November one-shot costs remain null |

The empirical content is a comparison on author-built scenarios, plus a negative hybrid result, plus a demonstration that a 256-node cap is not a decision procedure for two counting arguments. Prompt v8 lowering the best Phase 3E one-shot result from 18/43 to 3/43 is part of that content. It shows that a prompt change can dominate the model name.

### 4. Engineering and interoperability contributions

- Fixture MCP and direct dispatch agree on 42/42 captured workflows. Warm paired overhead, excluding inference, has median 4.42 ms over 840 pairs. Cold connect-and-list median is 666.93 ms over five samples.
- The product MCP server uses revocable scoped bearer tokens, distinct from the ordinary session token. Preparation does not write the schedule. A non-`PASS` plan receives no confirmation URL.
- Apply recomputes the fingerprint, persists in one transaction, and returns HTTP 409 for a consumed, expired, or stale proposal. One live mathematics confirmation was applied and a later replay was rejected. Seven moves remained.
- The push-up session proposed 8 of 16 moves, received `UNKNOWN` on `WORKLOAD` and `SCHEDULE_KNOWN`, and verified 0 of 16. Nothing was written.
- Progress accounting adjusts the expected-occurrence count when a missed date or a recovery date lies in the window. The move itself does not award XP, ranking points, or Goal Streak.

These are system results. Payload parity is not a reasoning result. The live goals are demonstrations. External planning isolation was not established: no session meets the project’s class `VERIFIED_ISOLATED_DEMONSTRATION`.

### 5. Novelty that would need further evidence

The following would require evidence this repository does not contain.

- A planning procedure whose worst-case or optimality properties improve on published CP, SAT, or SMT methods.
- A general ranking of language models.
- A gain from MCP in solution quality.
- A gain from consolidation beyond the stored zero rescues and zero strict improvements.
- Optimality of the product’s 16-probe subset search.
- An effect on real users’ later completion, learning, motivation, or rank.
- A negotiated MCP revision for the historical and live sessions. The accepted set is known. The chosen revision is not archived.

## Proposed research questions

These questions are for Phase 3G. They were not preregistered for the historical runs. Answering them requires scenarios that were not used to tune the planner or the prompts.

**RQ1. Recovery effectiveness.** On previously unused scenarios, how do the deterministic rule planner, a direct language-model proposal, and the hybrid selector compare in verified occurrence coverage and in scenario-level full recovery?

**RQ2. Constraint handling.** Which constraint violations and failure modes occur, and how does the deterministic verifier separate an acceptable proposal, an invalid proposal, and a case in which a required fact is missing?

**RQ3. Incremental value.** Does selecting between the rule plan and the model plan, or adding the consolidation step, improve coverage or schedule quality enough to justify the added calls, tokens, latency, and cost?

**RQ4. Interoperability and controlled application.** Can the same recovery context and the same verifier be exposed through MCP while authorisation, proposal lifetime, fingerprint revalidation, and human application remain application-level controls?

RQ1, RQ2, and RQ3 are empirical. RQ4 is an engineering acceptance question. A positive answer to RQ4 is payload and policy equivalence. It is not a higher coverage score.

An exact solver should support RQ1 and RQ3 rather than stand as a fifth primary question. The scientific questions are whether the methods recover occurrences and whether the model adds value. A CP-SAT or SMT encoding answers those questions by supplying a reference coverage or a proof of infeasibility on the same mathematical problem. A separate research question would be appropriate if the contribution were a new solver. That is not the aim of this thesis project. The reference can still be reported in its own column: `OPTIMAL`, `FEASIBLE` without a proven optimum, `INFEASIBLE`, time-budget exhaustion, or an invalid model. A gap is reportable only when the optimum or a valid bound exists.

## Historical negative findings

These findings stay in the report.

- The early rule baseline verified none of the occurrences it was asked to place. Phase 3D’s planner did not read known durations.
- Prompts v4 and v5 verified 0 of 43 Phase 3E occurrences. Prompt v8 reduced the best stored `gpt-5.4` result on that set.
- Phase 3F `gpt-4o-mini` with prompt v8 verified 4 of 308 occurrences.
- Consolidation rescued 0 of 42 scenarios and strictly improved 0 of 42. Selecting C whenever it existed would have lowered coverage. The selector did not do that.
- `SEARCH_FAILED` on `overflow-28` and `halfcap-48` is not an infeasibility proof. The counting references say that full recovery is impossible. The search did not finish.
- MCP replay changed no tool payload. It did not improve a model.
- The push-up proposal added no verified coverage. `UNKNOWN` remained `UNKNOWN`.
- Reused pilot replies are not repeated trials. No confidence interval or significance test is stored.
- No live session is an isolated unseen-goal experiment. The mathematics plan that was applied was produced by the rule planner. The separate sessions are `SEPARATE_SESSION_DEMONSTRATION`.

## Implications for Phase 3G

Phase 3G should answer RQ1–RQ3 on data that did not tune the system. It should not modify the frozen planner, the verifier, the prompts, or the product path. Task 41.2 does not design that protocol, build its dataset, or implement a solver. The next task is the protocol itself.

### Essential

- Scenarios that were not used for planner repairs or prompt edits.
- A protocol and a metric dictionary written before any evaluation run.
- A frozen dataset, with reference assignments and feasibility evidence stored outside the planner input.
- The same applicable constraints for every arm.
- One deterministic verifier.
- A fixed model snapshot and fixed prompts.
- Repeated model trials, so that one sample is not the result.
- Failure bins that preserve provider errors, parse failures, `FAIL`, `UNKNOWN`, `INFEASIBLE`, and `SEARCH_FAILED`.
- Scenario-level analysis and a paired comparison that respects the scenario as the unit.
- Raw prompts, requests, responses, and verifier outputs kept complete.

### Strongly recommended reference

A research-only OR-Tools CP-SAT model, or an equivalent SMT model, should encode the same problem as the arm it is compared with.

- A binary variable assigns missed occurrence \(i\) to an eligible date \(d\).
- Full recovery requires exactly one date for each required occurrence. Partial recovery requires at most one, and the objective maximises the number assigned.
- A step occupies a date at most once, counting dates that stay in place.
- Deadline and availability restrictions define the eligible set.
- Completed history and existing occupancy are constants.
- A known daily limit is a linear inequality on each checked date.
- Workload scope, unknown durations, unavailable schedule information, and an explicit unrestricted workload need a written treatment. Missing facts are not filled in.

Outcomes of the reference stay distinct: optimal, feasible without proven optimality, infeasible, stopped by a time budget, or rejected because the model was invalid. The production search limits are not changed to match the solver.

### Metrics worth defining before the run

Candidate delivery and parseability. Raw occurrence coverage. Verified occurrence coverage. Scenario-level full recovery. Feasible-only coverage, with the denominator defined before scoring. Violation rates by constraint. Feasibility classification. Counts of `UNKNOWN` and search exhaustion. Minimum remaining daily minutes and deadline buffer, with the missing-metric rule fixed in advance. Runtime, model calls, tokens, cost, and search nodes. Coverage or optimality gaps where the reference establishes them.

The arms to keep separate are Rule A, independent LLM B, best verified A/B, consolidation C, and the final hybrid. A matched change of semantic labels, in the spirit of Mystery Blocksworld, is optional and only if the budget remains honest. It is not required to interpret the main comparison.

A new synthetic holdout can separate tuning from evaluation. It cannot by itself establish that the same rates would appear on goals written by other people.

## Threats to validity

| Threat | What it affects | What Phase 3G can do |
|---|---|---|
| Phase 3E was used to repair the planner and to edit prompts v4–v8 | The 30/30 label match and the prompt ordering are post-tuning descriptions | Use scenarios that were not part of that editing |
| Scenarios and reference labels were written inside the project | Agreement with the author label is not agreement with an independent world | Publish the generation rules and keep references out of the planner. Prefer checks that do not depend on the author’s label alone |
| The sets are small and author-constructed | 30, 12, and 42 scenarios do not represent personal goals in general | A larger holdout improves separation. It still does not create a user population |
| Historical references mix counting arguments and constructed assignments | A label match can reward agreement with the author’s construction | Store the proof or the assignment, and let the solver or the verifier be the scoring instrument |
| Model, prompt, token limit, and reasoning settings change together across the November runs | A model name cannot be ranked from those runs | Pin one model snapshot, one prompt, and one decoding setting per arm |
| Provider nondeterminism and one stored sample | A difference of a few occurrences may be one draw | Repeat the model arms and report the scenario-level variation |
| Nineteen Task 37 pilot replies were reused | The full-run token count is not 42 independent first draws | Exclude reused replies from any new estimate, or treat them as a separate frozen set |
| Prompt text for v1 and v3–v7, and the original November request bodies, are missing | Those runs cannot be replayed byte for byte | Archive prompts and request bodies for every new call |
| The rule search stops at 256 nodes | Two impossible Phase 3F cases are not proved by the planner | Report the cap as its own outcome. Use a finished exact reference when a proof is required |
| There is no exact solver in the historical comparison | 224/351 is not an optimality gap | Add the research-only reference on the same formulation |
| A verifier `PASS` establishes candidate validity relative to the evaluated constraints | It neither proves global optimality nor establishes whether a better assignment exists. A `FAIL` rejects that candidate and does not prove that every other assignment is impossible | Keep candidate validity, search failure, and global infeasibility in separate columns |
| Live external sessions were not isolated | Identical dates do not establish independent planning | RQ4 should test the interface. A reasoning comparison needs a recorded isolation method if one is claimed |
| No longitudinal user study exists | Nothing is known about later completion, learning, or motivation | Leave those outcomes for a different study. Do not infer them from verified coverage |

## Claims that must not be made

- The historical benchmark generalises to goals that were not used in its construction.
- Phase 3E is a holdout.
- MCP improves model reasoning or coverage. The measurement is payload parity and transport time.
- The hybrid recovers more occurrences than the rule planner. Both verify 224/351.
- Consolidation repairs invalid model plans. The rescue count is 0/42.
- `gpt-5.4` is generally better or worse than `gpt-4o-mini`. Prompt, token budget, and reasoning settings differ, and prompt v8 reverses the Phase 3E ordering.
- `SEARCH_FAILED` proves that recovery is impossible.
- `UNKNOWN` is a pass, or a kind of infeasibility.
- The product partial plan is optimal.
- 22/43, 202/308, 224/351, and the live 7 of 11 mathematics moves are one metric. The live figure is also a partial-recovery demonstration, not a full-recovery score.
- The external model applied the seven mathematics moves. A person applied a rule-planner proposal.
- Any live session is a verified isolated experiment.
- Dollar costs for the 28 November model runs. Those fields are null. Task 37.2 has an estimated cost only.
- A motivation, learning, adherence, or ranking effect.
- OAuth, a confirmed native MCP App rendering, a named negotiated protocol revision for the stored sessions, or a public deployment.
- Byte-identical reconstruction of the Task 37 hybrid source from the manifest digest alone.
- Algorithmic novelty, or superiority to published constraint solvers, on the basis of this literature comparison.
- PlanBench, TravelPlanner, Natural Plan, or Hao et al. percentages are comparable to SmartGoal occurrence coverage.
- The 97.0% JSON-stage figure and the separate Mistral delivered-plan figure in Hao et al. are the same result.
- Gundawar et al.’s 20.6% validation result is a TravelPlanner test-set result or a SmartGoal result.
- Personal rescheduling, subset scheduling, external verification, or human confirmation are absent from prior research.

## Future directions beyond Phase 3G

Phase 3G is the next measurement of recovery effectiveness, constraint behaviour, and the incremental value of the model, with an exact reference if the protocol adopts one. Later work, not part of that phase, could study duration estimation and semantic realism, which Task 34.1 left open, or a genuine user study of later completion. Those studies need their own designs. Verified coverage does not stand in for them.

The immediate next task is Task 41.3A: the Phase 3G protocol, the hypotheses that will be fixed before evaluation, the metric definitions, and the computational budgets.
