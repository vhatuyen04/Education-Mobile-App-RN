# Task 41.3C experiment execution

The runner is research-only. It lives under `backend/research-output/task41.3C/` and does not modify `backend/src`.

## Frozen functions

Track F calls `createHybridPlanner` and therefore the frozen `planRuleRecovery`, `runLlmRecovery` method `DIRECT_CONTEXT_LLM`, `RECOVERY_SYSTEM_PROMPT` (`tdk-recovery-prompt-v8`), `parseRecoveryPlan`, `mapRecoveryItems`, `mergeRecoveryAssignments`, `verifyRecoveryPlan`, and `dateLevelRecord`. The research adapter supplies Phase 3G tasks to that planner. It does not reimplement selection. This is not a claim of byte-identical Task 37 reproduction.

Track P calls `recoveryPlanner(...).probe(256)` and, only when that outcome is `INFEASIBLE`, `searchPartialRecovery`. The product limits are the frozen ones: lookback 14, horizon constant 366, future offset 365, at most 100 selected misses, workload `recovery_dates`, 16 probes, 2,048 nodes, and 256 nodes on the full probe. `recoveryPlanner.generate` is not called, so the product route's second prompt and 8,192-token cap are not part of this evaluation. No goal row is written. `prepare_recovery_application` is not called.

## Commands

From `backend/`:

```bash
npx tsx research-output/task41.3C/src/mockValidate.ts
npx tsx research-output/task41.3C/src/execute.ts local
npx tsx research-output/task41.3C/src/execute.ts llm
npx tsx research-output/task41.3C/src/mcpParity.ts
npx tsx research-output/task41.3C/src/replay.ts
```

Track P quality, with the external interpreter and the Task 41.3B package path:

```bash
set PYTHONPATH=research-output/task41.3B/py
python research-output/task41.3C/py/trackp_quality.py
python research-output/task41.3C/py/finalize.py
```

`execute.ts llm` skips a trial file whose `complete` field is true and replays a successful archived attempt instead of calling the provider again. A second `llm` process must not be started against the same ledger.

## What ran

Rule A and the product procedure each ran once on all 100 scenarios. Direct LLM B and Consolidation C used the frozen skip rules. Five trial identifiers, `{scenarioId}/trial-1` through `trial-5`, were planned for every scenario. All 500 trial files are `complete: true`. The spending stop was not reached. No trial was discarded or repeated in order to obtain a better plan.

Logical calls: 800. Physical attempts: 801. The extra attempt is one 45-second timeout on `P3G-029/trial-2/B`, followed by a successful retry of the same logical call. Input tokens 3,020,666, of which 2,283,776 were cached. Output tokens 98,829. Estimated cost USD 0.3411141. Successful responses have no missing usage fields. The timeout has no usage and was charged USD 0.

The provider identifier on every successful response was `gpt-4o-mini-2024-07-18`.

## Reference join

Frozen Track F and Track P solver records were read after the candidates had been written. They were not solved again. The additional Track P lexicographic models are under `data/trackp-quality/` and do not replace the frozen primary files.

## Residual limitations

The frozen prompt contains `scenarioId`. Those identifiers follow stratum order. The allocation table, certificates, and reference answers were not placed in any prompt. Archived requests contain no `originalPlans` field on Direct LLM B, and no stratum, certificate, or optimum field.

Physical attempt files are nested, because the attempt identifier contains slashes. Every attempt is still stored, and a finished attempt is not overwritten. A future resume of an interrupted logical call should read that nested index.
