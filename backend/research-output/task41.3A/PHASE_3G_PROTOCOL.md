# Phase 3G experimental protocol

Protocol version `41.3A-v1`. Status: designed before any Phase 3G evaluation result. No holdout scenario has been generated, no CP-SAT model has been implemented, and no model call has been made for this protocol.

The registered title is *Progress-Aware and Constraint-Verified Goal Recovery Using Large Language Models and Model Context Protocol (MCP)*. This document defines the study that comes next. It does not rerun Phases 3A–3F or Task 37, and it does not treat those results as preregistered evidence.

Machine-readable fields are in `protocol-config.json`. Metric formulae are in `METRIC_DICTIONARY.md`. Tests and intervals are in `STATISTICAL_ANALYSIS_PLAN.md`. If those files disagree, the run does not start until the disagreement is corrected and the protocol version is incremented.

## Research questions

RQ1, RQ2, and RQ3 are the primary empirical questions. RQ4 is an engineering acceptance question.

**RQ1. Recovery effectiveness.** On previously unused scenarios, how do deterministic Rule, Direct LLM, and Hybrid methods compare in verified occurrence coverage and scenario-level full recovery?

**RQ2. Constraint handling.** Which constraint violations and failure modes occur, and how does deterministic verification distinguish acceptable proposals, invalid proposals, and insufficient-information cases?

**RQ3. Incremental value of LLM integration.** Does LLM candidate selection or consolidation improve recovery coverage or schedule quality enough to justify additional model calls, tokens, latency, and cost?

**RQ4. Interoperability and controlled application.** Can equivalent recovery context and verification capabilities be exposed through MCP while application-level authorisation and human-approved persistent state changes remain in force?

The exact solver is a reference for RQ1 and RQ3. It is not a fifth research question.

Historical results may motivate the direction of a comparison. They are not evidence that the new hypotheses have already been tested.

## What this protocol holds fixed

The implementation under test is commit `de51196`, tag `tdk-implementation-final-v1`, as it exists on branch `research/tdk`. Phase 3G does not modify the rule planner, the verifier, the prompts, or the product recovery path.

Track F calls the frozen research hybrid in `backend/src/research/hybridRecovery.ts` with method `DIRECT_CONTEXT_LLM` (one generation, no revision loop). The system prompt is the frozen `RECOVERY_SYSTEM_PROMPT`, prompt id `tdk-recovery-prompt-v8`. Consolidation uses the frozen instruction string in `consolidate`. Output cap `LLM_MAX_OUTPUT_TOKENS` is 2,000. Temperature is 0. JSON object mode is on. The frozen client does not send a provider seed. This protocol does not add one.

Track P calls the frozen product rule path: `recoveryPlanner` with its default workload scope `recovery_dates`, then `searchPartialRecovery` only when the full-recovery outcome is `INFEASIBLE`. Constants are `RECOVERY_LOOKBACK_DAYS` 14, `RECOVERY_HORIZON_DAYS` 366, `RECOVERY_ITEM_LIMIT` 100, probe limit 16, partial node limit 2,048, and rule node limit 256. The snapshot builder is called with `futureHorizonDays` equal to 365, so `horizonEnd` is the as-of date plus 365 days. That inclusive span is the 366-day horizon named by the constant. The protocol does not change the off-by-one into a different window.

`searchPartialRecovery` is not started after `SEARCH_FAILED`, `UNKNOWN`, or `INSUFFICIENT_INFORMATION`. A date-shortfall bound that the product classifies as `INFEASIBLE` with reason `step_exceeds_available_days` does start subset search, because that outcome is `INFEASIBLE`.

## Hypotheses

Failure to reject a null hypothesis is not evidence of equivalence. No equivalence or non-inferiority margin is declared. A one-occurrence difference is already meaningful on a small required set, and a single absolute margin would not mean the same thing on a large set. Inventing a margin after seeing the results is not permitted. The study therefore reports differences and intervals, and it does not conclude that two methods are the same.

### Confirmatory

All confirmatory coverage hypotheses use Track F, scenarios with at least one required occurrence, and the scenario as the unit. Model arms are summarised within a scenario before any pairing. The primary estimand is the mean paired difference of scenario-level verified-coverage fractions, defined in the metric dictionary.

| Id | Comparison | Null | Alternative | Role |
|---|---|---|---|---|
| H1 | Direct LLM B versus Rule A | Equal mean scenario fractions | The means differ | Primary. Two-sided. Does not assume which arm is higher |
| H2 | Final Hybrid versus Rule A | Equal mean scenario fractions | The means differ | Primary. Two-sided. Does not assume that Hybrid is higher |

H1 and H2 are the only primary tests. Holm’s procedure is applied inside that family of two.

### Secondary confirmatory

These are tested only as a secondary family. A secondary rejection does not overturn a primary interval that includes zero.

| Id | Comparison | Null | Alternative |
|---|---|---|---|
| H3 | Best Verified A/B versus Rule A, minimum remaining daily minutes | Equal mean paired difference on the quality-eligible subset | The means differ |
| H4 | Final Hybrid versus Best Verified A/B, verified-coverage fraction | Equal mean scenario fractions | The means differ |
| H4b | Rule full-recovery indicator versus CP-SAT feasibility | The paired discordant counts are equal | They differ. Exact McNemar, one binary outcome per scenario |

H3 uses only scenario-trials in which both plans have verdict `PASS`, the same verified count, and both quality metrics are defined. Plans that recover different sets are not given a quality winner. If fewer than 10 scenarios are quality-eligible, the Wilcoxon test is not run. The estimate and the interval are still reported when at least two pairs exist. H4 asks whether consolidation changes coverage after the better of A and B has already been chosen. H4b uses one Rule outcome and one solver outcome per scenario. It is not applied to the five model trials.

### Estimation, without a superiority test

| Id | Quantity |
|---|---|
| H5 | Additional calls, tokens, latency, and estimated cost of the model-assisted arms relative to Rule A |
| H6 | Track F coverage gap of Rule, Direct LLM, and Final Hybrid against the CP-SAT full-recovery reference |
| H6P | Track P coverage gap of the product partial procedure against the CP-SAT maximum-coverage reference |

H5 is how RQ3’s cost half is answered. Extra cost is interpreted as justified only when the corresponding coverage interval lies entirely above zero. An interval that includes zero is reported as extra spend without a demonstrated coverage gain. That sentence is a reporting rule, not an equivalence claim.

### Exploratory

Exploratory analyses cannot be promoted to confirmatory findings after the results are seen.

- Stratum-family breakdowns of the H1 and H2 differences: feasible-intention, infeasible-intention, partial-opportunity, insufficient-information, empty, and search-stress.
- RQ2 violation profiles and the cross-tabulation of planner outcome against verifier verdict.
- Deadline-buffer differences on the same quality-eligible subset used by H3.
- The separate lexicographic solver, where a proven optimum of that second model exists.
- Track P quality comparison, and only where product coverage equals the proven maximum coverage.

RQ2 itself is confirmatory as a description. It does not have a superiority hypothesis. The dictionary fixes the tables before the run.

### Engineering acceptance

These are pass or fail criteria for RQ4. They are not hypothesis tests.

| Id | Criterion |
|---|---|
| E1 | On all 100 Track F tasks, direct dispatch and the research fixture MCP server return equal payloads for `get_recovery_context`, `generate_rule_recovery_plan`, and `verify_recovery_plan`. The verifier input is the Rule assignment when one exists, and an empty assignment list otherwise. Provider calls during E1: zero |
| E2 | The research runner does not call `prepare_recovery_application` and does not insert a recovery move |
| E3 | The parity log records the protocol revision the SDK actually negotiated. The historical runs did not record it. This observation does not change the server |
| E4 | Archived requests contain no API key, bearer token, or `.env` value |

The mathematics and push-up demonstrations are not repeated. Existing integration tests of token scope and HTTP 409 replay are not re-run, because this protocol does not change that code. A failure of E1 is an engineering failure. It is not coded as verified coverage of zero.

## Experimental tracks

Track F and Track P answer different problems. Their coverage figures are never added, averaged, or plotted as one series.

### Track F — historical-compatible full recovery

Every required occurrence is assigned exactly once. Workload scope is explicitly `all_dates`. Omitting the field happens to select the same verifier behaviour, because the skip applies only when the scope equals `recovery_dates`. Track F still writes `all_dates` into every task so the contract is visible in the artefact.

Arms, in evaluation order:

1. Rule A, once per scenario.
2. CP-SAT full-recovery reference, once per scenario.
3. For each of five trials: Direct LLM B, then Consolidation C if the frozen skip rules allow it.
4. Best Verified A/B and Final Hybrid, derived from that trial’s A, B, and C records. No extra model call.
5. The lexicographic CP-SAT model, only as the secondary quality reference, and only when the feasibility model has status `OPTIMAL` and is satisfiable.

Skip rules copied from the frozen hybrid, not redesigned:

- Rule outcome `INFEASIBLE`: do not call B or C.
- Required set empty and A verified: do not call B or C.
- Otherwise call B once.
- Do not call C when B’s own deterministic precheck sets a fresh infeasibility proof, when the required set is empty and a verified original exists, or when neither A nor B has an assignment list.
- Otherwise call C once.

A `SEARCH_FAILED` or `INSUFFICIENT_INFORMATION` result from A does not skip B.

This track does not claim byte-identical reproduction of the Task 37 runner. The Task 37 manifest digest of `hybridRecovery.ts` does not match the frozen file. Phase 3G hashes the file it executes and stores that digest.

### Track P — product partial recovery

Track P evaluates the frozen product partial procedure on the same generated snapshots, under product eligibility and `recovery_dates`.

Eligibility follows `loadRecoveryContext`: an occurrence is eligible when its date is before the as-of date, its status is `MISSED`, its step is active, and that missed date is not already the source of a recovery move. The snapshot window uses a 14-day lookback. `resolveRecoveryScope` refuses a selection above 100 misses. The protocol does not silently keep the first 100.

The full-recovery probe uses the product planner. Subset search runs only if that probe’s outcome is `INFEASIBLE`. The subset search is `searchPartialRecovery`: at most 16 probes and 2,048 nodes, each probe still capped at 256 rule nodes.

The CP-SAT maximum-coverage reference uses the same eligible set, the same `recovery_dates` workload rule, and the same preserved occupancy. It does not use the Track F required set when that set differs.

No partial LLM planner is added. The historical prompt requires a full assignment of `schedulingContext.required`. The product HTTP route can run the hybrid for a full attempt and only then call the same subset search, but that hybrid uses the product context formatter, including eligible-date masks and the `recovery_dates` instruction, and it raises the output cap from 2,000 to 8,192 when more than 48 items are eligible. That is a second frozen configuration, not the Track F arm. Putting it in Track P would create a second model experiment and a second prompt. Track P therefore does not call it. The model comparison stays in Track F. The partial procedure compared with the solver is the rule probe plus the conditional subset search.

## Dataset

The primary holdout is 100 new synthetic scenarios, ids `P3G-001` through `P3G-100`. They are not a sample of real users. A synthetic holdout can separate tuning from evaluation. It cannot show that the same rates would hold for goals written by other people.

The 100 scenarios are allocated before any planner runs. Stratum size is a quota, not a discovered result. Characteristics overlap on purpose. The design is not a full factorial.

| Stratum | n | What the generator must construct |
|---|---:|---|
| F01 | 8 | Intended full-recovery feasible, 1–5 required items, horizon at most 14 days, loose daily capacity |
| F02 | 6 | Intended feasible, 1–5 required, tight but still feasible capacity |
| F03 | 8 | Intended feasible, 6–20 required, horizon 15–60 days |
| F04 | 4 | Intended feasible, 21–40 required |
| F05 | 4 | Intended feasible, horizon 61–180 days, loose capacity |
| F06 | 4 | Intended feasible, deadline within 7 days of the as-of date, including at least two cases that place a recovery on the deadline |
| F07 | 4 | Intended feasible, at least one explicit blocked civil date and one blocked weekday |
| F08 | 4 | Intended feasible, existing TODO or FUTURE occupancy on otherwise eligible dates |
| F09 | 6 | Intended feasible, at least two recurrence families in the same scenario |
| I01 | 6 | Intended proved infeasible by same-step date capacity: free dates for one step fewer than that step’s required misses |
| I02 | 4 | Intended proved infeasible by workload: an item longer than the daily limit, or items that cannot share a day and outnumber the open days |
| I03 | 4 | Intended infeasible by a counting argument, with enough items that a 256-node search may stop. The counting argument is stored as a reference. It is not given to the planner |
| P01 | 6 | Intended product partial opportunity: full assignment is date-infeasible for at least one step, and a nonempty proper subset fits under `recovery_dates` |
| P02 | 2 | More than 100 product-eligible misses. Expected product result: scope rejection. The solver is not run on a silently truncated prefix |
| U01 | 4 | Numeric daily limit, at least one required duration missing |
| U02 | 3 | Daily limit omitted, and workload status not `UNRESTRICTED` |
| U03 | 3 | Availability explicitly null |
| U04 | 3 | At least one step with no definite schedule |
| U05 | 3 | Workload status explicitly `UNRESTRICTED`, no numeric limit, null durations allowed by that rule |
| E01 | 4 | Empty Track F required set |
| X01 | 4 | Same-step uniqueness is the binding constraint, with at least two misses of one step |
| X02 | 3 | A monthly recurrence |
| X03 | 3 | A custom-date recurrence |

The quotas sum to 100. Daily, weekly, monthly, and custom recurrence are all present: monthly and custom have their own quotas, and daily and weekly recurrence are required inside F09, I01, and P01. Search-budget stress is I03. Insufficient information is U01–U04. Explicit unrestricted workload is U05.

Size bands for Track F required counts are 1–5 (small), 6–20 (medium), and 21–40 (large), except I03, which may contain 28–48 required items so that the node cap can bind. I03 may therefore hit the 2,000-token output cap. The cap stays 2,000. Truncation is a recorded model failure, not a reason to raise the cap after inspecting answers.

### Generator contract

Task 41.3B writes the generator. This protocol fixes its inputs.

- Master seed `20261203`.
- Scenario seed: SHA-256 of the UTF-8 string `phase3g-v1|{stratumId}|{index}|20261203`. The generator uses that digest as its only random source. It does not call `Math.random`.
- As-of date: `2026-12-03` for every scenario, stored on the scenario. Deadlines and missed dates are offsets from that date.
- Identifiers: `P3G-001` … `P3G-100`, assigned by sorting stratum id then index, not by a performance score.
- Each scenario stores the snapshot, the Track F required list, the constraint object with `workloadScope` set per track at evaluation time, and the stratum id. Track P eligibility is recomputed by the product rule. It is not copied from the Track F required list.
- A reference file stores counting arguments, hand-built feasible assignments where the stratum promises one, and the generator’s intended class. Runners that plan or verify do not open that file. The scorer may open it after the solver and the planners have written their outputs.

Validation before the dataset is frozen:

- Every identifier is unique. The canonical scenario hash is unique.
- Required item ids are unique inside a scenario. Dates are civil dates. A required miss is strictly before the as-of date.
- Quotas match the table above.
- No scenario’s pattern key collides with another new scenario or with a Phase 3E or Phase 3F task.

The pattern key is the canonical JSON of recurrence family per step, duration multiset, Track F required count, horizon length in days, daily limit or its absence, availability kind, and stratum family. Dates are excluded, so a shifted copy of an old scenario still collides. A collision is rejected and the next seed draw is used, up to 50 draws. If 50 draws collide, generation of that cell stops and the protocol is blocked. The cell is not filled by editing an old scenario.

The dataset freeze writes SHA-256 of the task file, the reference file, and the manifest. Evaluation does not start while those hashes are absent. The holdout is not used to repair the planner or to edit a prompt. Any debugging uses the separate development fixtures.

### Development fixtures

Twelve fixtures, `DEV-01` through `DEV-12`, are built by hand in Task 41.3B. They are not part of the 100. They exist so the solver can be checked on instances whose optima are known by enumeration. At least four are small enough that every feasible assignment can be listed by hand: one feasible full assignment, one infeasible full assignment, one partial-recovery instance with a known maximum coverage, and one instance with a missing duration. A solver candidate that the common verifier rejects fails the fixture, even if the solver reports `OPTIMAL`.

## Model configuration

Checked on 3 December 2026 against the OpenAI deprecation list. `gpt-4o-mini-2024-07-18` is the default snapshot of `gpt-4o-mini`. It is deprecated, with a published shutdown date of 14 January 2027, and the deprecation page still lists it as accepting API requests until that date. No live `GET /v1/models` call was made in this task. The pinned identifier stays `gpt-4o-mini-2024-07-18` because it is the Task 37 snapshot and it is still the documented snapshot.

| Field | Value |
|---|---|
| Provider | OpenAI Chat Completions, `https://api.openai.com/v1/chat/completions` |
| Model | `gpt-4o-mini-2024-07-18` |
| Temperature | 0 |
| Response format | `json_object` |
| Max output tokens | 2,000 |
| Request timeout | 45 seconds, the frozen non-reasoning client timeout |
| Seed | Omitted, matching the frozen client |
| Retries inside the client | None for malformed JSON or an explicit API error body that is not a transient status |
| Transient retries | At most two further attempts of the same trial slot after a timeout, HTTP 429, or HTTP 5xx. Each attempt is stored. A success on a retry occupies that same slot. It is not a sixth trial |

The run refuses to start if the provider rejects the pinned model. It does not substitute `gpt-4o-mini`, `gpt-6-luna`, or any other id. A substitution, if one becomes necessary before any evaluation response is stored, is a new protocol version with a written reason. A substitution after a response has been stored is a deviation, and the stored responses remain in the archive.

Five trials means five fresh provider responses. Cached Task 37 replies, pilot replies, and replayed JSONL files are not trials.

Rule A is deterministic and is executed once. The five trials share that record.

Order: scenarios in identifier order, and inside a scenario trials 1 through 5. There is no interim look at H1 or H2 for the purpose of stopping early. Concurrency is at most two provider requests. If 429 responses persist, concurrency falls to one under the retry rule already stated.

## Exact-solver formulation

Task 41.3B implements this model with OR-Tools CP-SAT as a research-only program. The production planner is not linked to it, and the solver does not call `planRuleRecovery` or replay its branching decisions. OR-Tools is not in `backend/package.json` at the time of this protocol. The package version is therefore unknown. Task 41.3B records the version it installs. This protocol does not invent one.

### Shared decision variables

For a required or eligible occurrence \(i\) and a civil date \(d\):

\[
x_{i,d} \in \{0,1\}.
\]

\(x_{i,d}\) may be 1 only if \(d\) is eligible for \(i\): on or after the as-of date, on or before the deadline when a deadline exists, not explicitly blocked, and not already occupied by the same step. Completed dates of a step stay occupied. The solver does not create a duration, a limit, an availability list, or a weekday.

Same-step uniqueness, with \(o_{s,d}=1\) when step \(s\) already occupies date \(d\):

\[
o_{s,d} + \sum_{i: s(i)=s} x_{i,d} \le 1.
\]

### Workload

Let \(p_s\) be the duration of step \(s\) and \(L\) an explicit daily limit. Existing minutes on date \(d\) are \(e_d\).

Track F, scope `all_dates`, when every relevant duration and \(L\) are known:

\[
e_d + \sum_i p_{s(i)} x_{i,d} \le L
\]

for every date in the research scope that carries existing load or a possible assignment.

Track P, scope `recovery_dates`, under the same knowledge condition:

\[
e_d + \sum_i p_{s(i)} x_{i,d} \le L \quad \text{for every } d \text{ with } \sum_i x_{i,d} \ge 1.
\]

Dates that receive no assignment are not constrained by \(L\) in Track P. The Track F inequality is not substituted for them.

If a numeric limit is absent and workload status is explicitly `UNRESTRICTED`, neither inequality is added. If a numeric limit is absent and workload is not explicitly unrestricted, or a required duration is missing while a numeric limit exists, the scenario is domain-level insufficient information. The solver is not built. Its status is `MODEL_INVALID` only when a model was built and then rejected by the solver API. Domain-level insufficient information is recorded as `NOT_MODELLED`, which the reports map to the protocol outcome `UNKNOWN` with reason `insufficient_information`. That reason is not the solver’s own search status.

A one-minute lower bound may prove overload when a limit exists and an unknown duration sits on a checked date. It may not be stored as a manufactured duration. If the lower bound already exceeds \(L\), the model may emit the contradiction and return `INFEASIBLE`. If the lower bound does not exceed \(L\), the missing duration remains insufficient information and the model is not solved.

### Track F objective

Primary model: assign every required occurrence once.

\[
\sum_d x_{i,d} = 1 \quad \text{for every required } i.
\]

No secondary objective is attached to this model. A finished satisfiable solve is `OPTIMAL` for this satisfaction model. A finished unsatisfiable solve is `INFEASIBLE`. A time limit without a proof is `UNKNOWN`. A failure to construct the model for any reason other than the insufficient-information rule is `MODEL_INVALID`.

Separate lexicographic model, used only for the secondary quality reference: the same equations, then maximise the minimum remaining daily minutes on dates where \(L\) and the durations are known, then maximise the civil-day gap between the latest assigned recovery date and the deadline. This second model is not the coverage reference. It is solved only after the primary model is `OPTIMAL` and satisfiable.

### Track P objective

\[
\sum_d x_{i,d} \le 1 \quad \text{for every eligible } i,
\]

\[
\text{maximise } \sum_{i,d} x_{i,d}.
\]

`OPTIMAL` means the maximum coverage is proved. `FEASIBLE` means a feasible assignment was found and the search did not prove optimality. The coverage gap is then a bound: solver upper bound minus the product’s verified count, not an exact gap. `INFEASIBLE` means even the empty assignment violates a constraint that does not depend on the \(x\) variables, such as existing load already over the limit on a date the scope still checks. An empty assignment is otherwise feasible, so a normal partial instance is not `INFEASIBLE` merely because some misses stay put. `UNKNOWN` is the time limit. `MODEL_INVALID` is a broken encoding.

A lexicographic refinement among assignments that achieve the proved maximum is secondary. It is solved only when the product’s verified count equals that maximum. Quality is not compared across unequal coverage.

### Solver settings

One search worker. Random seed 1. Track F primary time limit 30 seconds. Track F lexicographic time limit 30 seconds. Track P primary time limit 60 seconds. Track P lexicographic time limit 30 seconds. The log stores the objective value, the best bound, the solve time, the worker count, the seed, the solver version, and the status.

Every solver assignment is passed through `verifyRecoveryPlan` with the track’s workload scope. A candidate that the verifier does not pass cannot be used as a reference, and the scenario’s solver status becomes `MODEL_INVALID` with reason `verifier_rejected_solver_candidate`. That check is a safeguard against an encoding mistake. It is not how the solver searches.

## Computational budget

Repeated trials apply only to provider responses. Rule, product partial search, and CP-SAT run once per scenario per track.

### Model calls

Maximum planned logical calls, if no skip rule fires and every trial requests B and C:

\[
100 \times 5 \times 2 = 1{,}000.
\]

Absolute attempt ceiling, with two transient retries on every logical call:

\[
1{,}000 \times 3 = 3{,}000.
\]

Planning assumption for an expected count, not a hypothesis: strata I01, I02, and E01 are 14 scenarios in which the rule is expected either to prove infeasibility or to verify an empty plan, and therefore to skip B and C. The other 86 scenarios are budgeted at both calls:

\[
86 \times 5 \times 2 = 860.
\]

If those 14 scenarios instead return `SEARCH_FAILED` or `INSUFFICIENT_INFORMATION`, B is called and the count moves toward 1,000. The money reserved below does not depend on the assumption.

### Tokens and cost

The planning rate card is the one stored in the Task 37 runner: $0.15 per million input tokens, $0.60 per million output tokens, and $0.075 per million cached input tokens, with the source URL recorded there. Cached tokens are not assumed. This task did not re-read a live price table. Before the first paid call, Task 41.3C re-reads the provider’s price for `gpt-4o-mini-2024-07-18` and writes the numbers it finds. If they differ, the dollar envelope is amended and the protocol version is incremented before any evaluation response is kept. Token counts below do not change with that amendment. Dollar figures do.

Reserved envelope at 8,000 input tokens and 2,000 output tokens per logical call:

| Envelope | Calls | Input tokens | Output tokens | Input cost | Output cost | Total |
|---|---:|---:|---:|---:|---:|---:|
| Planned maximum | 1,000 | 8,000,000 | 2,000,000 | $1.20 | $1.20 | $2.40 |
| Attempt ceiling | 3,000 | 24,000,000 | 6,000,000 | $3.60 | $3.60 | $7.20 |

Expected figure, using 4,000 input tokens and 400 output tokens on 860 calls, as a planning scale rather than a forecast: about $0.52 of input and $0.21 of output, about $0.72 in total.

The run stops opening new logical calls when the cumulative estimate, using the confirmed rate and the observed token counts, reaches $7.20. Scenarios not started remain resumable. Completed and failed attempts stay in the archive. Unfavourable results are not deleted to make room.

Provider fields that omit token counts stay null. Their cost stays null. The missing cost is reported as missing. It is not filled from the envelope.

### Solver time and storage

Sequential upper bound if every secondary solve also runs:

\[
100 \times (30+30) + 100 \times (60+30) = 15{,}000 \text{ seconds},
\]

about 4.2 hours, plus fixture solves. One worker keeps the search deterministic. Raw JSON for 1,000 calls at the token envelope is on the order of a few hundred megabytes. The archive directory is `backend/research-output/phase3g/`, created by the later task, not by this one.

## Execution order

1. Freeze this protocol: hash the four Task 41.3A files into the future manifest before generating data.
2. Task 41.3B generates the 100 scenarios, the reference file, and the 12 development fixtures, then installs and checks the research-only solver.
3. Solver fixtures must match the hand-enumerated optima before any holdout solve.
4. On the holdout, run Rule A, the product partial procedure, and both CP-SAT primary models. No provider call in this step.
5. Run engineering checks E1–E4. No provider call.
6. Run the five model trials in identifier order.
7. Close the attempt log. Then compute derived arms, metrics, and the statistical report.

A crash resumes from the last stored trial slot. A stored failure is not overwritten by a later success. An operator may append an extra slot beyond five only under a versioned amendment made before that extra response is used in a confirmatory table. The primary tables use slots 1–5, including their failures under the missing-data rule.

## Reproducibility

The Phase 3G manifest will contain the protocol version and the SHA-256 of each protocol file; the dataset manifest and dataset hash; the source commit; the SHA-256 of `rulePlanner.ts`, `verifyRecoveryPlan.ts`, `hybridRecovery.ts`, `recoveryPrompt.ts`, `llmClient.ts`, `partialRecovery.ts`, `recoveryPlanning.ts`, and `recoveryContext.ts`; the exact prompt text and its hash; the solver package version once known; the model configuration; run identifiers; raw requests and responses with secrets removed; parsed candidates; verifier reports; solver logs; per-scenario and per-trial tables; aggregates; and failure logs.

The manifest records the file hashes of the code that ran. It does not claim those hashes equal the incomplete Task 37 manifest. API keys, bearer tokens, and unrelated personal data are not archived. The redaction function already used by the client is necessary and not sufficient: the archive step also scans for `sk-` and `Bearer ` patterns and refuses to seal a manifest if one remains.

## Threats to validity that this design accepts

The scenarios are synthetic and author-specified by this protocol. Quota labels such as “intended feasible” are generation intentions. The feasible-only metric uses the solver, not the intention. A new synthetic holdout still does not represent real users.

Temperature 0 without a seed can still vary. Five trials estimate that variation for this provider and this prompt. They do not estimate another model.

The 256-node cap, the 16-probe partial budget, and the solver time limits can all return an unresolved status. Those statuses stay in their own columns.

Track F and Track P use different workload scopes and different eligible sets. A reader who averages them will be contradicted by the report, which will not contain that average.

The primary tests are two. The study is not powered by a sample-size calculation. Intervals will be wide if the scenario differences are heterogeneous. Width is reported. It is not a reason to add scenarios after seeing the interval.

## Protocol freeze

Version `41.3A-v1` is frozen when Task 41.3B writes its hash into the dataset manifest, and in any case before the first holdout scenario is saved. A change made before any evaluation response, solver holdout output, or dataset file exists is a new version with a short amendment note. A change motivated by those outputs is a deviation. Deviations are listed. They are not edited back into this version’s hypotheses.

Phase 3G has not been run.
