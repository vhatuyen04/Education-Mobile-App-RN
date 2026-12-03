# Literature evidence register

Task 41.2, 3 December 2026. This register records the literature used to position the frozen SmartGoal recovery research. It is a reading record for later agents and for the TDK report. It does not replace the papers, and it does not change planner behaviour, prompts, datasets, or historical results.

The starting notes were a focused review of five papers and the Model Context Protocol specification. Those notes were cross-checked against the publications listed below and against the repository. A note is not itself experimental evidence. Where a figure below differs from that earlier note, the correction is stated in the entry.

Inspection labels used here:

| Label | Meaning |
|---|---|
| Full text | The paper or specification page was retrieved and the sections named in the entry were read. |
| Full text, survey | The survey PDF was retrieved. The survey’s own claims about the field were read. The hundreds of papers it cites were not re-read. |
| Preprint HTML | The arXiv HTML was read. No peer-reviewed version was located in this search. |
| Specification pages | The named specification pages were retrieved. Other pages in the same specification were not transcribed. |
| Not transcribed | The source was identified. Its claims are not used as evidence in the report-ready sections. |

SmartGoal figures in the relationship paragraphs come from `EXPERIMENT_HISTORY.md`, `task37/full-v1/report.md`, and the Task 41.1A evidence files. They are repository evidence, not literature evidence.

## Corrections made while checking the sources

- TravelPlanner’s environment is described in the paper as “nearly four million” and “around four million” records. The figure 3.87 million was not found in the inspected arXiv HTML.
- Hao et al. contain two different 97.0% figures. Table 8 gives GPT-4 with the optional JSON stage a 97.0% final pass rate on the 1,000-query test set. A separate sentence says that 92.3% and 97.0% of Mistral-Large’s delivered plans are correct. Those sentences must not be merged.
- Hao et al. Table 1 labels the strongest row “Ours (Claude-3)”. The methods text identifies that model as Claude 3 Opus-20240229. The 93.9% test result is the final pass rate without the extra JSON stage.
- PlanBench’s prompt count is written as approximately 26,250, not as an exact integer.
- Gundawar et al. report 20.6% on the 180-query TravelPlanner validation set in sole-planning mode. That figure is not a test-set result and is not a SmartGoal result.

## P01 — PlanBench

| Field | Record |
|---|---|
| Citation key | `valmeekam2023planbench` |
| Authors | Karthik Valmeekam, Matthew Marquez, Alberto Olmo, Sarath Sreedharan, and Subbarao Kambhampati |
| Title | PlanBench: An Extensible Benchmark for Evaluating Large Language Models on Planning and Reasoning about Change |
| Venue | NeurIPS 2023, Datasets and Benchmarks Track |
| Proceedings URL | https://proceedings.neurips.cc/paper_files/paper/2023/hash/7a92bcdede88c7afd108072faf5485c8-Abstract-Datasets_and_Benchmarks.html |
| Preprint | arXiv:2206.10498, version 4, 26 November 2023 |
| Inspection | Full text. NeurIPS proceedings PDF and arXiv v4 HTML. |

**What the paper contributes.** PlanBench is an assessment framework for classical planning. Problems are generated from PDDL domains, reference planners supply plans, and an automated validator scores the model output. The curriculum separates plan generation, cost-optimal planning, verification, execution reasoning, replanning, plan reuse, goal reformulation, and generalisation. Obfuscated domains, including Mystery Blocksworld, test dependence on familiar names.

**Dataset, as stated.** 600 Blocksworld instances. 500 further Blocksworld instances for plan generalisation. 285 Logistics instances. Approximately 26,250 prompts across tasks, domains, and representations.

**Table 1, Blocksworld, GPT-4, one-example prompts.** These are specimen results for this prompt regime. They are not a universal GPT-4 planning score.

| Task | Correct |
|---|---|
| Plan generation | 206/600 (34.3%) |
| Cost-optimal planning | 198/600 (33%) |
| Plan verification | 352/600 (58.6%) |
| Replanning | 289/600 (48.1%) |
| Plan generalisation | 141/500 (28.2%) |

Instruct-GPT3 (`text-davinci-002`) is the other model in that table and is lower on the same rows. Section 8 lists partial-correctness metrics as a possible later extension. The reported scores are all-or-nothing on each instance.

**Evidence locations.** Section 3, Background. Section 4, Assessment Architecture. Section 5, Current Curriculum for Testing. Section 6, Dataset Details. Section 7, Table 1. Section 8, Conclusion and Future Work.

**Relationship to SmartGoal.** Both lines of work score a candidate with a validator that the model does not control. PlanBench validates action sequences in a classical state-transition domain. SmartGoal checks whether missed occurrences of an existing goal can be assigned to civil dates under deadline, availability, same-step uniqueness, preserved completions, and a known daily workload. A PlanBench instance accuracy and a SmartGoal occurrence-coverage fraction answer different questions.

**Implications that carry over.** Hold the evaluation scenarios apart from development and prompt tuning. Freeze reference assignments. Keep those references out of the planner input. Use one deterministic validator for every method. Report validity, coverage, and optimality as separate outcomes. Describe instance size and structure. An obfuscated-label condition is optional and is not required to state the main result.

**Claims to avoid.** Automated validation and replanning are already part of PlanBench. SmartGoal does not introduce them. PlanBench percentages must not be placed beside 22/43, 202/308, or 224/351.

## P02 — LLM-Modulo frameworks

| Field | Record |
|---|---|
| Citation key | `kambhampati2024llmmodulo` |
| Authors | Subbarao Kambhampati, Karthik Valmeekam, Lin Guan, Mudit Verma, Kaya Stechly, Siddhant Bhambri, Lucas Paul Saldyt, and Anil B. Murthy |
| Title | Position: LLMs Can’t Plan, But Can Help Planning in LLM-Modulo Frameworks |
| Venue | ICML 2024 position paper. PMLR 235, pages 22895–22907 |
| Preprint | arXiv:2402.01817 |
| Inspection | Full text via arXiv HTML. Venue, pages, and author form taken from the PMLR record. |

**What the paper contributes.** The paper argues for a generate–test–critique architecture. A model proposes candidates. External hard critics decide correctness. Soft critics may judge style or preference. A controller sends critique back to the model. Reformulators translate representations. People may refine a domain model or a problem specification. Soundness is attributed to the external critic. Completeness depends on the generator eventually proposing a suitable candidate. Section 3.5 says that, when a combinatorial solver already solves the problem, that solver can be orders of magnitude more economical than an LLM loop.

**Table 1, natural-language plan generation.** Claude 3 Opus is reported at 356/600 (59.3%) on zero-shot Blocksworld and 0/600 on zero-shot deceptive Mystery Blocksworld. The same table shows large drops for the other listed models. The contrast is evidence about sensitivity to names in that experiment. It is not a proof that every current or future model is incapable of planning.

**Related studies inside the paper.** Section 4 summarises other work, including VAL feedback that the authors attribute to a companion study: Blocksworld rising to about 82% within 15 rounds, Logistics to about 70%, and Mystery Blocksworld remaining near 10%. Those numbers are case-study summaries. The underlying studies need to be read before they are treated as primary evidence. Gundawar et al., below, is one of those studies and was inspected separately.

**Relationship to SmartGoal.** SmartGoal uses generation and an external date-level verifier. It does not implement the LLM-Modulo loop. There is no bank of critics, no iterative backprompt until a critic is satisfied, and no model-written domain theory. The historical pipeline is Rule candidate A, one independent LLM candidate B, one conditional consolidation C, and a deterministic verifier. Verification gives a conditional verdict on the candidate that was checked. A rejected candidate is not a proof that every other assignment is impossible. A finished rule search can be such a proof for the implemented constraint set. A search that hits the node cap cannot.

**Why Task 37.2 matters here.** On the 42 frozen scenarios, consolidation rescued 0/42 cases and strictly improved 0/42. Final verified coverage stayed 224/351, the same as Rule A. That negative result is an empirical finding about this pipeline. It is the kind of result Section 3.5 says should be asked for: whether the model call adds enough to justify its cost.

**Implications.** Keep Rule A, independent B, best verified A/B, consolidation C, and the final hybrid as separate rows. Measure latency, calls, tokens, and cost on the runs that have them. Treat a verifier rejection as a property of that candidate. Reserve `INFEASIBLE` for a finished proof and `SEARCH_FAILED` for the node cap.

**Claims to avoid.** The position paper does not prove a universal inability of language models to reason. The VAL case studies are not SmartGoal experiments. Mystery Blocksworld accuracy is not comparable to occurrence coverage.

## P03 — TravelPlanner

| Field | Record |
|---|---|
| Citation key | `xie2024travelplanner` |
| Authors | Jian Xie, Kai Zhang, Jiangjie Chen, Tinghui Zhu, Renze Lou, Yuandong Tian, Yanghua Xiao, and Yu Su |
| Title | TravelPlanner: A Benchmark for Real-World Planning with Language Agents |
| Venue | ICML 2024. PMLR 235, pages 54590–54613 |
| Preprint inspected | arXiv:2402.01622, version 4 |
| Inspection | Full text of the arXiv HTML. PMLR landing page used for the page range. |

**What the paper contributes.** TravelPlanner evaluates language agents on multi-day itinerary construction. Agents may query a static sandbox, or, in sole-planning, receive the needed information and plan directly. Reference plans were written so that every query has a feasible plan. Metrics separate delivery, commonsense micro and macro pass rates, hard-constraint micro and macro pass rates, and a final pass rate that requires the whole plan to pass.

**Dataset, as stated.** 1,225 queries: 45 training queries with human-annotated plans, 180 validation queries, and 1,000 test queries. Nine groups cross three horizons with three difficulty levels. The sandbox is described as nearly four million, and elsewhere around four million, records. The environment is built from public web data and then modified. Commonsense checks follow the authors’ own criteria, which the paper says are not universal.

**Table 3, GPT-4-Turbo.** The 0.6% figure is the two-stage test final pass rate. It is not the best setting in the table.

| Setting | Split | Delivery | Commonsense micro / macro | Hard constraint micro / macro | Final pass |
|---|---|---:|---:|---:|---:|
| Two-stage | Test, 1,000 | 93.1% | 63.3% / 2.0% | 10.5% / 5.5% | 0.6% |
| Direct sole-planning | Test, 1,000 | 100% | 80.6% / 15.2% | 44.3% / 23.1% | 4.4% |

Table 4, sole-planning with the Direct strategy, reports final pass rates of 8.0%, 2.7%, and 2.2% for easy, medium, and hard test queries. The greedy baseline optimises local cost. It is not a complete constraint solver, and its final pass rate in Table 3 is 0.

**Evaluation pipeline.** Key components are extracted from the natural-language plan before the scripts run. The paper states that the experiments use GPT-4-Turbo for that extraction. The scored pipeline therefore includes a model step. It is not a purely deterministic validator.

**Failures named in the paper.** Incorrect tool arguments, repeated invalid actions, exhaustion of the step budget, missing information, identifiers that are not in the sandbox, temporal inconsistency, and violations of a global resource constraint. The paper also shows agents recognising a difficulty without producing a plan that passes.

**Relationship to SmartGoal.** A historical direct LLM call receives a structured recovery context from the runner, which is closer to sole-planning than to two-stage tool search. A live MCP session adds tool calls. The object of planning is different: TravelPlanner creates an itinerary for a new query, whereas SmartGoal reassigns missed occurrences of a goal that already has completed, missed, open, and future dates.

**Implications.** Separate a delivered candidate from a verified success. Report scenario-level full recovery and occurrence-level coverage with their denominators written out. Break failures down by constraint. Stratify scenarios by size, horizon, recurrence, workload, and occupancy. Keep provider failures, schema failures, verifier failures, and search failures in different bins. Include cases with missing facts and cases with a finished infeasibility proof. Use a deterministic baseline that implements the same constraints.

**Claims to avoid.** A TravelPlanner final pass rate and a SmartGoal coverage fraction are not the same statistic. The 0.6% result must stay attached to two-stage GPT-4-Turbo. The benchmark does not score proven infeasible queries, because the reference plans establish feasibility.

## P04 — Formal verification tools

| Field | Record |
|---|---|
| Citation key | `hao2025formalplanning` |
| Authors | Yilun Hao, Yongchao Chen, Yang Zhang, and Chuchu Fan |
| Title | Large Language Models Can Solve Real-World Planning Rigorously with Formal Verification Tools |
| Venue | NAACL 2025, long papers, pages 3434–3483 |
| Preprint | arXiv:2404.11891 |
| Inspection | Full text. NAACL PDF and arXiv HTML. Tables 1 and 8, Appendix B.1, and the repair analysis were read. |

**What the paper contributes.** The model writes a formal encoding of a natural-language query, as constraint-modelling steps and then executable code. Z3 solves that encoding. For an unsatisfiable encoding, `get_unsat_core` identifies conflicting constraints, and the model proposes changes to the query. An optional JSON transcription of the query can precede the encoding. The solver guarantee applies to the encoded model. It holds for the original wording only to the extent that the encoding is faithful. The paper limits the solver to 30 minutes per query.

**TravelPlanner final pass rates read from the paper.**

| Configuration | Validation, 180 | Test, 1,000 |
|---|---:|---:|
| Their framework, Claude 3 Opus, no extra JSON stage | 93.3% | 93.9% |
| Their framework, GPT-4, no extra JSON stage | 93.3% | 90.2% |
| Their framework, GPT-4, with the JSON stage (Table 8) | 98.9% | 97.0% |

The methods text says prompts were designed on three training queries and tuned on the training set. On four further combinatorial domains, with 25 scenarios each, the paper reports an average optimal rate of 89.0% in a zero-shot transfer setting that still includes a travel-planning example and a short domain description. Interactive repair, with simulated users, reaches 81.6% on one dataset and 91.7% on the other within 20 iterations. Appendix B.1 reports an average GPT-4 cost of $0.74 per validation query, and an average runtime of 245.66 seconds over the 179 validation queries that delivered a plan.

**Relationship to SmartGoal.** Hao et al. ask the model to construct the mathematical model. SmartGoal already has a structured recovery problem, and the model, when used, proposes date assignments inside that problem. Their repair changes the original requirements until the encoding becomes satisfiable. Product partial recovery keeps the applicable constraints and may leave some missed occurrences where they are. In the frozen product, that subset search starts only when the full-recovery outcome is `INFEASIBLE`. `SEARCH_FAILED`, `UNKNOWN`, and `INSUFFICIENT_INFORMATION` do not start it.

**Implications.** A research-only CP-SAT or SMT baseline is a strong next measurement, provided it encodes the same constraints and the same objective as the method it is compared with. Report `OPTIMAL`, `FEASIBLE` without a proven optimum, `INFEASIBLE`, and time-budget or model-invalid outcomes separately. Record cost and runtime. Do not change the frozen product planner in order to add that baseline.

**Claims to avoid.** The solver is not an existing SmartGoal component. The 93.9% and 97.0% figures are TravelPlanner final pass rates under their encoding pipeline. They are not occurrence-coverage results, and the two 97.0% figures in the paper must stay distinct. Interactive repair success is measured on modified queries with simulated users and an iteration cap.

## P05 — Resource-constrained project scheduling

| Field | Record |
|---|---|
| Citation key | `artigues2026rcpsp` |
| Authors | Christian Artigues, Sönke Hartmann, and Mario Vanhoucke |
| Title | Fifty years of research on resource-constrained project scheduling explored from different perspectives |
| Venue | European Journal of Operational Research, 328(2), 367–389, 2026 |
| DOI | 10.1016/j.ejor.2025.03.024. Accepted 23 March 2025. Available online 26 April 2025 |
| Inspection | Full text of the open-access article. This is a survey. Its internal citations were not independently re-read. |

**What the survey contributes.** The standard RCPSP assigns activity start times under precedence constraints and cumulative resource limits, usually to minimise makespan. The survey reviews MILP, constraint programming, SAT, SMT, branch-and-bound, priority-rule heuristics, metaheuristics, and hybrids. Section 5.4 names Google OR-Tools CP-SAT among CP/SAT solvers that implement lazy clause generation. It distinguishes exact methods from heuristics by their computational trade-offs. Bounds support pruning, feasibility reasoning, and claims of optimality. Benchmark design should control the instance features that change difficulty. The survey also treats the study of a heuristic’s components as useful even when the heuristic does not set a new performance record.

Section 9 discusses reactive rescheduling after a disruption, stability relative to an existing schedule, preservation of work already begun, slack, resource levelling, and objectives other than makespan. Those ideas belong to the scheduling literature. They are not proprietary to a mobile goal application.

**Relationship to SmartGoal.** A recovery instance assigns missed occurrences to dates. It is not a standard RCPSP. Daily total minutes are a per-date capacity on the sum of durations, not a cumulative resource drawn along an activity’s execution interval. There is no general precedence network. Completed dates stay occupied, which is a domain-specific preservation constraint. The rule planner orders items by fewest feasible dates, then longer duration, then missed date, then step identity, and searches earliest dates with backtracking, prefix pruning, and a 256-node cap. That is deterministic priority ordering with bounded backtracking and constraint-based pruning. A completed exhaustive feasibility search can establish infeasibility for the encoded problem. That result does not make the procedure an objective-optimising branch-and-bound algorithm. `SEARCH_FAILED` means the cap was hit. The historical research contract checks workload on every date in the research scope (`all_dates`, which is also the verifier’s behaviour when `workloadScope` is omitted). The current product contract checks workload on `recovery_dates`. Those scopes are not interchangeable.

The product’s minimum remaining daily minutes is spare capacity on a date after existing load and accepted recoveries. Classical activity slack is a different quantity, usually derived from earliest and latest start times. The NP-hardness of standard RCPSP does not, by itself, settle the complexity of this recovery problem.

**Implications.** An exact research baseline should solve the same formulation as the heuristic. Report the optimality or coverage gap only when the optimum or a valid bound is known. Characterise instances along several dimensions rather than by one size number. Report search nodes and runtime beside coverage. A simple deterministic heuristic remains a legitimate baseline when its contribution can be isolated.

**Claims to avoid.** Do not describe the rule planner as a branch-and-bound optimiser, whether or not its search finishes. Do not equate remaining daily minutes with RCPSP slack. Do not infer the complexity class of SmartGoal recovery from the complexity of standard RCPSP alone. Do not score an `all_dates` plan against a `recovery_dates` plan as though they were the same problem.

## P06 — Model Context Protocol

| Field | Record |
|---|---|
| Citation keys | `mcp2025-06-18`, `mcp2025-11-25` |
| Nature | Technical specification, not an empirical planning study |
| Pages inspected | Lifecycle, transports, and tools for revisions 2025-06-18 and 2025-11-25 |
| Pages not transcribed | The authorisation document and the MCP Apps extension catalogue |

**What the inspected pages specify.** Hosts, clients, and servers communicate with JSON-RPC. The client and server negotiate a protocol revision and a set of capabilities during `initialize`. Tools are discovered and invoked with structured arguments and results. The standard transports named on the inspected pages are stdio and Streamable HTTP. Streamable HTTP requires an `Origin` check and recommends binding a local server to localhost. The tools page says that a human should be able to refuse a tool call, and that clients should confirm sensitive operations. Those are protocol recommendations. They do not implement an application’s own authorisation or its own database transaction.

**What SmartGoal actually uses.** Frozen `backend/package.json` depends on `@modelcontextprotocol/server` 2.4.0, `@modelcontextprotocol/client` 2.4.0, and `@modelcontextprotocol/node` 2.1.2. The product integration test expects the client’s supported revisions to be `2025-11-25`, `2025-06-18`, `2025-03-26`, `2024-11-05`, and `2024-10-07`. A successful connection must negotiate one of those revisions. The test does not archive which revision was negotiated. Task 37’s fixture replay and the live demonstrations likewise do not record a negotiated revision. SDK version and publication date are not a substitute for that record.

The research server `smartgoal-research` serves frozen cases `C01`–`C42` over stdio. It has no database and no model key. The product server `smartgoal` is mounted at `/mcp` and authenticates revocable `sgmcp_` bearer tokens. Read scopes are `goals:read` and `recovery:compute`. The write scope `recovery:write` is optional. This is an application credential. It is not an OAuth authorisation flow. `prepare_recovery_application` stores a pending proposal only when the date verdict is `PASS`. The schedule changes only after a signed-in person applies it. Apply recomputes the fingerprint, writes in one transaction, and rejects a replay with HTTP 409. The card resource `ui://smartgoal/recovery-confirmation` is declared. Live inline rendering of that card was not observed.

**Relationship to the experiments.** Task 37 replayed the same 42 workflows through direct dispatch and the fixture server. Payloads matched in 42/42 cases. Warm paired overhead, excluding inference, had median 4.42 ms over 840 pairs. That is transport and workflow equivalence on those calls. It is not evidence that a model reasons better because the call used MCP.

**Claims to avoid.** Do not state a negotiated protocol revision for the historical or live runs. Do not describe the bearer token as OAuth. Do not treat payload parity as a gain in planning quality. Do not claim that a native MCP App card was shown.

## Supplementary sources

The search on 3 December 2026 was focused. It looked for personal task scheduling, calendar assistance, recurring obligations, and schedule repair that preserves completed work. It was not a database-wide systematic review. Three primary sources were close enough to inspect. One further preprint was inspected because P02 cites it. No paper found in this search is a controlled comparison of rule, direct LLM, and hybrid recovery on an occurrence ledger of personal goals.

### S01 — Natural Plan

| Field | Record |
|---|---|
| Citation key | `zheng2024naturalplan` |
| Authors | Huaixiu Steven Zheng, Swaroop Mishra, Hugh Zhang, Xinyun Chen, Minmin Chen, Azade Nova, Le Hou, Heng-Tze Cheng, Quoc V. Le, Ed H. Chi, and Denny Zhou |
| Title | Natural Plan: Benchmarking LLMs on Natural Language Planning |
| Status | arXiv:2406.04520, version 1, 6 June 2024. No peer-reviewed version was located |
| Inspection | Preprint HTML |

**What was read.** Natural Plan has three tasks: trip planning, meeting planning, and calendar scheduling. Tool output is placed in the prompt, so the model does not have to call a calendar. Calendar scheduling contains 1,000 instances. Each instance asks for one meeting of 30 or 60 minutes among existing calendars, with constraints built so that one solution remains. In the five-shot table, Gemini 1.5 Pro reaches 48.9% on calendar scheduling, GPT-4o 43.7%, and GPT-4 41.2%. Accuracy falls as the number of people or days grows, though the paper describes that drop as less steep than in its trip and meeting tasks. Self-correction does not repair the failures in their ablation.

**Relationship.** This is the closest recent language-model benchmark to personal calendars. It schedules a new meeting. It does not represent DONE, MISSED, TODO, and FUTURE occurrences, and it does not recover a missed recurring obligation. Its accuracy is an exact-match rate on instances with a single constructed solution. It is not occurrence coverage.

**Claim to avoid.** Do not cite 48.9% as a recovery result, and do not cite the preprint as a peer-reviewed conference paper.

### S02 — SelfPlanner

| Field | Record |
|---|---|
| Citation key | `refanidis2011selfplanner` |
| Authors | Ioannis Refanidis and Anastasios Alexiadis |
| Title | Deployment and Evaluation of SelfPlanner, an Automated Individual Task Management System |
| Venue | Computational Intelligence, 27(1), 41–59, 2011 |
| DOI | 10.1111/j.1467-8640.2010.00371.x |
| Inspection | Full article text, including the problem statement, the periodic-task model, the rescheduling rule, and the evaluation |

**What was read.** SelfPlanner schedules an individual’s tasks into a calendar. Tasks may be interruptible and periodic by day, week, or month. Periodic instances are scheduled separately. Locations and travel times matter. The scheduler is a domain-specific squeaky-wheel optimisation heuristic. At login and at scheduling time the system asks whether a past scheduled part was accomplished. Accomplished duration is removed from the remaining duration. A part identified as not accomplished is rescheduled. If the problem is over-constrained, the system can present the best incomplete schedule it found and ask the user to relax domains or constraints.

The evaluation compares interaction effort with commercial calendars on four task-entry situations, and reports a questionnaire. The paper states that the analytic tasks did not themselves require rescheduling, although it discusses rescheduling as a system function. The questionnaire is a preference and usability study.

**Relationship.** Periodic personal tasks, rescheduling of work the user says was not done, and a heuristic subset when the full set does not fit are already published. SelfPlanner’s rescheduling reduces remaining duration after a status question. SmartGoal keeps a completed occurrence in place and assigns a missed occurrence to another civil date, or leaves it missed. SelfPlanner can relax the user’s constraints. Product partial recovery keeps the applicable constraints and drops occurrences only after the full-recovery outcome is `INFEASIBLE`. A search that stops at the node cap, an `UNKNOWN` verdict, or `INSUFFICIENT_INFORMATION` does not authorise that subset search. SelfPlanner has no language-model candidate, no separate date-level verifier with an `UNKNOWN` outcome, and no MCP boundary.

**Claim to avoid.** Do not write that personal rescheduling, periodic tasks, or subset scheduling are absent from prior research.

### S03 — PTIME

| Field | Record |
|---|---|
| Citation key | `berry2011ptime` |
| Authors | Pauline M. Berry, Melinda Gervasio, Bart Peintner, and Neil Yorke-Smith |
| Title | PTIME: Personalized Assistance for Calendaring |
| Venue | ACM Transactions on Intelligent Systems and Technology, 2(4), Article 40, July 2011, 22 pages |
| DOI | 10.1145/1989734.1989744 |
| Inspection | Full article PDF. The system design, preference model, and evaluation framing were read. |

**What was read.** PTIME helps a user arrange meetings and events. It elicits and learns scheduling preferences, solves a constraint problem, and presents options, including relaxations such as a shorter meeting or a dropped participant. The user chooses. Invitees can respond. The reported evaluation is perceived usefulness, together with earlier interviews about calendaring habits. It is a human-in-the-loop calendar study. It is not a longitudinal measure of goal completion.

**Relationship.** Human choice before a schedule is committed is an established pattern. PTIME’s response to an over-constrained request is to relax the request and let the user pick. SmartGoal’s confirmation page asks the person to accept or reject a proposal that has already passed the date checks. The proposal does not shorten the task or delete the missed obligation. PTIME does not verify recovery of a recurring goal against a progress snapshot.

**Claim to avoid.** Do not present human approval as new. Do not present PTIME’s usefulness study as evidence about learning or adherence in SmartGoal. SmartGoal has no corresponding user-outcome study.

### S04 — LLM-Modulo travel case study

| Field | Record |
|---|---|
| Citation key | `gundawar2024llmmodulotravel` |
| Authors | Atharva Gundawar, Mudit Verma, Lin Guan, Karthik Valmeekam, Siddhant Bhambri, and Subbarao Kambhampati |
| Title | Robust Planning with LLM-Modulo Framework: Case Study in Travel Planning |
| Status | arXiv:2405.20625, May 2024. Preprint |
| Inspection | arXiv HTML, including the validation table. Not a peer-reviewed primary experiment. |

**What was read.** The paper instantiates LLM-Modulo on TravelPlanner in sole-planning mode. Critics cover format, hard constraints, and commonsense, and the loop can iterate. All reported runs use the 180-query validation set. The test set is explicitly left for later. Their Table 1 gives GPT-4-Turbo with all critics a 20.6% final pass rate, against 4.4% for their direct GPT-4-Turbo baseline on that validation set. GPT-3.5-Turbo with all critics is reported at 5%. Plan extraction reuses the TravelPlanner implementation, so the scoring pipeline still contains a model step.

**Use in this project.** The preprint shows that an iterative critic loop can raise TravelPlanner validation scores in the authors’ own implementation. P02 cites this line of work as preliminary. It is not evidence about SmartGoal, and the validation-set number must not be quoted as a test-set result.

## Sources considered and not added

Searches also surfaced the broader RCPSP literature already covered by Artigues et al., and meeting-scheduling systems discussed inside the SelfPlanner and PTIME papers. Those citations were not expanded. Adding them would widen the bibliography without a closer match to occurrence-level recovery.

No source inspected here reports the SmartGoal combination of a progress snapshot, full versus partial occurrence recovery, an `UNKNOWN` verdict for missing facts, a separated `SEARCH_FAILED` outcome, a rule-versus-LLM-versus-hybrid comparison, and human-approved persistence through an authenticated MCP server. That sentence describes the inspected set. It does not prove that the combination is absent from every paper that this search did not read.
