# Appendix preparation

The three appendices are not written here. Task 41.5 may draft them only after the student confirms the facts marked below, and only in the form the current ELTE call requires. Understanding an AI-generated passage is not, by itself, independent authorship.

## Appendix A — Résumé, factual skeleton

The résumé can state the following without a personal-credit sentence:

The study concerns recovery of missed occurrences in a personal goal application. It formulates two contracts, full assignment and product partial recovery, and compares a bounded rule search, a pinned language-model generator, a hybrid selector, and a CP-SAT reference on 100 previously unused synthetic scenarios. On the 82 scenarios where the model was called, the model's scenario-mean verified fraction is about 0.105 below the rule. The hybrid matches the rule on coverage. The rule verifies every nonempty scenario the reference proves feasible. The product heuristic matches the proved in-scope maxima, 44 positive and 37 zero, as separate results. The same operations are exposed through MCP, and a person confirms a persistent change.

Add the student's degree programme, supervisors, and a first-person contribution sentence only after confirmation.

## Appendix B — AI usage, categories that actually occurred

Two uses of a model must not be merged.

**Experimental subject.** `gpt-4o-mini`, `gpt-4.1`, and `gpt-5.4` were called as planners in Phases 3C, 3E, and 3F. Phase 3G called `gpt-4o-mini-2024-07-18` as Direct LLM B and Consolidation C. Those calls are the object of the study. Their outputs are archived. They are not "the assistant helped write the paper".

**Research assistant.** Cursor agents and the models behind them were used, across the project, for software implementation, debugging, literature inspection, methodology drafting, mathematical write-up, dataset and runner construction, statistical analysis, and documentation. The Phase 3G statistical pipeline was written and executed by an agent in an environment outside the repository. Literature notes in `RELATED_WORK.md` record which pages were inspected. The assistant did not decide the registered title, the positioning sentence, the decision to freeze the protocol before evaluation, or the decision to keep negative coverage results.

Do not invent a session count, a vendor invoice, or a claim that a particular paragraph was typed by hand. The declaration should list categories, name the experimental model separately, and say that the student reviewed the text and the numbers.

## Appendix C — Attribution checklist

The student should mark each row before the declaration is signed. This file does not mark them.

| Item | What the archive shows | Needs the student's confirmation |
|---|---|---|
| Registered title and positioning sentence | Supplied in the task prompts as the researcher's choice | That the student chose them |
| Protocol `41.3A-v1` frozen before the holdout run | Hashes stored before the paid evaluation | That the student directed that freeze and did not change hypotheses after seeing results |
| Paid model runs | Keys and calls were made from the student's environment; the agent did not print the key | That the student authorised the spend and the cap of USD 7.20 |
| Reading of results | Task 41.3D reports the negative H1 and the empty rescue list | That the student inspected those conclusions and accepts them |
| Implementation of SmartGoal | Production commit `de511961` is on the student's branch | Which modules the student designed, which an agent wrote, and which were reviewed line by line |
| Supervisor | Not named in the research artefacts read for this task | Name, and what the supervisor decided or corrected |
| Other people | Not named | Anyone who built scenarios, ran a session, or applied the mathematics confirmation |
| Mathematics confirmation | A person applied seven rule-planner moves | Who that person was |
| External-agent sessions | Classified as demonstrations, not isolation proofs | Whether the student accepts that classification in the declaration |

The declaration must not say that the student independently designed or implemented a component unless that row has been confirmed. It must not say that an external model invented the applied mathematics plan.

## Length and format

Confirm, before drafting, the faculty's maximum résumé length, the required AI-declaration headings, and whether Appendix C has a mandatory form. Do not invent those constraints.
