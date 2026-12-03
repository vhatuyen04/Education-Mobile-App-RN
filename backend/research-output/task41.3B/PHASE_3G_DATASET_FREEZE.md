# Phase 3G dataset freeze

Protocol version `41.3A-v1`. Amendment: none. The freeze file was written before holdout generation, and the generator checked every protocol and source digest before creating a scenario.

Manifest SHA-256: `7f7d72214c483f5e9bee86296075366479c840352be8d0e125fbed2f140d6e52`

The manifest hashes the planner inputs, the hidden references, the solver records, the validation records, the generator, the solver, the materialiser, and the verifier bridge. It also records the protocol freeze and the dependency pin. The prose documents in this directory are outside that digest, so this paragraph can name the digest without changing it.

## Protocol and source digests

| File | SHA-256 |
|---|---|
| `backend/research-output/task41.3A/PHASE_3G_PROTOCOL.md` | `04b4c3eccc90a7cfb809d5a373da27268cac37a8d8e739bed94b5c6d215af9ba` |
| `backend/research-output/task41.3A/METRIC_DICTIONARY.md` | `e74ad92ab1a1248979090113cde049cbb7c491e3cc5abc2a45f7ef30cfc79bc9` |
| `backend/research-output/task41.3A/STATISTICAL_ANALYSIS_PLAN.md` | `284a992da5213c542e518766c793ed60962bd1a37e4fe6e4ad2c66c1d7faa1ad` |
| `backend/research-output/task41.3A/protocol-config.json` | `51ece69209471b3883e84bdefb04b4f43abc255d4e04d00835aa50150c092970` |
| `backend/src/research/rulePlanner.ts` | `ae335e5ad93443fc574a59446811d5572616916faf6db60efa5f8012162a17ff` |
| `backend/src/goals/verifyRecoveryPlan.ts` | `9bd71312fc7efbd75d22ae1155638aca5ff759128e1133ce8d8740cd67d5337e` |
| `backend/src/research/hybridRecovery.ts` | `c369cb846d9c75548a2220b0e0a3fa1597e537401d305b70645d13fa33da2731` |
| `backend/src/research/llm/recoveryPrompt.ts` | `0e22887d7f9f1e9bdabcdd1daff26789029e2a77dbd76ebedbafb1dc09f58b6c` |
| `backend/src/research/llm/llmClient.ts` | `3894c098a65a566982d986b8906ac04626887966bbe4480287b6540a805b37b2` |
| `backend/src/goals/partialRecovery.ts` | `70c135065914bfeaa7acbce3368fe1d86416f700bf1b26866a2fc7703bfe15ea` |
| `backend/src/goals/recoveryPlanning.ts` | `e2d37fa9d4c3e2a11ae074607790988c52ab07586a0b4962b36dabbaccf70f63` |
| `backend/src/goals/recoveryContext.ts` | `2d4ce568dd4c1591324b340974eb636d29ad14a1c3816137d39dd6c75e9bb511` |

Production commit: `de511961e91046a1948fc24d95f1199a70535ad6`, tag `tdk-implementation-final-v1`.

Documentation commit at the start of this task: `f3395f29754d931ea4985004c628180903efe8b7`, tag `tdk-research-documentation-v1`.

These source digests were checked again when the manifest was closed. They still match.

## Dataset

| Item | Value |
|---|---|
| Holdout | 100 scenarios, `P3G-001`–`P3G-100` |
| Development fixtures | 12, `DEV-01`–`DEV-12` |
| As-of date | 3 December 2026 |
| Master seed | `20261203` |
| Draw used | 0 for every cell |
| Rejections | 0 |
| Reproduction | Canonical JSON of the two materialised files is equal |
| Solver | OR-Tools CP-SAT `9.14.6206`, Python 3.13.5, 1 worker, seed 1 |

Requirements digest: `12c05780edf45ec3acd82da1cbc8095ef139efcfad4db8bbc8b43465e4ea9fe0`.

Lock digest: `0ac54f1f2d6a34f94de9f5c1159cf56c828ecc14596201e5f529e74915f630a5`.

The virtual environment remains at `C:\Users\hatuy\.cache\phase3g-ortools`. It is not part of the repository.

Later experiments must read the frozen planner files. They must not regenerate them and must not overwrite `data/holdout`.

## Ready for Task 41.3C

`py/phase3g/runner_foundations.py` loads a planner file and rejects a reference key. The reference loader is a separate function. Trial identifiers are `{scenarioId}/trial-{n}` for trials 1 to 5. The skip rules follow the protocol: a rule outcome of `INFEASIBLE` skips Direct LLM B and Consolidation C; a verified empty plan skips both; `SEARCH_FAILED` and `INSUFFICIENT_INFORMATION` do not skip B. Consolidation is also skipped when B's precheck is a fresh infeasibility proof, or when neither A nor B has an assignment list.

A local smoke test loaded all twelve development planner files and checked those four skip examples. It made no model call and did not run a planner on the holdout.

The later runner still has to execute the frozen planner, the frozen prompt, the five provider trials, the conditional consolidation, the derived Best Verified A/B and Final Hybrid arms, resumable checkpoints, raw request and response capture, and the computational budget. Those executions belong to Task 41.3C. The pinned model remains `gpt-4o-mini-2024-07-18`. No live model-list or price-table call was made. The price card has to be reconfirmed before the first paid call.

## What this freeze does not contain

No paid model call was made. No Rule, Direct LLM, or Hybrid holdout comparison was run. No statistical test was computed. Production source, frozen prompts, and the historical Phase 3E, Phase 3F, and Task 37 artefacts were not edited.

The one unresolved reference item is the secondary quality model of P3G-074. Its coverage proof is `OPTIMAL`. Its lexicographic search stopped at 30 seconds with a feasible incumbent and a separate bound. The quality optimum is not claimed.
