import type { LlmClient } from '../research/llm/llmClient.js';
import { createHybridPlanner } from '../research/hybridRecovery.js';
import { measureRecoveryCoverage } from '../research/experiment/coverage.js';
import { dateLevelRecord } from '../research/experiment/experimentRunner.js';
import { mapRecoveryItems, type ItemAssignment } from '../research/llm/parseRecoveryPlan.js';
import { buildSchedulingContext } from '../research/llm/schedulingContext.js';
import type { ResearchToolResult } from '../research/mcp/service.js';
import { planRuleRecovery } from '../research/rulePlanner.js';
import { type RecoveryConstraints, type RecoveryPlan, verifyRecoveryPlan } from './verifyRecoveryPlan.js';
import { occurrenceKey, type RecoveryContext, type RecoveryMove } from './recoveryContext.js';

export type RecoveryLimits = Pick<RecoveryConstraints, 'availability' | 'dailyWorkloadLimitMinutes'> & { unrestrictedWorkload?: true };
const requestCase = 'owned-goal';

export function recoveryPlanner(context: RecoveryContext, limits: RecoveryLimits) {
  const { snapshot, eligible } = context;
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
  const occupied = new Set([...snapshot.occurrences, ...snapshot.unscheduledCompletions, ...snapshot.completionsOutsideWindow].map(row => occurrenceKey(row.stepId, row.date)));
  const asOf = snapshot.asOf;
  const commonReservations = [...new Set(snapshot.occurrences.filter(row => row.date >= asOf).map(row => row.date))]
    .filter(date => sourceIds.length && sourceIds.every(id => occupied.has(occurrenceKey(id, date))));
  const availability = limits.availability === null || !commonReservations.length ? limits.availability : {
    unavailableDates: [...new Set([...(limits.availability?.unavailableDates ?? []), ...commonReservations])],
    unavailableWeekdays: limits.availability?.unavailableWeekdays ?? [],
    workload: limits.availability?.workload ?? { status: 'UNSPECIFIED' as const },
  };
  const task = { scenarioId: requestCase, snapshot: projected, requiredRecovery, constraints: { ...limits, availability, requiredRecovery } };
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
      if (seen.has(key) || occupied.has(key)) rejected.add('SAME_STEP_DATE_OCCUPIED');
      if (item.recoveryDate > snapshot.window.horizonEnd) rejected.add('OUTSIDE_PLANNING_HORIZON');
      seen.add(key);
      moves.push({ ...original, recoveryDate: item.recoveryDate });
      plan.activities.push({ activityId: assignments[index].itemId, stepId: item.stepId, date: item.recoveryDate });
    }
    const result = dateLevelRecord(verifyRecoveryPlan(projected, plan, { ...limits, requiredRecovery }));
    // This API accepts independent availability and workload settings. The shared
    // verifier represents unrestricted workload through an availability object.
    // Keep its unknown-availability verdict and use the explicit workload check.
    if (limits.availability === null && limits.unrestrictedWorkload) {
      const workload = verifyRecoveryPlan(projected, plan, {
        requiredRecovery,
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
          eligibleDates: item.eligibleDates?.filter(date => !occupied.has(occurrenceKey(eligible[index].stepId, date))) ?? null,
        })),
        candidateDates: scheduling.candidateDates,
      } };
    }
    if (name === 'generate_rule_recovery_plan') {
      const rule = planRuleRecovery(task);
      const itemIds = new Map(requiredRecovery.map((item, index) => [occurrenceKey(item.stepId, item.missedDate), 'R' + (index + 1)]));
      const assignments = rule.recoveryAssignments?.map(item => ({
        itemId: itemIds.get(occurrenceKey(item.stepId, item.missedDate))!, recoveryDate: item.recoveryDate,
      })) ?? null;
      return { ok: true, data: {
        outcome: rule.outcome, reasons: rule.reasons, searchNodes: rule.searchNodes, searchNodeLimit: rule.searchNodeLimit, assignments,
        candidate: rule.plan?.activities.map(({ stepId, date, durationMinutes }) => ({
          stepId: alias(stepId), date, durationMinutes: durationMinutes ?? null,
        })) ?? null,
        verification: assignments ? check(assignments).verification : null,
      } };
    }
    if (name === 'verify_recovery_plan' && args.assignments) return { ok: true, data: check(args.assignments).verification };
    return { ok: false, error: { code: 'UNKNOWN_TOOL', message: 'Unknown recovery operation.' } };
  }

  const run = createHybridPlanner({ toolDefinitions: [], dispatch, getDirectTask: id => id === requestCase ? task : null });
  return { check, generate: (client: LlmClient) => run({ caseId: requestCase, client }) };
}
