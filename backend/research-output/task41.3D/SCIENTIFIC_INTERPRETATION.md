# Scientific interpretation

The study focuses on the application and comparative evaluation of established planning and constraint-solving techniques within the personal goal recovery domain. SmartGoal contributes a computational formulation of that problem, a comparative evaluation against an exact reference, the experimental infrastructure that keeps the reference hidden from the planners, a working software system, and an MCP exposure of the same context and verification operations under application-level control. Reviewers can judge the originality of that combination. This document does not assign a novelty score.

Uncertainty is uncertainty over the 100 constructed scenarios and over repeated draws from one pinned model. It is not a confidence interval for a population of real users.

## RQ1 — Recovery effectiveness

**Question.** On previously unused scenarios, how do Rule, Direct LLM, and Hybrid compare in verified occurrence coverage and scenario-level full recovery?

**Evidence.** Track F, date verdict, scenario means on the 82 scenarios where the model was called, plus Rule on all 96 nonempty scenarios and the CP-SAT reference.

**Findings.** Rule's paired mean fraction is 0.841 (624/642). Direct LLM's is 0.737 (301.4/642). The paired difference is \(-0.105\), interval \([-0.173, -0.046]\), Holm-adjusted \(p = 0.00315\). H1 is significant: the means differ, and the estimate is lower for this model configuration. Final Hybrid's difference from Rule is 0 on every paired scenario. H2 is not significant. On the 69 nonempty scenarios that CP-SAT proves feasible, Rule verifies every required occurrence. Direct LLM does so on all five trials in 59 of the 82 called scenarios and on none in 20.

**Interpretation.** A deterministic rule that searches the frozen contract recovers the feasible holdout instances that the exact model proves feasible. The pinned model, asked independently for a full assignment, misses coverage on a minority of scenarios, and those misses dominate the pooled occurrence ratio. Selecting between the rule and the model, or asking the model to consolidate them, does not recover any occurrence the rule had missed.

**Limits.** One model, one prompt, temperature 0, synthetic scenarios, and a Rule-conditioned decision not to call the model after proved infeasibility. The significant H1 result does not license a claim about other models.

**Answer.** Rule matches the feasible reference and exceeds Direct LLM on the preregistered scenario fraction. Hybrid does not improve that coverage.

## RQ2 — Constraint handling

**Question.** Which violations and failure modes occur, and how does verification separate acceptable proposals, invalid proposals, and insufficient information?

**Evidence.** Verifier codes, date and combined verdicts, and the solver's domain status.

**Findings.** The model's raw trial fraction is 0.911 and its verified fraction is 0.737. The main date-level code is `REQUIRED_MISSING` (6 scenarios for B). Workload and deadline codes are rarer. Six responses are invalid and remain at coverage 0. Sixteen responses say `NOT_EVALUABLE` and give no assignment. The combined verdict does not pass any replayed plan, because clock-time conflict is unevaluated. Insufficient information stays `UNKNOWN` in the reference and `INSUFFICIENT_INFORMATION` in the rule. It is not coded as infeasibility.

**Interpretation.** The verifier is doing the work the LLM-Modulo argument assigns to an external critic: a fluent or partially filled assignment is not accepted merely because it was produced. The critic also refuses to invent a missing duration or limit. That refusal is a different outcome from "no plan exists".

**Limits.** Date-level checks are not a full clock-time validation. The violation entry counts are not independent scenario failures.

**Answer.** Verification separates date-valid plans, date-invalid plans, and missing-information outcomes. Most rejected model coverage is a missing required occurrence, not a provider outage.

## RQ3 — Incremental value of the model

**Question.** Do selection or consolidation improve coverage or schedule quality enough to justify the calls, tokens, latency, and cost?

**Evidence.** H2, H3, H4, H5, and the ledger.

**Findings.** Coverage rescues of a failed rule plan: 0. Consolidation coverage change after Best A/B: 0. Best A/B does raise minimum remaining minutes by 7.74 minutes on 66 matched scenarios (secondary, significant), and on that same subset the deadline buffer is shorter by about one day (exploratory). The model path uses one B call on every paired trial and about 1.95 calls once C is included. Mean estimated cost is USD 0.000832 per paired trial. The run total is USD 0.3411141. Mean trial latency is about 7.9 seconds above the rule's millisecond runtime. Additional verified occurrences from the model path: 0. Cost per additional recovered occurrence is undefined.

**Interpretation.** The reporting rule in the protocol applies: the H2 interval includes zero, so the tokens and latency are additional cost without a demonstrated coverage gain. The minutes result is real on this sample and is bought by a shorter buffer. It does not by itself justify the path as a coverage method. Whether a user would prefer the higher spare minutes is not a hypothesis this study tests.

**Limits.** Cost is an estimate from the published card and the provider's token fields. Latency boundaries differ: rule time is local search, trial time includes the provider. They are not a single speed ranking.

**Answer.** LLM integration does not improve verified coverage over the rule. It sometimes changes which full plan is kept, toward more spare minutes and a shorter deadline buffer, at a small dollar cost and a much larger latency.

## RQ4 — MCP and controlled application

**Question.** Can the same context and verification operations be exposed through MCP while application authorisation and human approval still govern persistent changes?

**Evidence.** Task 41.3C acceptance record. These checks do not test a coverage hypothesis.

**Findings.** Historical fixture `C01` matches between direct dispatch and the frozen MCP server. The frozen server rejects `P3G-001` because its schema admits only `C01`–`C42`. A research-only stdio transport over the same dispatch matches all 100 holdout scenarios for context, rule, and verify, with no payload mismatch. Both servers negotiated protocol revision `2025-11-25`. SDK versions are client 2.4.0, server 2.4.0, and node 2.1.2. The runner does not call `prepare_recovery_application` and does not write a goal. Archived requests contain no API key. No transport-time measurement was stored. The checks replay tool operations. They do not call a model.

**Interpretation.** Payload parity shows that the research operations can cross the MCP boundary without changing the arguments. It does not show that MCP improves planning. The holdout identifiers do not fit the frozen fixture schema, which is an engineering limit of that server, not a coverage zero. Persistent application remains behind the product's confirmation route. The historical mathematics and push-up demonstrations are not reclassified: the mathematics proposal came from a session that invoked the rule planner, and the push-up proposal stayed unverified because the relevant checks were unevaluable. The bearer token used by the product is not presented here as a completed OAuth flow.

**Answer.** Equivalent read and verify operations were reproduced over MCP for the research fixtures, with the negotiated revision recorded and with no write. That supports the engineering claim of controlled exposure. It does not support a claim about model reasoning.

## Scalability and structural difficulty

This section is exploratory. It is not a new confirmatory hypothesis and it uses only archived Phase 3F and Phase 3G results.

Size bands follow the protocol: 1–5, 6–20, and 21–40, with I03 kept as its own search-stress band and with counts above 40 reported separately.

| Band | Scenarios | Required | Feasible references | Rule pooled | Direct LLM pooled |
|---|---:|---:|---:|---|---|
| Small, 1–5 | 70 | 175 | 53 | 146/175 | 135/164 on 66 called scenarios |
| Medium, 6–20 | 16 | 174 | 10 | 116/174 | 99.2/116 on 10 called scenarios |
| Large, 21–40 | 4 | 124 | 4 | 124/124 | 67.2/124 |
| Above 40 | 2 | 238 | 2 | 238/238 | 0/238 |
| Search-stress | 4 | 148 | 0 | 0/148 | not called |

Rule scenario means stay at 1 on the large and above-40 bands. Direct LLM falls to 0.60 and then to 0. The search-stress instances are infeasible. Rule proves that in 17, 19, 29, and 25 nodes. The 256-node cap does not bind. The model is not called, which is the frozen skip, not a measured model failure.

`P3G-073` and `P3G-074` are the above-40 cases. Required counts are 112 and 126. Horizons and daily recurrence make the prompts large: about 291,000 and 408,000 input tokens across the five trials. Output tokens are 4,054 and 4,646 across those trials, and no response sits on the 2,000-token ceiling. The verified failures are incomplete assignments (`REQUIRED_MISSING`) and two invalid responses. Product scope rejection is a separate Track P fact and is not the Track F result. Rule node counts are 113 and 127.

Phase 3F's largest rows are a different design. `weekend-40` and `backtrack-41` were feasible and the rule verified them. `overflow-28` and `halfcap-48` were constructed as infeasible, and the rule stopped at 256 nodes with `SEARCH_FAILED`. The single-call model run verified 4 of 308 required occurrences. Phase 3G does not reproduce that search failure on its own infeasible stress cases, and it does not show a model rescue of a rule failure.

Instance size is not the same thing as difficulty. A one-occurrence daily step can have no product date because tomorrow is already occupied, while a large weekly instance can be a short search. Infeasibility is a property of the contract, not a timeout. The search-stress band is mathematically infeasible and computationally easy for the rule. The above-40 band is mathematically feasible and easy for the rule, and it is where the model's full-assignment responses fail verification. Eligible-date counts, same-step uniqueness, occupancy, and the workload scope change the feasible set even when the required count stays fixed. That is why Track F can verify 624 occurrences where Track P's proved maximum is 91.

No archived case meets all three of the following: the reference proves feasibility, Rule A fails to verify a solution, and Direct LLM or Consolidation verifies one. Coverage rescues and quality changes are different events. The quality changes exist. The coverage rescues do not.

## Literature, without borrowed percentages

PlanBench, TravelPlanner, and Natural Plan report valid-plan rates on their own tasks. Those rates are not recovery fractions and are not placed on one axis with 624/642. The relevant point from that literature is that a generated plan often fails an external check, which is what the raw-versus-verified gap shows here. The LLM-Modulo position treats the model as a candidate generator in front of a sound critic and asks whether the generator earns its cost when a solver already exists. On this holdout the critic is necessary, and the generator does not earn a coverage gain over the rule. Hao et al. obtain high TravelPlanner pass rates by having the model write an encoding that Z3 solves. That is a different architecture from asking the model to emit the assignment. SelfPlanner already returns an incomplete personal schedule when a complete one is not found. Track P is the corresponding choice in this system, and on the proved instances the product heuristic meets the exact maximum, including the proper subsets in `P01`. Artigues et al. compare heuristics by the gap to an exact method aimed at the stated problem. The gaps here are computed only for the contract the solver was given.

## Historical experiments

Task 37 and Phase 3F used earlier scenario sets, and Phase 3F's model arm was a single call. Their verified-coverage pattern is the same in one respect: the hybrid did not raise verified coverage above the rule on the full Task 37 table (224/351 for both), and the Phase 3F model verified far less than the rule (4/308 against 202/308). Phase 3G confirms that pattern on a holdout that was not used to tune the prompts, and it adds the exact reference. It does not confirm a coverage benefit of consolidation. It does record a secondary quality difference that the earlier tables did not test in this form. Methodological differences, including the incomplete provenance of the historical hybrid file, remain. The holdout does not overturn the historical negative coverage result.

## Limits that the evidence supports

The scenarios are synthetic. The model configuration is one pinned snapshot. Search budgets are finite, though the rule did not hit its node cap here. Verification of coverage is date-level. There is no longitudinal user study. Shared eligibility preprocessing limits how independent the CP-SAT encoding is from the date rules, even though the search does not call the rule planner. Scenario identifiers in the frozen prompt follow stratum order. Temperature 0 did not remove all repetition noise.
