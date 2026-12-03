# TDK report outline

The page limit, résumé length, and the exact wording of the three appendices must be taken from the current ELTE TDK call before Task 41.5 fixes the manuscript length. This outline does not set a page count.

Historical experiments explain how the method was built. Phase 3G supplies the principal controlled numbers. Development logs, unrecovered prompts, and individual scenarios stay in the repository except for the named examples.

Positioning sentence, to appear in the introduction and to be reused rather than paraphrased into a novelty claim:

> The study focuses on the application and comparative evaluation of established planning and constraint-solving techniques within the personal goal recovery domain.

## 1. Introduction

Personal goal management, missed recurring occurrences, and the cost of rewriting completed history. The two contracts in one paragraph. Four research questions. The five-part contribution list: formulation, comparative evaluation, experimental infrastructure, the SmartGoal system, and MCP with human-approved persistence. State that the principal evidence is a 100-scenario holdout under a protocol frozen before evaluation.

## 2. Background and related work

Cite only `TDK_REFERENCES.bib`. PlanBench, LLM-Modulo, TravelPlanner, Hao et al., the RCPSP survey, SelfPlanner, PTIME, Natural Plan, and the two MCP revisions. Do not place their percentages on one axis with 624/642 or 224/351. The useful claims are: an external critic is not the model's own label; a model can emit an assignment that then fails; exact and heuristic methods are compared by the gap on a stated problem; personal schedulers already return incomplete plans; tool protocols recommend a human check and do not score a planner.

## 3. Problem formulation and research questions

Occurrence states, the two contracts, and RQ1–RQ4. RQ4 is an engineering question. Say so before any table. Point to Chapter 4 for the equations.

## 4. Recovery planning and verification

The formulation and the seven procedures from `REPORT_METHODS_AND_ARCHITECTURE.md`. One worked partial example (`P3G-067`) and one missing-information example (`P3G-075`). State that a 256-node stop is not a proof, a verifier rejection is not global infeasibility, and a verified plan is not an optimal plan. The Rule Planner does not optimise the lexicographic objective.

## 5. SmartGoal architecture and MCP

The diagram in the methods note. Authentication, scopes, preparation, browser confirmation, fingerprint, and replay. Separate the fixture server, the research-only stdio adapter, and the product server. Put OAuth, one-click connection, public deployment, and inline MCP Apps rendering in Chapter 9.

## 6. Experimental design and how the method evolved

A short narrative of Phases 3A–3F and Task 37, with one historical table and an explicit statement that those sets are not pooled. Then the Phase 3G design: prespecified protocol, 100 unused scenarios, 12 development fixtures, hidden CP-SAT reference, five nested trials, Rule-conditioned model calls, and the analysis plan. Name the unit of analysis before the results.

## 7. Results

Lead with Track F populations, then H1, then the degenerate H2 and H4, then H3 as a selector result and a buffer trade-off, then H4b with the empty-set explanation and the supplementary nonempty split, then Track P as a separate section, then cost, then violations, then the exploratory size section. Use the 41.3D figures and `tables/results-tables.tex`. Every numerator names its denominator.

## 8. Discussion

Answer RQ1–RQ4 in prose. Compare the holdout with Task 37 and Phase 3F without adding the fractions. State that no archived case required the model to recover a feasible instance the rule had missed. Relate the verifier to the LLM-Modulo critic and the product subset to SelfPlanner, without borrowing their rates.

## 9. Limitations and future work

One consolidated list, not a repetition in every chapter. Future work may name OAuth, a longitudinal user study, clock-time verification, and a broader model comparison that would have to be designed as a new study. Those items are not results.

## 10. Conclusion

The positioning sentence, the three supported findings (rule matches the nonempty feasible reference; this model configuration is lower on the scenario mean; the in-scope product heuristic matches the proved maxima), and the coverage result for the hybrid (no observed gain). No equivalence language.

## 11. References

`backend/research-output/TDK_REFERENCES.bib`. Do not add a citation that is not in the evidence register.

## Appendices

A. Résumé, drafted from `APPENDIX_PREPARATION.md` after the student confirms the contribution facts.
B. AI-usage declaration, with the experimental model separated from assistant tools.
C. Declaration of research results, signed only after the student completes the checklist.

## Tables and figures to place

| Asset | Chapter |
|---|---|
| `task41.3D/figures/fig01-trackf-coverage` | 7, Track F |
| `fig02-paired-intervals` | 7, H1–H2–H4 |
| `fig03-raw-verified` | 7, RQ2 |
| `fig04-violations` | 7, failures |
| `fig05-stability` | 7, repeated trials |
| `fig06-size-bands` | 7, exploratory size |
| `fig07-trackp-reference` | 7, Track P |
| `fig08-quality` | 7, H3 |
| `tables/results-tables.tex` | 7 |
| Architecture and pipeline diagrams | 4 and 5, drawn from the methods note |
| One historical comparison table | 6, with a caption that forbids pooling |

Do not add a chart that repeats Figure 1. Do not draw a diagram of an OAuth flow or an inline MCP App.
