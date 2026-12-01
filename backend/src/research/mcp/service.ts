import { readFileSync } from 'node:fs';
import { z } from 'zod/v4';

import type { ProgressSnapshot, SnapshotSchedule } from '../../goals/progressSnapshot.js';
import { isRealCivilDate } from '../../goals/recurrenceSchedule.js';
import { verifyRecoveryPlan, type RecoveryConstraints, type RecoveryPlan } from '../../goals/verifyRecoveryPlan.js';
import { measureRecoveryCoverage } from '../experiment/coverage.js';
import { dateLevelRecord } from '../experiment/experimentRunner.js';
import type { RequiredRecoveryItem } from '../experiment/requiredRecovery.js';
import { mergeRecoveryAssignments } from '../llm/mergeRecoveryAssignments.js';
import { mapRecoveryItems } from '../llm/parseRecoveryPlan.js';
import { buildSchedulingContext } from '../llm/schedulingContext.js';
import { planRuleRecovery } from '../rulePlanner.js';

type FrozenTask = {
  snapshot: ProgressSnapshot;
  constraints: Pick<RecoveryConstraints, 'availability' | 'dailyWorkloadLimitMinutes'>;
  requiredRecovery: RequiredRecoveryItem[];
};

const taskFiles = ['phase3e/phase3e-scenarios.tasks.json', 'phase3f/phase3f-scenarios.tasks.json'];
const caseInput = z.strictObject({ caseId: z.string().regex(/^C[0-9]{2}$/).describe("Opaque fixture ID from C01 through C42.") });
const verifyInput = caseInput.extend({
  assignments: z.array(z.strictObject({
    itemId: z.string().regex(/^R[1-9][0-9]?$/).describe("Required item ID returned by get_recovery_context."),
    recoveryDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(isRealCivilDate).describe("Civil date in YYYY-MM-DD format."),
  })).max(48),
});

function loadCases() {
  const cases = new Map<string, FrozenTask>();
  for (const file of taskFiles) {
    const { tasks } = JSON.parse(readFileSync(new URL(file, new URL('../../../research-output/', import.meta.url)), 'utf8')) as {
      tasks: FrozenTask[];
    };
    for (const { snapshot, constraints, requiredRecovery } of tasks) {
      const caseId = 'C' + String(cases.size + 1).padStart(2, '0');
      cases.set(caseId, { snapshot, constraints, requiredRecovery });
    }
  }
  return cases;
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

function publicConstraints({ availability, dailyWorkloadLimitMinutes }: FrozenTask['constraints']) {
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

function getRecoveryContext(task: FrozenTask) {
  const { snapshot } = task;
  const alias = stepAliases(snapshot);
  const { required, candidateDates } = buildSchedulingContext(task);
  return {
    asOf: snapshot.asOf,
    deadline: snapshot.goal.deadline,
    steps: snapshot.steps.map(step => ({
      stepId: alias(step.id),
      schedule: publicSchedule(step.schedule),
      scheduleStatus: step.occurrenceStatus,
      lifecycle: step.lifecycle ?? null,
      durationMinutes: step.taskDurationMinutes,
    })),
    occurrences: snapshot.occurrences.map(({ stepId, date, status, evidence }) => ({ stepId: alias(stepId), date, status, evidence })),
    constraints: publicConstraints(task.constraints),
    required: required.map(({ itemId, stepId, missedDate, eligibleDates }) => ({ itemId, stepId: alias(stepId), missedDate, eligibleDates })),
    candidateDates: candidateDates?.map(({ date, remainingMinutes }) => ({ date, remainingMinutes })) ?? null,
  };
}

function checkRecovery(task: FrozenTask, plan: RecoveryPlan) {
  const { snapshot, constraints, requiredRecovery } = task;
  const { verdict, violationCodes, notEvaluated } = dateLevelRecord(
    verifyRecoveryPlan(snapshot, plan, { ...constraints, requiredRecovery })
  );
  const coverage = measureRecoveryCoverage({ asOf: snapshot.asOf, plan, requiredRecovery });
  return {
    dateVerdict: verdict,
    violationCodes,
    notEvaluated,
    rawCoverage: { covered: coverage.covered.length, required: requiredRecovery.length },
    verifiedCoverage: { covered: verdict === 'PASS' ? coverage.covered.length : 0, required: requiredRecovery.length },
  };
}

function generateRulePlan(task: FrozenTask) {
  const { outcome, reasons, searchNodes, searchNodeLimit, plan, recoveryAssignments } = planRuleRecovery(task);
  const alias = stepAliases(task.snapshot);
  return {
    outcome, reasons, searchNodes, searchNodeLimit,
    assignments: recoveryAssignments?.map(({ stepId, missedDate, recoveryDate }) => {
      const index = task.requiredRecovery.findIndex(item => item.stepId === stepId && item.missedDate === missedDate);
      if (index === -1) throw new Error('Unmapped rule placement.');
      return { itemId: 'R' + String(index + 1), recoveryDate };
    }) ?? null,
    candidate: plan?.activities.map(({ stepId, date, durationMinutes }) => ({
      stepId: alias(stepId), date, durationMinutes: durationMinutes ?? null,
    })) ?? null,
    verification: plan ? checkRecovery(task, plan) : null,
  };
}

const tools = {
  get_recovery_context: { schema: caseInput, description: 'Read date-level progress and recovery constraints for an allowed research case.' },
  generate_rule_recovery_plan: { schema: caseInput, description: 'Generate and verify a rule-based recovery candidate for a research case.' },
  verify_recovery_plan: { schema: verifyInput, description: 'Check proposed recovery item assignments against a research case.' },
};

const errors = {
  UNKNOWN_TOOL: 'Unknown research tool.',
  INVALID_INPUT: 'Invalid tool arguments.',
  UNKNOWN_CASE: 'Unknown research case.',
  INVALID_ASSIGNMENTS: 'Recovery item IDs must be unique and belong to this case.',
  INTERNAL_ERROR: 'Research tool failed.',
};

function error(code: keyof typeof errors) {
  return { ok: false as const, error: { code, message: errors[code] } };
}

export function createResearchService() {
  const cases = loadCases();
  const toolDefinitions = Object.entries(tools).map(([name, { schema, description }]) => ({
    name, description, inputSchema: { ...z.toJSONSchema(schema), type: 'object' as const }, annotations: { readOnlyHint: true },
  }));

  function dispatch(name: string, input: unknown) {
    if (!Object.hasOwn(tools, name)) return error('UNKNOWN_TOOL');
    const tool = name as keyof typeof tools;
    const verification = tool === 'verify_recovery_plan' ? verifyInput.safeParse(input) : undefined;
    const parsed = verification ?? caseInput.safeParse(input);
    if (!parsed.success) return error('INVALID_INPUT');
    const task = cases.get(parsed.data.caseId);
    if (!task) return error('UNKNOWN_CASE');
    try {
      if (tool === 'get_recovery_context') return { ok: true as const, data: getRecoveryContext(task) };
      if (tool === 'generate_rule_recovery_plan') return { ok: true as const, data: generateRulePlan(task) };
      if (!verification?.success) return error('INVALID_INPUT');
      const assignments = verification.data.assignments;
      if (new Set(assignments.map(item => item.itemId)).size !== assignments.length) return error('INVALID_ASSIGNMENTS');
      const mapped = mapRecoveryItems(task.requiredRecovery, assignments);
      if (!mapped.ok) return error('INVALID_ASSIGNMENTS');
      const merged = mergeRecoveryAssignments({ ...task, goalId: task.snapshot.goal.id, assignments: mapped.assignments });
      if (!merged.ok) return error('INVALID_ASSIGNMENTS');
      return { ok: true as const, data: checkRecovery(task, merged.plan) };
    } catch {
      return error('INTERNAL_ERROR');
    }
  }

  // Internal host access for the existing Direct LLM runner. No MCP tool exposes this view.
  function getDirectTask(caseId: string) {
    const task = cases.get(caseId);
    if (!task) return null;
    return structuredClone({
      ...task, scenarioId: caseId,
      constraints: { ...task.constraints, requiredRecovery: task.requiredRecovery },
    });
  }

  return { toolDefinitions, dispatch, getDirectTask };
}

export type ResearchToolResult = ReturnType<ReturnType<typeof createResearchService>['dispatch']>;
