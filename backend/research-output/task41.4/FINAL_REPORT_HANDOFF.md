# Handoff for Task 41.5

Task 41.5 writes the TDK report, the reference list, and the three appendices. It does not open a new experiment. Phase 3G is closed.

## Identity

- Title: Progress-Aware and Constraint-Verified Goal Recovery Using Large Language Models and Model Context Protocol (MCP).
- Positioning sentence, used as written: "The study focuses on the application and comparative evaluation of established planning and constraint-solving techniques within the personal goal recovery domain."
- Branch `research/tdk`. Production freeze `de511961e91046a1948fc24d95f1199a70535ad6`, tag `tdk-implementation-final-v1`. Documentation checkpoint `f3395f29754d931ea4985004c628180903efe8b7`, tag `tdk-research-documentation-v1`.
- Protocol `41.3A-v1`. Dataset manifest `7f7d72214c483f5e9bee86296075366479c840352be8d0e125fbed2f140d6e52`. Analysis manifest `fa11a48275fa72762524951056da5eac871798f6b01d45e4fc86b27d78fca5d9`.

## What to read first

1. `task41.4/FINAL_RESULTS_REGISTER.md`
2. `task41.4/FINAL_RESEARCH_SYNTHESIS.md`
3. `task41.3D/CLAIMS_EVIDENCE_REGISTER.md`
4. `task41.4/TDK_REPORT_OUTLINE.md` and `REPORT_EVIDENCE_MAP.md`
5. `TDK_REFERENCES.bib` for citations, and `APPENDIX_PREPARATION.md` before any first-person sentence

`EXPERIMENT_HISTORY.md` remains the detailed history. Do not paste it into the report.

## Findings the report should actually make

- On 82 paired scenarios, Direct LLM scenario mean 302/410 is about 0.105 below Rule scenario mean 69/82. Interval \([-0.173, -0.046]\). Adjusted \(p = 0.00315\). Pooled counts 301.4/642 and 624/642 are a companion, not the mean.
- Hybrid coverage equals Rule on those 82 scenarios. The difference is identically zero, the signed-rank statistic is undefined, and equivalence was not tested. H4 is the same kind of result against Best Verified A/B.
- Best Verified A/B, a selector that can keep Rule, is 7.74 minutes higher on minimum remaining minutes on 66 matched scenarios, and 1.02 days shorter on deadline buffer. The buffer change is a loss of flexibility.
- H4b on 87 scenarios is 69 / 0 / 4 / 14, exact \(p = 0.125\), adjusted \(p = 0.25\). No significance claim, because the interval excludes zero and the test does not. The four discordances are empty sets. The nonempty descriptive split is 69 / 0 / 0 / 14.
- Rule verifies 624/624 nonempty reference-feasible occurrences. No model trial rescues a feasible instance the rule missed.
- Track P matches 44/44 positive optima and 37/37 zero nonempty optima. Overall product coverage 91/641 is a different ratio. Two over-cap scenarios are rejected.
- MCP: historical 42/42 and median warm overhead 4.42 ms; Phase 3G 100/100 payload agreement and revision `2025-11-25`, with no new timing.

## Contributions to describe, without a novelty score

Application-specific formulation of the two recovery contracts; a comparative evaluation against an exact reference; reproducible protocol, dataset, runner, and analysis; a working mobile and backend system; MCP exposure with scoped credentials and human-approved persistence.

## Limitations to keep

Synthetic scenarios. One pinned Phase 3G model. Historical prompts and token budgets differ, so `gpt-5.4` at 202/308 and `gpt-4o-mini` at 4/308 are not a ranking. Finite search. Date-level verification, not clock time. No longitudinal users. Shared eligibility preprocessing. Scenario identifiers in the frozen prompt follow stratum order. Task 37 hybrid provenance is incomplete. External sessions are demonstrations. `P3G-074` quality is unproved. Derived arms are selection policies. Intervals are over this constructed set.

## Corrections the draft must not undo

Do not call the protocol preregistered. Do not put 624/642 in parentheses after the scenario mean. Do not call the shorter buffer an improvement. Do not say H3 shows that an independent model plan is generally better. Do not call H2 or H4 equivalence or a conventional non-significant test. Do not treat empty-set discordances as rule failures. Do not give the 13 unknown scenarios an exact gap, and do not treat product `INFEASIBLE` as the solver's `UNKNOWN`. Do not import Task 37 latency into Phase 3G or time the product server through the stdio adapter. Do not say every historical model scored 4/308. Do not say the output cap truncated `P3G-073` or `P3G-074`. Do not say MCP improves reasoning, that the study estimates real-user recovery, or that a new scheduling algorithm was proved.

## Assets

Figures and LaTeX tables: `backend/research-output/task41.3D/figures/` and `tables/results-tables.tex`. Methods, diagrams-as-text, and architecture: `REPORT_METHODS_AND_ARCHITECTURE.md`. Bibliography: `TDK_REFERENCES.bib`.

## Appendices

Draft A–C from `APPENDIX_PREPARATION.md` only after the student confirms authorship rows and the faculty's required form. Do not invent the supervisor's contribution or claim that the student independently wrote each module.

## Claims that must not be made

Hybrid improves coverage. The methods are equivalent. The model is required for large feasible instances. MCP improves planning. The frozen fixture server accepts `P3G` identifiers. Date-level `PASS` is clock-time freedom. `P3G-074` has a proved quality optimum. Phase 3F and Phase 3G form one coverage rate. Temperature 0 guarantees identical responses. Provider failures explain H1. The additional USD 0.34 bought extra verified occurrences.
