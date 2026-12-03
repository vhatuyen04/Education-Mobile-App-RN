import { occurrenceKey, type RecoveryContext, type RecoveryMove } from './recoveryContext.js';
import { recoveryPlanner, type RecoveryLimits } from './recoveryPlanning.js';
import { RULE_SEARCH_NODE_LIMIT } from '../research/rulePlanner.js';

const PROBE_LIMIT = 16;
const NODE_LIMIT = 2048;
type Scope = RecoveryContext['eligible'];
type Shortfalls = ReturnType<typeof recoveryPlanner>['dateShortfalls'];
type Probe = ReturnType<ReturnType<typeof recoveryPlanner>['probe']>;
type Verified = NonNullable<Probe['verified']>;

export function canonicalMoves(moves: RecoveryMove[]) {
  return [...moves].sort((a, b) => a.stepId.localeCompare(b.stepId) || a.missedDate.localeCompare(b.missedDate));
}

export function searchPartialRecovery(context: RecoveryContext, limits: RecoveryLimits, requested: Scope, shortfalls: Shortfalls) {
  const dateCaps = new Map(shortfalls.map(row => [row.stepId, row.availableDates]));
  const oldest = [...requested].sort((a, b) => a.missedDate.localeCompare(b.missedDate) || a.stepId.localeCompare(b.stepId));
  const included = new Map<string, number>();
  const pool = oldest.filter(({ stepId }) => {
    const count = included.get(stepId) ?? 0;
    if (count >= (dateCaps.get(stepId) ?? Infinity)) return false;
    included.set(stepId, count + 1);
    return true;
  });
  const durations = new Map(context.snapshot.steps.map(step => [step.id, step.taskDurationMinutes ?? Number.MAX_SAFE_INTEGER]));
  const shortest = [...pool].sort((a, b) => (durations.get(a.stepId) ?? Number.MAX_SAFE_INTEGER) -
    (durations.get(b.stepId) ?? Number.MAX_SAFE_INTEGER));
  const probes = new Map<string, Probe>();
  const verified = new Map<string, Verified>();
  let searchNodes = 0;
  const scopeKey = (scope: Scope) => JSON.stringify(scope.map(item => occurrenceKey(item.stepId, item.missedDate)).sort());
  const hasBudget = () => probes.size < PROBE_LIMIT && searchNodes < NODE_LIMIT;
  function probe(scope: Scope) {
    const key = scopeKey(scope);
    const cached = probes.get(key);
    if (cached) return cached;
    if (!hasBudget()) return null;
    const result = recoveryPlanner(context, limits, scope).probe(Math.min(RULE_SEARCH_NODE_LIMIT, NODE_LIMIT - searchNodes));
    probes.set(key, result);
    searchNodes += result.searchNodes;
    if (result.verified) {
      const moves = canonicalMoves(result.verified.moves);
      verified.set(JSON.stringify(moves), { ...result.verified, moves });
    }
    return result;
  }

  const upper = Math.min(requested.length - 1, pool.length);
  const orders = [shortest, pool].map(items => ({ items, low: 1, high: upper }));
  while (hasBudget() && orders.some(order => order.low <= order.high)) {
    for (const order of orders) {
      if (order.low > order.high) continue;
      const count = Math.ceil((order.low + order.high) / 2);
      const trial = probe(order.items.slice(0, count));
      if (trial?.verified) order.low = count + 1;
      // A smaller scope is a search heuristic when this probe is unresolved.
      else order.high = count - 1;
    }
  }

  if (!verified.size && requested.length > 1) {
    const remaining = oldest.filter(item => dateCaps.get(item.stepId) !== 0);
    const representatives = [...new Set(remaining.map(item => item.stepId))]
      .map(stepId => remaining.find(item => item.stepId === stepId)!);
    for (const item of [...representatives, ...remaining]) {
      if (!hasBudget()) break;
      probe([item]);
    }
  }

  const candidates = [...verified.values()];
  const tiers = new Map<number, Verified[]>();
  for (const candidate of candidates) {
    const count = candidate.moves.length;
    const tier = tiers.get(count) ?? [];
    tier.push(candidate);
    tiers.set(count, tier);
  }
  const ranked = [...tiers].sort(([a], [b]) => b - a).flatMap(([, tier]) => {
    const metrics = (['minRemainingMinutes', 'deadlineBufferDays'] as const)
      .filter(metric => tier.every(item => item.quality[metric] != null));
    return tier.sort((a, b) => {
      for (const metric of metrics) {
        const difference = b.quality[metric]! - a.quality[metric]!;
        if (difference) return difference;
      }
      return 0; // Stable probe order breaks ties.
    });
  });
  const excluded = oldest.flatMap(item => {
    if (dateCaps.get(item.stepId) === 0) return [{ ...item, reasons: ['step_exceeds_available_days'] }];
    const trial = probes.get(scopeKey([item]));
    return trial?.outcome === 'INFEASIBLE' ? [{ ...item, reasons: trial.reasons }] : [];
  });
  // Singleton failures apply to their exact source dates. A representative miss
  // cannot prove that the other misses of its step are impossible.
  const provenZero = !ranked.length && requested.length > 0 && excluded.length === requested.length;
  return { candidates: ranked.slice(0, 3), excluded, provenZero, probes: probes.size, searchNodes, budgetReached: !hasBudget() };
}
