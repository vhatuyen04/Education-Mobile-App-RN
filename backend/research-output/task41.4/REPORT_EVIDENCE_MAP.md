# Report evidence map

Phase 3G claims go through `task41.3D/CLAIMS_EVIDENCE_REGISTER.md` before they enter the report. If this map and that register disagree, the register and the JSON win. Historical claims go through `EXPERIMENT_HISTORY.md` and the phase summaries, not through a Phase 3G denominator.

| Chapter | Write from | Do not write from |
|---|---|---|
| Introduction | This folder's synthesis and outline | `docs/TDK_RESEARCH_CONTEXT.md`, `docs/SMARTGOAL_CURRENT_STATE.md` |
| Related work | `RELATED_WORK.md`, `LITERATURE_EVIDENCE_REGISTER.md`, `TDK_REFERENCES.bib` | Uninspected papers, or a percentage borrowed from PlanBench or TravelPlanner |
| Formulation | `REPORT_METHODS_AND_ARCHITECTURE.md`, `EXPERIMENT_HISTORY.md` mathematical section, `task41.3B/EXACT_SOLVER_FORMULATION.md` | A description of the rule search as an integer-program solver |
| Architecture | Methods note, `AGENTS.md`, `RESEARCH_DECISIONS.md` product section | A diagram of unimplemented OAuth or MCP Apps |
| Design history | `EXPERIMENT_HISTORY.md`, `TDK_RESEARCH_AUDIT.md`, `task37/full-v1/report.md` | A pooled 3E+3F+3G table |
| Results | `FINAL_RESULTS_REGISTER.md`, `task41.3D/HYPOTHESIS_TEST_RESULTS.md`, `STATISTICAL_RESULTS.md` | The word "preregistered" in the hypothesis note |
| Discussion | `task41.3D/SCIENTIFIC_INTERPRETATION.md`, corrected by the synthesis | A claim that the shorter deadline buffer is an improvement |
| Limitations | Synthesis and `RESEARCH_GAP.md` | A novelty score |
| Appendices | `APPENDIX_PREPARATION.md` | An authorship claim the student has not confirmed |

## Claim routes for the results chapter

| Statement | Source | Limitation to print beside it |
|---|---|---|
| H1, this model is lower on the scenario mean | `hypothesis-tests.json`, 82 scenarios, 69/82 versus 302/410 | One pinned model and prompt |
| Pooled companion 624/642 versus 301.4/642 | `statistical-results.json` arms | Not the test statistic |
| H2 and H4 observed zero differences | Same file, degenerate tests | Not equivalence |
| H3 +7.74 minutes and buffer −1.02 days | H3 and `deadlineBuffer` | Selector-induced; buffer is a trade-off |
| H4b 69/0/4/14, no significance claim | McNemar table | Empty-set coding; nonempty split is descriptive |
| Rule 624/624 on nonempty feasible | Track F populations | 13 unknown scenarios excluded |
| Track P 44/44 and 37/37 | `trackp-gaps.json` | Do not merge with 91/641 or with Track F |
| No model rescue | `examples` / rescue list in `statistical-results.json` | Phase 3F search failures were constructed as infeasible |
| MCP 100/100, revision `2025-11-25` | `task41.3C/MCP_ACCEPTANCE_RESULTS.md` | No latency; not the product HTTP server |
| Task 37 transport | `task37/full-v1/report.md` | Historical, inference excluded |
| Phase 3F 202/308, 202/308, and 4/308 | The three summary JSON files | Different prompts and token budgets |

## Citation keys

`valmeekam2023planbench`, `kambhampati2024llmmodulo`, `xie2024travelplanner`, `hao2025formalplanning`, `artigues2026rcpsp`, `refanidis2011selfplanner`, `berry2011ptime`, `zheng2024naturalplan`, `gundawar2024llmmodulotravel`, `mcp2025-06-18`, `mcp2025-11-25`.

## Figures and tables

Existing and sufficient for Chapter 7:

- `backend/research-output/task41.3D/figures/fig01-trackf-coverage.svg` and `.png`
- `fig02-paired-intervals`
- `fig03-raw-verified`
- `fig04-violations`
- `fig05-stability`
- `fig06-size-bands`
- `fig07-trackp-reference`
- `fig08-quality`
- Captions in `figures/CAPTIONS.md`
- `tables/results-tables.tex` (Track F means, McNemar, size bands)

Still to draw while writing the report, from the methods note, not from a new experiment:

1. SmartGoal client, API, database, and product MCP.
2. Recovery pipeline from snapshot to date verdict.
3. Rule, Direct LLM, verifier, Best A/B, consolidation, and hybrid selection.
4. Read-only tool call versus prepare, browser confirmation, and one-shot apply.
5. Experimental workflow: protocol hash, hidden reference, five trials, analysis.

Those five diagrams must not show OAuth, a public deployment, or an inline MCP App.

## Reproducibility pointers

Protocol hashes and the dataset manifest `7f7d72214c483f5e9bee86296075366479c840352be8d0e125fbed2f140d6e52` are in the Task 41.3C execution manifest. The analysis manifest is `task41.3D/data/analysis-manifest.json`, SHA-256 `fa11a48275fa72762524951056da5eac871798f6b01d45e4fc86b27d78fca5d9`. The analysis command is the Python entry in `task41.3D/STATISTICAL_RESULTS.md`. OR-Tools 9.14.6206 solved the reference and is not a production dependency.
