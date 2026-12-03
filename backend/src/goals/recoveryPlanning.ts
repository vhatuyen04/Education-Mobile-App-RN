import type { LlmClient } from '../research/llm/llmClient.js';
import { validateUserAvailability } from '../research/availability.js';
import { createHybridPlanner, makeScorer } from '../research/hybridRecovery.js';
import { measureRecoveryCoverage } from '../research/experiment/coverage.js';
import { dateLevelRecord } from '../research/experiment/experimentRunner.js';
import { mapRecoveryItems, type ItemAssignment } from '../research/llm/parseRecoveryPlan.js';
import { buildSchedulingContext } from '../research/llm/schedulingContext.js';
import type { ResearchToolResult } from '../research/mcp/service.js';
import { planRuleRecovery, RULE_SEARCH_NODE_LIMIT } from '../research/rulePlanner.js';
import { utcMidnightFromCivil } from './recurrenceSchedule.js';
import { type RecoveryConstraints, type RecoveryPlan, type RecoveryWorkloadScope, verifyRecoveryPlan } from './verifyRecoveryPlan.js';
import { occurrenceKey, type RecoveryContext, type RecoveryMove } from './recoveryContext.js';

export type RecoveryLimits = Pick<RecoveryConstraints, 'availability' | 'dailyWorkloadLimitMinutes'> & { unrestrictedWorkload?: true };
const requestCase = 'owned-goal';
// Compact JSON for 100 date assignments uses under 5 KB, even with three-digit item IDs.
const LARGE_RECOVERY_OUTPUT_TOKENS = 8192;

function findDateShortfalls(
  snapshot: RecoveryContext['snapshot'],
  selected: RecoveryContext['eligible'],
  occupiedByStep: ReadonlyMap<string, ReadonlySet<string>>,
  availability: RecoveryLimits['availability'],
) {
  const { asOf, window, goal: { deadline } } = snapshot;
  if (!deadline || deadline < asOf || window.truncatedFuture || window.to !== deadline || !window.from || window.from > asOf) return [];
  const start = utcMidnightFromCivil(asOf);
  const end = utcMidnightFromCivil(deadline);
  if (!start || !end) return [];

  // Count an optimistic set of dates. Unknown availability and workload can only reduce it.
  const knownAvailability = validateUserAvailability(availability).length === 0 ? availability : null;
  const unavailableDates = new Set(knownAvailability?.unavailableDates);
  const unavailableWeekdays = new Set(knownAvailability?.unavailableWeekdays);
  const dates: string[] = [];
  for (let time = start.getTime(); time <= end.getTime(); time += 86_400_000) {
    const day = new Date(time);
    const date = day.toISOString().slice(0, 10);
    if (!unavailableWeekdays.has(day.getUTCDay()) && !unavailableDates.has(date)) dates.push(date);
  }
  const scheduled = new Set(snapshot.steps.filter(step => step.occurrenceStatus === 'scheduled').map(step => step.id));
  const counts = new Map<string, number>();
  for (const { stepId } of selected) counts.set(stepId, (counts.get(stepId) ?? 0) + 1);
  return [...counts].flatMap(([stepId, requiredDates]) => {
    if (!scheduled.has(stepId)) return [];
    const occupied = occupiedByStep.get(stepId);
    const availableDates = dates.filter(date => !occupied?.has(date)).length;
    return availableDates < requiredDates ? [{ stepId, requiredDates, availableDates }] : [];
  });
}

export function recoveryPlanner(
  context: RecoveryContext, limits: RecoveryLimits, eligible = context.eligible,
  workloadScope: RecoveryWorkloadScope = 'recovery_dates',
) {
  const { snapshot } = context;
  const sourceIds = [...new Set(eligible.map(item => item.stepId))];
  const shadowIds = new Map(sourceIds.map((id, index) => [id, 'recovery:' + index]));
  const requiredRecovery = eligible.map(item => ({ ...item, stepId: shadowIds.get(item.stepId)! }));
  const misses = new Set(eligible.map(item => occurrenceKey(item.stepId, item.missedDate)));
  // Background work keeps its original identity so the verifier counts it as existing load.
  const projected = {
    ...snapshot,
    steps: [...snapshot.steps, ...snapshot.steps.filter(step => shadowIds.has(step.id))
      .map(step => ({ ...step, id: shadowIds.get(step.id)! }))],
    occurrences: snapshot.occurrences.map(row => misses.has(occurrenceKey(row.stepId, row.date))
      ? { ...row, stepId: shadowIds.get(row.stepId)! } : row),
  };
  const occupiedByStep = new Map(sourceIds.map(id => [id, new Set<string>()]));
  for (const { stepId, date } of [...snapshot.occurrences, ...snapshot.unscheduledCompletions, ...snapshot.completionsOutsideWindow]) {
    occupiedByStep.get(stepId)?.add(date);
  }
  const reservedDatesByStep = new Map(sourceIds.map(id => [shadowIds.get(id)!, occupiedByStep.get(id)!]));
  const asOf = snapshot.asOf;
  const { availability } = limits;
  const dateShortfalls = findDateShortfalls(snapshot, eligible, occupiedByStep, availability);
  const task = { scenarioId: requestCase, snapshot: projected, requiredRecovery, constraints: { ...limits, workloadScope, requiredRecovery } };
  const aliases = new Map(projected.steps.map((step, index) => [step.id, 'S' + (index + 1)]));
  const alias = (id: string) => aliases.get(id) ?? null;

  function check(assignments: ItemAssignment[]) {
    const mapped = mapRecoveryItems(requiredRecovery, assignments);
    const moves: RecoveryMove[] = [];
    const plan: RecoveryPlan = { goalId: snapshot.goal.id, activities: [] };
    const seen = new Set<string>();
    const rejected = new Set<string>();
    if (new Set(assignments.map(item => item.itemId)).size !== assignments.length) rejected.add('INVALID_ASSIGNMENTS');
    if (!mapped.ok) rejected.add('INVALID_ASSIGNMENTS');
    else for (const [index, item] of mapped.assignments.entries()) {
      const original = eligible[Number(assignments[index].itemId.slice(1)) - 1];
      if (!original) {
        rejected.add('INVALID_ASSIGNMENTS');
        continue;
      }
      const key = occurrenceKey(original.stepId, item.recoveryDate);
      if (seen.has(key) || occupiedByStep.get(original.stepId)?.has(item.recoveryDate)) rejected.add('SAME_STEP_DATE_OCCUPIED');
      if (item.recoveryDate > snapshot.window.horizonEnd) rejected.add('OUTSIDE_PLANNING_HORIZON');
      seen.add(key);
      moves.push({ ...original, recoveryDate: item.recoveryDate });
      plan.activities.push({ activityId: assignments[index].itemId, stepId: item.stepId, date: item.recoveryDate });
    }
    const result = dateLevelRecord(verifyRecoveryPlan(projected, plan, task.constraints));
    // This API accepts independent availability and workload settings. The shared
    // verifier represents unrestricted workload through an availability object.
    // Keep its unknown-availability verdict and use the explicit workload check.
    if (limits.availability === null && limits.unrestrictedWorkload) {
      const workload = verifyRecoveryPlan(projected, plan, {
        requiredRecovery, workloadScope,
        availability: { unavailableDates: [], unavailableWeekdays: [], workload: { status: 'UNRESTRICTED' } },
      }).checks.find(check => check.code === 'WORKLOAD');
      if (workload?.status === 'PASS') result.notEvaluated = result.notEvaluated.filter(code => code !== 'WORKLOAD');
    }
    const raw = measureRecoveryCoverage({ asOf, requiredRecovery, plan }).covered.length;
    const dateVerdict = rejected.size ? 'FAIL' : result.verdict;
    return {
      moves,
      verification: {
        dateVerdict, violationCodes: [...rejected, ...result.violationCodes], notEvaluated: result.notEvaluated,
        rawCoverage: { covered: raw, required: requiredRecovery.length },
        verifiedCoverage: { covered: dateVerdict === 'PASS' ? raw : 0, required: requiredRecovery.length },
      },
    };
  }

  function runRule(maxSearchNodes?: number) {
    if (dateShortfalls.length) return {
      outcome: 'INFEASIBLE' as const, reasons: ['step_exceeds_available_days'], searchNodes: 0,
      searchNodeLimit: maxSearchNodes ?? RULE_SEARCH_NODE_LIMIT, assignments: null, candidate: null, checked: null,
    };
    const rule = planRuleRecovery({ ...task, reservedDatesByStep, maxSearchNodes });
    const itemIds = new Map(requiredRecovery.map((item, index) => [occurrenceKey(item.stepId, item.missedDate), 'R' + (index + 1)]));
    const assignments = rule.recoveryAssignments?.map(item => ({
      itemId: itemIds.get(occurrenceKey(item.stepId, item.missedDate))!, recoveryDate: item.recoveryDate,
    })) ?? null;
    return {
      outcome: rule.outcome, reasons: rule.reasons, searchNodes: rule.searchNodes, searchNodeLimit: rule.searchNodeLimit, assignments,
      candidate: rule.plan?.activities.map(({ stepId, date, durationMinutes }) => ({
        stepId: alias(stepId), date, durationMinutes: durationMinutes ?? null,
      })) ?? null,
      checked: assignments ? check(assignments) : null,
    };
  }

  function probe(maxSearchNodes: number) {
    const { outcome, reasons, searchNodes, assignments, checked } = runRule(maxSearchNodes);
    if (!assignments || !checked || checked.verification.dateVerdict !== 'PASS' ||
        checked.verification.verifiedCoverage.covered !== eligible.length || checked.moves.length !== eligible.length) {
      return { outcome, reasons, searchNodes, verified: null };
    }
    const quality = makeScorer({
      ...buildSchedulingContext(task), deadline: snapshot.goal.deadline,
      steps: projected.steps.map(step => ({ stepId: step.id, durationMinutes: step.taskDurationMinutes })),
    }, workloadScope)(assignments);
    return { outcome, reasons, searchNodes, verified: { ...checked, quality } };
  }

  function dispatch(name: string, input: unknown): ResearchToolResult {
    const args = input as { caseId?: string; assignments?: ItemAssignment[] };
    if (args.caseId !== requestCase) return { ok: false, error: { code: 'UNKNOWN_CASE', message: 'Unknown recovery context.' } };
    if (name === 'get_recovery_context') {
      const scheduling = buildSchedulingContext(task);
      return { ok: true, data: {
        asOf, deadline: projected.goal.deadline,
        steps: projected.steps.map(step => ({
          stepId: alias(step.id), schedule: step.schedule, scheduleStatus: step.occurrenceStatus,
          lifecycle: step.lifecycle ?? null, durationMinutes: step.taskDurationMinutes,
        })),
        occurrences: projected.occurrences.map(({ stepId, date, status, evidence }) => ({ stepId: alias(stepId), date, status, evidence })),
        constraints: { dailyWorkloadLimitMinutes: limits.dailyWorkloadLimitMinutes ?? null, ...(availability !== undefined && { availability }), ...(limits.unrestrictedWorkload && { unrestrictedWorkload: true }) },
        required: scheduling.required.map((item, index) => ({
          ...item, stepId: alias(item.stepId),
          eligibleDates: item.eligibleDates?.filter(date => !occupiedByStep.get(eligible[index].stepId)?.has(date)) ?? null,
        })),
        candidateDates: scheduling.candidateDates,
      } };
    }
    if (name === 'generate_rule_recovery_plan') {
      const { checked, ...rule } = runRule();
      return { ok: true, data: { ...rule, verification: checked?.verification ?? null } };
    }
    if (name === 'verify_recovery_plan' && args.assignments) return { ok: true, data: check(args.assignments).verification };
    return { ok: false, error: { code: 'UNKNOWN_TOOL', message: 'Unknown recovery operation.' } };
  }

  const run = createHybridPlanner({ toolDefinitions: [], dispatch, getDirectTask: id => id === requestCase ? task : null });
  return { check, probe, dateShortfalls, generate: (client: LlmClient) => run({
    caseId: requestCase,
    workloadScope,
    client: eligible.length <= 48 ? client : {
      provider: client.provider,
      model: client.model,
      complete: request => client.complete({ ...request, maxOutputTokens: LARGE_RECOVERY_OUTPUT_TOKENS }),
    },
    formatContext: ({ required, candidateDates, steps, deadline, constraints }) => {
      // Items for the same step share availability. Index the mask by candidateDates to
      // bound the prompt even when every item could use most of the planning horizon.
      const byStep = new Map<string | null, string | null>();
      for (const { stepId, eligibleDates } of required) {
        if (byStep.has(stepId)) continue;
        const dates = new Set(eligibleDates);
        byStep.set(stepId, eligibleDates && candidateDates
          ? candidateDates.map(day => dates.has(day.date) ? '1' : '0').join('') : null);
      }
      return JSON.stringify({
        deadline,
        constraints,
        instruction: [
          'Each step has an eligibleDateMask aligned with schedulingContext.candidateDates in order. A 1 allows recovery on that date and a 0 bars it. A null mask means dates are unknown. Use compact JSON.',
          ...(workloadScope === 'recovery_dates'
            ? ['The daily limit applies only to dates receiving recovery assignments. On each assigned date, the total recovery minutes must fit in remainingMinutes after existing workload.']
            : []),
        ].join(' '),
        steps: steps.filter(step => byStep.has(step.stepId)).map(({ stepId, durationMinutes }) =>
          ({ stepId, durationMinutes, eligibleDateMask: byStep.get(stepId) })),
        schedulingContext: {
          required: required.map(({ itemId, stepId, missedDate }) => ({ itemId, stepId, missedDate })),
          candidateDates,
        },
      });
    },
  }) };
}

export function verifyRecoveryMoves(
  context: RecoveryContext, limits: RecoveryLimits, requested: RecoveryContext['eligible'], moves: RecoveryMove[],
  workloadScope: RecoveryWorkloadScope,
) {
  const targets = new Map(moves.map(move => [occurrenceKey(move.stepId, move.missedDate), move.recoveryDate]));
  const subset = requested.filter(item => targets.has(occurrenceKey(item.stepId, item.missedDate)));
  if (!moves.length || targets.size !== moves.length || subset.length !== moves.length) return null;
  return recoveryPlanner(context, limits, subset, workloadScope).check(subset.map((item, index) => ({
    itemId: 'R' + (index + 1), recoveryDate: targets.get(occurrenceKey(item.stepId, item.missedDate))!,
  })));
}
