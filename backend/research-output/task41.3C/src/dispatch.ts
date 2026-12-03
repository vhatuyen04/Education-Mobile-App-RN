/**
 * Research-only adapter around the frozen hybrid.
 * The planner, verifier, prompt, and consolidation instruction are the frozen ones.
 * This file supplies Phase 3G tasks to that hybrid. It does not reimplement the search.
 */
import type { ProgressSnapshot, SnapshotSchedule } from '../../../src/goals/progressSnapshot.js';
import { verifyRecoveryPlan, type RecoveryConstraints, type RecoveryPlan } from '../../../src/goals/verifyRecoveryPlan.js';
import { measureRecoveryCoverage } from '../../../src/research/experiment/coverage.js';
import { dateLevelRecord } from '../../../src/research/experiment/experimentRunner.js';
import type { RequiredRecoveryItem } from '../../../src/research/experiment/requiredRecovery.js';
import { createHybridPlanner } from '../../../src/research/hybridRecovery.js';
import type { LlmClient } from '../../../src/research/llm/llmClient.js';
import { mergeRecoveryAssignments } from '../../../src/research/llm/mergeRecoveryAssignments.js';
import { mapRecoveryItems, type ItemAssignment } from '../../../src/research/llm/parseRecoveryPlan.js';
import { buildSchedulingContext } from '../../../src/research/llm/schedulingContext.js';
import type { ResearchToolResult } from '../../../src/research/mcp/service.js';
import { planRuleRecovery } from '../../../src/research/rulePlanner.js';

export type Phase3gTask = {
  snapshot: ProgressSnapshot;
  constraints: Pick<RecoveryConstraints, 'availability' | 'dailyWorkloadLimitMinutes' | 'workloadScope'>;
  requiredRecovery: RequiredRecoveryItem[];
};

type PlannerFile = {
  scenarioId: string;
  snapshot: ProgressSnapshot;
  trackF: { constraints: Phase3gTask['constraints']; requiredRecovery: RequiredRecoveryItem[] };
};

export function taskFromPlanner(planner: PlannerFile): Phase3gTask {
  return {
    snapshot: planner.snapshot,
    constraints: { ...planner.trackF.constraints, workloadScope: 'all_dates' },
    requiredRecovery: planner.trackF.requiredRecovery.map(item => ({ stepId: item.stepId, missedDate: item.missedDate })),
  };
}

function publicSchedule(schedule: SnapshotSchedule) {
  if (schedule.type === 'once') return { type: schedule.type, due: schedule.due };
  if (schedule.type === 'custom') return { type: schedule.type, dates: [...schedule.dates] };
  if (schedule.type === 'none') return { type: schedule.type };
  const { type, repeat } = schedule;
  switch (repeat) {
    case 'daily': return { type, repeat };
    case 'yearly': return { type, repeat, repeatDay: schedule.repeatDay, repeatMonth: schedule.repeatMonth };
    default: return { type, repeat, repeatDay: schedule.repeatDay, ...(schedule.repeatDays && { repeatDays: [...schedule.repeatDays] }) };
  }
}

function publicConstraints({ availability, dailyWorkloadLimitMinutes }: Phase3gTask['constraints']) {
  const publicAvailability = availability == null ? availability : {
    unavailableWeekdays: [...availability.unavailableWeekdays],
    unavailableDates: [...availability.unavailableDates],
    workload: availability.workload.status === 'LIMITED'
      ? { status: availability.workload.status, minutes: availability.workload.minutes }
      : { status: availability.workload.status },
  };
  return {
    dailyWorkloadLimitMinutes: dailyWorkloadLimitMinutes ?? null,
    ...(publicAvailability !== undefined && { availability: publicAvailability }),
  };
}

function stepAliases(snapshot: ProgressSnapshot) {
  const aliases = new Map(snapshot.steps.map((step, index) => [step.id, 'S' + String(index + 1)]));
  return (stepId: string) => aliases.get(stepId) ?? null;
}

export function recoveryContext(task: Phase3gTask) {
  const alias = stepAliases(task.snapshot);
  const { required, candidateDates } = buildSchedulingContext(task);
  return {
    asOf: task.snapshot.asOf,
    deadline: task.snapshot.goal.deadline,
    steps: task.snapshot.steps.map(step => ({
      stepId: alias(step.id),
      schedule: publicSchedule(step.schedule),
      scheduleStatus: step.occurrenceStatus,
      lifecycle: step.lifecycle ?? null,
      durationMinutes: step.taskDurationMinutes,
    })),
    occurrences: task.snapshot.occurrences.map(({ stepId, date, status, evidence }) => ({ stepId: alias(stepId), date, status, evidence })),
    constraints: publicConstraints(task.constraints),
    required: required.map(({ itemId, stepId, missedDate, eligibleDates }) => ({ itemId, stepId: alias(stepId), missedDate, eligibleDates })),
    candidateDates: candidateDates?.map(({ date, remainingMinutes }) => ({ date, remainingMinutes })) ?? null,
  };
}

export function checkRecovery(task: Phase3gTask, plan: RecoveryPlan) {
  const dated = dateLevelRecord(verifyRecoveryPlan(task.snapshot, plan, { ...task.constraints, requiredRecovery: task.requiredRecovery }));
  const coverage = measureRecoveryCoverage({ asOf: task.snapshot.asOf, plan, requiredRecovery: task.requiredRecovery });
  return {
    dateVerdict: dated.verdict,
    violationCodes: dated.violationCodes,
    notEvaluated: dated.notEvaluated,
    rawCoverage: { covered: coverage.covered.length, required: task.requiredRecovery.length },
    verifiedCoverage: { covered: dated.verdict === 'PASS' ? coverage.covered.length : 0, required: task.requiredRecovery.length },
  };
}

export function generateRulePlan(task: Phase3gTask) {
  const rule = planRuleRecovery(task);
  const alias = stepAliases(task.snapshot);
  return {
    outcome: rule.outcome,
    reasons: rule.reasons,
    searchNodes: rule.searchNodes,
    searchNodeLimit: rule.searchNodeLimit,
    assignments: rule.recoveryAssignments?.map(({ stepId, missedDate, recoveryDate }) => {
      const index = task.requiredRecovery.findIndex(item => item.stepId === stepId && item.missedDate === missedDate);
      if (index === -1) throw new Error('Unmapped rule placement.');
      return { itemId: 'R' + String(index + 1), recoveryDate };
    }) ?? null,
    candidate: rule.plan?.activities.map(({ stepId, date, durationMinutes }) => ({
      stepId: alias(stepId), date, durationMinutes: durationMinutes ?? null,
    })) ?? null,
    verification: rule.plan ? checkRecovery(task, rule.plan) : null,
    plan: rule.plan,
  };
}

const errors = {
  UNKNOWN_TOOL: 'Unknown research tool.',
  INVALID_INPUT: 'Invalid tool arguments.',
  UNKNOWN_CASE: 'Unknown research case.',
  INVALID_ASSIGNMENTS: 'Recovery item IDs must be unique and belong to this case.',
  INTERNAL_ERROR: 'Research tool failed.',
};

function failure(code: keyof typeof errors) {
  return { ok: false as const, error: { code, message: errors[code] } };
}

export function createPhase3gService(tasks: Map<string, Phase3gTask>) {
  function dispatch(name: string, input: unknown): ResearchToolResult {
    const args = input as { caseId?: string; assignments?: ItemAssignment[] };
    if (name !== 'get_recovery_context' && name !== 'generate_rule_recovery_plan' && name !== 'verify_recovery_plan') return failure('UNKNOWN_TOOL');
    if (!args || typeof args.caseId !== 'string') return failure('INVALID_INPUT');
    const task = tasks.get(args.caseId);
    if (!task) return failure('UNKNOWN_CASE');
    try {
      if (name === 'get_recovery_context') return { ok: true, data: recoveryContext(task) };
      if (name === 'generate_rule_recovery_plan') {
        const { plan: _plan, ...data } = generateRulePlan(task);
        return { ok: true, data };
      }
      if (!Array.isArray(args.assignments)) return failure('INVALID_INPUT');
      if (new Set(args.assignments.map(item => item.itemId)).size !== args.assignments.length) return failure('INVALID_ASSIGNMENTS');
      const mapped = mapRecoveryItems(task.requiredRecovery, args.assignments);
      if (!mapped.ok) return failure('INVALID_ASSIGNMENTS');
      const merged = mergeRecoveryAssignments({ ...task, goalId: task.snapshot.goal.id, assignments: mapped.assignments });
      if (!merged.ok) return failure('INVALID_ASSIGNMENTS');
      return { ok: true, data: checkRecovery(task, merged.plan) };
    } catch {
      return failure('INTERNAL_ERROR');
    }
  }

  function getDirectTask(caseId: string) {
    const task = tasks.get(caseId);
    if (!task) return null;
    return structuredClone({
      ...task,
      scenarioId: caseId,
      constraints: { ...task.constraints, requiredRecovery: task.requiredRecovery },
    });
  }

  const toolDefinitions: ReturnType<typeof import('../../../src/research/mcp/service.js').createResearchService>['toolDefinitions'] = [];
  return { toolDefinitions, dispatch, getDirectTask };
}

export function runFrozenHybrid(tasks: Map<string, Phase3gTask>, caseId: string, client: LlmClient) {
  const service = createPhase3gService(tasks);
  const run = createHybridPlanner(service);
  return run({ caseId, client, workloadScope: 'all_dates' });
}
