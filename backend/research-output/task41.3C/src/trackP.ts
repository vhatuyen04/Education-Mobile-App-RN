/**
 * Frozen product partial procedure, without a database write and without the product LLM path.
 * Full recovery is the product rule probe. Subset search starts only after an INFEASIBLE probe.
 */
import { performance } from 'node:perf_hooks';

import type { ProgressSnapshot } from '../../../src/goals/progressSnapshot.js';
import { searchPartialRecovery } from '../../../src/goals/partialRecovery.js';
import { RECOVERY_HORIZON_DAYS, RECOVERY_ITEM_LIMIT, RECOVERY_LOOKBACK_DAYS, type RecoveryContext } from '../../../src/goals/recoveryContext.js';
import { recoveryPlanner, type RecoveryLimits } from '../../../src/goals/recoveryPlanning.js';
import { RULE_SEARCH_NODE_LIMIT } from '../../../src/research/rulePlanner.js';

type PlannerFile = {
  scenarioId: string;
  snapshot: ProgressSnapshot;
  trackP: {
    constraints: RecoveryLimits;
    eligible?: Array<{ stepId: string; missedDate: string }>;
    eligibleCount: number;
    scopeRejected: boolean;
  };
};

export function runProductRecovery(planner: PlannerFile) {
  const started = performance.now();
  const snapshot = planner.snapshot;
  const eligible = planner.trackP.eligible ?? [];
  const base = {
    scenarioId: planner.scenarioId,
    lookbackDays: RECOVERY_LOOKBACK_DAYS,
    horizonDays: RECOVERY_HORIZON_DAYS,
    futureHorizonDays: snapshot.window.futureHorizonDays,
    itemLimit: RECOVERY_ITEM_LIMIT,
    eligibleCount: planner.trackP.eligibleCount,
    selectedCount: planner.trackP.scopeRejected ? 0 : eligible.length,
    workloadScope: 'recovery_dates' as const,
  };
  if (planner.trackP.scopeRejected) {
    return { ...base, outcome: 'PRODUCT_SCOPE_REJECTED', fullOutcome: null, partialOutcome: null, recovered: 0, verified: 0, probes: 0, searchNodes: 0, runtimeMs: performance.now() - started, dateVerdict: null, combinedVerdict: null, violationCodes: [], notEvaluated: [], quality: null, moves: null };
  }
  if (snapshot.goal.deadline && snapshot.window.truncatedFuture) {
    return { ...base, outcome: 'HORIZON_EXCEEDED', fullOutcome: null, partialOutcome: null, recovered: 0, verified: 0, probes: 0, searchNodes: 0, runtimeMs: performance.now() - started, dateVerdict: null, combinedVerdict: null, violationCodes: [], notEvaluated: [], quality: null, moves: null };
  }
  if (!eligible.length) {
    return { ...base, outcome: 'NO_ELIGIBLE_MISSES', fullOutcome: null, partialOutcome: 'not_attempted', recovered: 0, verified: 0, probes: 0, searchNodes: 0, runtimeMs: performance.now() - started, dateVerdict: null, combinedVerdict: null, violationCodes: [], notEvaluated: [], quality: null, moves: [] };
  }
  const context = {
    snapshot,
    moves: [],
    eligible,
    canPlan: true,
    fingerprint: 'phase3g-research-only',
    timeZone: 'UTC',
    scope: {
      missedWindowDays: RECOVERY_LOOKBACK_DAYS,
      workload: 'goal_only' as const,
      coverage: 'eligible_misses_in_window' as const,
      olderMissesNotAssessed: snapshot.window.truncatedPast,
      planningHorizonDays: RECOVERY_HORIZON_DAYS,
      maxOccurrences: RECOVERY_ITEM_LIMIT,
      repeatedRecoverySupported: false,
    },
  } as RecoveryContext;
  const limits = planner.trackP.constraints;
  const engine = recoveryPlanner(context, limits, eligible);
  const full = engine.probe(RULE_SEARCH_NODE_LIMIT);
  let partial: ReturnType<typeof searchPartialRecovery> | null = null;
  if (full.outcome === 'INFEASIBLE') partial = searchPartialRecovery(context, limits, eligible, engine.dateShortfalls);
  const provenZero = eligible.length === 1 || Boolean(partial?.provenZero);
  const chosen = full.verified ?? partial?.candidates[0] ?? null;
  const moves = chosen?.moves ?? null;
  const verification = chosen && 'verification' in chosen ? chosen.verification : null;
  const recovered = moves?.length ?? 0;
  const verified = verification?.dateVerdict === 'PASS' ? verification.verifiedCoverage.covered : 0;
  const outcome = full.verified
    ? 'FULL_RECOVERY'
    : partial?.candidates.length
      ? 'PARTIAL_RECOVERY'
      : full.outcome === 'INFEASIBLE'
        ? (provenZero ? 'INFEASIBLE' : partial?.budgetReached ? 'SEARCH_FAILED' : 'NO_RECOVERY')
        : full.outcome;
  return {
    ...base,
    outcome,
    fullOutcome: full.outcome,
    fullReasons: full.reasons,
    partialOutcome: full.outcome === 'INFEASIBLE' ? (partial ? 'attempted' : 'missing') : 'not_attempted',
    partialProbes: partial?.probes ?? 0,
    partialSearchNodes: partial?.searchNodes ?? 0,
    budgetReached: partial?.budgetReached ?? false,
    provenZero,
    recovered,
    verified,
    probes: (full.verified ? 1 : 0) + (partial?.probes ?? 0),
    searchNodes: full.searchNodes + (partial?.searchNodes ?? 0),
    runtimeMs: performance.now() - started,
    dateVerdict: verification?.dateVerdict ?? null,
    violationCodes: verification?.violationCodes ?? [],
    notEvaluated: verification?.notEvaluated ?? [],
    quality: chosen && 'quality' in chosen ? chosen.quality : null,
    moves,
    dateShortfalls: engine.dateShortfalls,
  };
}
