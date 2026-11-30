/**
 * Phase 3E planner inputs. The 12 Phase 3D scenarios are copied, then 18 cases
 * add availability, workload, mixed durations, backtracking, infeasibility, and
 * missing information. Expected feasibility is written on each scenario. This
 * module does not call a planner or the verifier.
 *
 * asOf is 2026-11-21. Weekday 0 is Sunday. An omitted or null availability is
 * listed in unverified and is not treated as unrestricted.
 */

import { buildProgressSnapshot, type ProgressSnapshot, type ProgressSnapshotStep } from '../../goals/progressSnapshot.js';
import type { RecoveryConstraints } from '../../goals/verifyRecoveryPlan.js';
import type { UserAvailability } from '../availability.js';
import { phase3dTasks, type Phase3dTask, type WorkloadBound } from './phase3dScenarios.js';

export const PHASE3E_EXPERIMENT_ID = 'phase3e-scenarios';
export const PHASE3E_RECORDED_AT = '2026-11-28T02:40:00.000Z';
export const PHASE3E_AS_OF = '2026-11-21';

type Source = Phase3dTask['source'];

type AddedSpec = {
  id: string;
  assumption: string;
  source: Source;
  constraints: RecoveryConstraints;
  requiredRecovery: Array<{ stepId: string; missedDate: string }>;
  expectedFeasibility: WorkloadBound;
  unverified: string[];
  requiresBacktracking: boolean;
  markers: string[];
};

export type Phase3eTask = {
  scenarioId: string;
  adaptedFrom: string | null;
  assumption: string;
  asOf: string;
  source: Source;
  constraints: RecoveryConstraints;
  requiredRecovery: Array<{ stepId: string; missedDate: string }>;
  expectedFeasibility: WorkloadBound;
  unverified: string[];
  requiresBacktracking: boolean;
  snapshot: ProgressSnapshot;
};

const OPEN: UserAvailability = { unavailableWeekdays: [], unavailableDates: [], workload: { status: 'UNRESTRICTED' } };

function cap(minutes: number): UserAvailability {
  return { unavailableWeekdays: [], unavailableDates: [], workload: { status: 'LIMITED', minutes } };
}

function daily(duration: number | null, deadline: string, extra: ProgressSnapshotStep[] = []): Source {
  return {
    goal: { id: 'daily', title: 'Learn Java Every Day', createdAt: '2026-11-16', deadline },
    steps: [
      { id: 'study', order: 0, text: 'Study Java', description: null, dueAt: null, repeat: 'daily', repeatDay: null, repeatMonth: null, durationMinutes: duration },
      ...extra,
    ],
    completions: ['2026-11-16', '2026-11-17', '2026-11-18'].map(date => ({ stepId: 'study', date })),
    pastHorizonDays: 14,
    futureHorizonDays: 14,
  };
}

const added: AddedSpec[] = [
  {
    id: 'unavailable-saturday',
    assumption: '21 Nov is Saturday and blocked. One 30-minute miss still fits on 22 or 23 Nov under 60.',
    source: daily(30, '2026-11-23'),
    constraints: { dailyWorkloadLimitMinutes: 60, availability: { ...cap(60), unavailableWeekdays: [6] } },
    requiredRecovery: [{ stepId: 'study', missedDate: '2026-11-19' }],
    expectedFeasibility: 'FEASIBLE',
    unverified: [],
    requiresBacktracking: false,
    markers: ['study:2026-11-19:MISSED', 'study:2026-11-21:TODO', 'study:2026-11-23:FUTURE'],
  },
  {
    id: 'unavailable-specific-dates',
    assumption: '21 and 22 Nov are blocked. The only open day is 23 Nov, which holds 30 minutes.',
    source: daily(30, '2026-11-23'),
    constraints: { dailyWorkloadLimitMinutes: 60, availability: { ...cap(60), unavailableDates: ['2026-11-21', '2026-11-22'] } },
    requiredRecovery: [{ stepId: 'study', missedDate: '2026-11-19' }],
    expectedFeasibility: 'FEASIBLE',
    unverified: [],
    requiresBacktracking: false,
    markers: ['study:2026-11-22:FUTURE', 'study:2026-11-23:FUTURE'],
  },
  {
    id: 'unavailable-no-open-day',
    assumption: 'The deadline is 22 Nov and both 21 and 22 Nov are blocked, so no recovery date remains.',
    source: daily(30, '2026-11-22'),
    constraints: { dailyWorkloadLimitMinutes: 60, availability: { ...cap(60), unavailableDates: ['2026-11-21', '2026-11-22'] } },
    requiredRecovery: [{ stepId: 'study', missedDate: '2026-11-19' }],
    expectedFeasibility: 'INFEASIBLE',
    unverified: [],
    requiresBacktracking: false,
    markers: ['study:2026-11-22:FUTURE'],
  },
  {
    id: 'blocked-weekday-and-date',
    assumption: 'Saturday and 22 Nov are blocked. Monday 23 Nov still holds one 30-minute recovery.',
    source: daily(30, '2026-11-23'),
    constraints: { dailyWorkloadLimitMinutes: 60, availability: { ...cap(60), unavailableWeekdays: [6], unavailableDates: ['2026-11-22'] } },
    requiredRecovery: [{ stepId: 'study', missedDate: '2026-11-20' }],
    expectedFeasibility: 'FEASIBLE',
    unverified: [],
    requiresBacktracking: false,
    markers: ['study:2026-11-20:MISSED', 'study:2026-11-23:FUTURE'],
  },
  {
    id: 'limit-30-separate-days',
    assumption: 'Two 30-minute misses fit on different days under a 30-minute cap. They cannot share a day.',
    source: daily(30, '2026-11-28'),
    constraints: { dailyWorkloadLimitMinutes: 30, availability: cap(30) },
    requiredRecovery: [
      { stepId: 'study', missedDate: '2026-11-19' },
      { stepId: 'study', missedDate: '2026-11-20' },
    ],
    expectedFeasibility: 'FEASIBLE',
    unverified: [],
    requiresBacktracking: false,
    markers: ['study:2026-11-19:MISSED', 'study:2026-11-20:MISSED'],
  },
  {
    id: 'limit-50-shared-day',
    assumption: 'A 30-minute study and a 20-minute reading sum to the 50-minute cap, so they can share a day.',
    source: daily(30, '2026-11-22', [
      { id: 'read', order: 1, text: 'Read', description: null, dueAt: null, repeat: 'daily', repeatDay: null, repeatMonth: null, durationMinutes: 20 },
    ]),
    constraints: { dailyWorkloadLimitMinutes: 50, availability: cap(50) },
    requiredRecovery: [
      { stepId: 'study', missedDate: '2026-11-19' },
      { stepId: 'read', missedDate: '2026-11-20' },
    ],
    expectedFeasibility: 'FEASIBLE',
    unverified: [],
    requiresBacktracking: false,
    markers: ['study:2026-11-19:MISSED', 'read:2026-11-20:MISSED'],
  },
  {
    id: 'limit-zero',
    assumption: 'A 30-minute activity cannot fit under an explicit zero-minute cap.',
    source: daily(30, '2026-11-28'),
    constraints: { dailyWorkloadLimitMinutes: 0, availability: cap(0) },
    requiredRecovery: [{ stepId: 'study', missedDate: '2026-11-19' }],
    expectedFeasibility: 'INFEASIBLE',
    unverified: [],
    requiresBacktracking: false,
    markers: ['study:2026-11-19:MISSED'],
  },
  {
    id: 'mixed-existing-room',
    assumption: 'A 30-minute anchor already occupies 22 Nov. The 40-minute miss still fits on another day under 60.',
    source: daily(40, '2026-11-28', [
      { id: 'anchor', order: 1, text: 'Anchor', description: null, dueAt: '2026-11-22', repeat: null, repeatDay: null, repeatMonth: null, durationMinutes: 30 },
    ]),
    constraints: { dailyWorkloadLimitMinutes: 60, availability: cap(60) },
    requiredRecovery: [{ stepId: 'study', missedDate: '2026-11-19' }],
    expectedFeasibility: 'FEASIBLE',
    unverified: [],
    requiresBacktracking: false,
    markers: ['study:2026-11-19:MISSED', 'anchor:2026-11-22:FUTURE'],
  },
  {
    id: 'mixed-durations-two-steps',
    assumption: 'Study is 30 minutes and reading is 45. The 60-minute cap holds either activity, but not both on one day.',
    source: daily(30, '2026-11-28', [
      { id: 'read', order: 1, text: 'Read', description: null, dueAt: null, repeat: 'daily', repeatDay: null, repeatMonth: null, durationMinutes: 45 },
    ]),
    constraints: { dailyWorkloadLimitMinutes: 60, availability: cap(60) },
    requiredRecovery: [
      { stepId: 'study', missedDate: '2026-11-20' },
      { stepId: 'read', missedDate: '2026-11-20' },
    ],
    expectedFeasibility: 'FEASIBLE',
    unverified: [],
    requiresBacktracking: false,
    markers: ['study:2026-11-20:MISSED', 'read:2026-11-20:MISSED'],
  },
  {
    id: 'existing-only-day-exceeds',
    assumption: 'The only open day already has 30 minutes of study and a 40-minute anchor. Together they exceed 60 before any recovery is added.',
    source: daily(30, '2026-11-21', [
      { id: 'anchor', order: 1, text: 'Anchor', description: null, dueAt: '2026-11-21', repeat: null, repeatDay: null, repeatMonth: null, durationMinutes: 40 },
    ]),
    constraints: { dailyWorkloadLimitMinutes: 60, availability: cap(60) },
    requiredRecovery: [{ stepId: 'study', missedDate: '2026-11-19' }],
    expectedFeasibility: 'INFEASIBLE',
    unverified: [],
    requiresBacktracking: false,
    markers: ['study:2026-11-19:MISSED', 'study:2026-11-21:TODO', 'anchor:2026-11-21:TODO'],
  },
  {
    id: 'backtrack-mixed-load',
    assumption: 'Five recoveries are 40, 40, 30, 30, and 20 minutes. A 10-minute anchor is already on 23 Nov. Earliest placement of both 40-minute steps leaves no room for both 30-minute steps, so one 40 must move to 23 Nov.',
    source: {
      goal: { id: 'backtrack', title: 'Backtrack Packing', createdAt: '2026-11-16', deadline: '2026-11-23' },
      steps: [
        { id: 'long-a', order: 0, text: 'Long A', description: null, dueAt: null, repeat: 'daily', repeatDay: null, repeatMonth: null, durationMinutes: 40 },
        { id: 'long-b', order: 1, text: 'Long B', description: null, dueAt: null, repeat: 'daily', repeatDay: null, repeatMonth: null, durationMinutes: 40 },
        { id: 'mid-a', order: 2, text: 'Mid A', description: null, dueAt: null, repeat: 'daily', repeatDay: null, repeatMonth: null, durationMinutes: 30 },
        { id: 'mid-b', order: 3, text: 'Mid B', description: null, dueAt: null, repeat: 'daily', repeatDay: null, repeatMonth: null, durationMinutes: 30 },
        { id: 'short', order: 4, text: 'Short', description: null, dueAt: null, repeat: 'daily', repeatDay: null, repeatMonth: null, durationMinutes: 20 },
        { id: 'anchor', order: 5, text: 'Anchor', description: null, dueAt: '2026-11-23', repeat: null, repeatDay: null, repeatMonth: null, durationMinutes: 10 },
      ],
      completions: [{ stepId: 'anchor', date: '2026-11-23' }],
      pastHorizonDays: 14,
      futureHorizonDays: 14,
    },
    constraints: { dailyWorkloadLimitMinutes: 60, availability: cap(60) },
    requiredRecovery: ['long-a', 'long-b', 'mid-a', 'mid-b', 'short'].map(stepId => ({ stepId, missedDate: '2026-11-20' })),
    expectedFeasibility: 'FEASIBLE',
    unverified: [],
    requiresBacktracking: true,
    markers: ['long-a:2026-11-20:MISSED', 'short:2026-11-20:MISSED', 'anchor:2026-11-23:DONE'],
  },
  {
    id: 'duration-exceeds-limit',
    assumption: 'A 50-minute step cannot fit under a 40-minute cap on any day.',
    source: daily(50, '2026-11-28'),
    constraints: { dailyWorkloadLimitMinutes: 40, availability: cap(40) },
    requiredRecovery: [{ stepId: 'study', missedDate: '2026-11-19' }],
    expectedFeasibility: 'INFEASIBLE',
    unverified: [],
    requiresBacktracking: false,
    markers: ['study:2026-11-19:MISSED'],
  },
  {
    id: 'deadline-already-past',
    assumption: 'The deadline is 20 Nov, before asOf, so no recovery date is both today-or-later and on time.',
    source: daily(30, '2026-11-20'),
    constraints: { dailyWorkloadLimitMinutes: 60, availability: cap(60) },
    requiredRecovery: [{ stepId: 'study', missedDate: '2026-11-19' }],
    expectedFeasibility: 'INFEASIBLE',
    unverified: [],
    requiresBacktracking: false,
    markers: ['study:2026-11-19:MISSED', 'study:2026-11-20:MISSED'],
  },
  {
    id: 'one-day-two-recoveries',
    assumption: 'Two misses of the same step and only 21 Nov remain. One step cannot occupy that day twice.',
    source: daily(30, '2026-11-21'),
    constraints: { dailyWorkloadLimitMinutes: 60, availability: cap(60) },
    requiredRecovery: [
      { stepId: 'study', missedDate: '2026-11-19' },
      { stepId: 'study', missedDate: '2026-11-20' },
    ],
    expectedFeasibility: 'INFEASIBLE',
    unverified: [],
    requiresBacktracking: false,
    markers: ['study:2026-11-19:MISSED', 'study:2026-11-20:MISSED', 'study:2026-11-21:TODO'],
  },
  {
    id: 'missing-workload-limit',
    assumption: 'Duration and schedule are known, but neither daily cap is set. The gap stays unverified.',
    source: daily(30, '2026-11-28'),
    constraints: { dailyWorkloadLimitMinutes: null, availability: { ...OPEN, workload: { status: 'UNSPECIFIED' } } },
    requiredRecovery: [{ stepId: 'study', missedDate: '2026-11-19' }],
    expectedFeasibility: 'NOT_EVALUABLE',
    unverified: ['dailyWorkloadLimitMinutes', 'workload'],
    requiresBacktracking: false,
    markers: ['study:2026-11-19:MISSED'],
  },
  {
    id: 'unspecified-availability',
    assumption: 'The workload cap is 60, but availability is null. Null is not an explicit empty block list.',
    source: daily(30, '2026-11-28'),
    constraints: { dailyWorkloadLimitMinutes: 60, availability: null },
    requiredRecovery: [{ stepId: 'study', missedDate: '2026-11-19' }],
    expectedFeasibility: 'NOT_EVALUABLE',
    unverified: ['availability'],
    requiresBacktracking: false,
    markers: ['study:2026-11-19:MISSED'],
  },
  {
    id: 'partial-step-duration',
    assumption: 'Practice is 30 minutes and the studio step has no duration, so workload cannot be verified.',
    source: daily(30, '2026-11-28', [
      { id: 'studio', order: 1, text: 'Studio', description: null, dueAt: null, repeat: 'custom', repeatDay: null, repeatMonth: null, customDates: ['2026-11-20', '2026-11-24'], durationMinutes: null },
    ]),
    constraints: { dailyWorkloadLimitMinutes: 60, availability: cap(60) },
    requiredRecovery: [
      { stepId: 'study', missedDate: '2026-11-19' },
      { stepId: 'studio', missedDate: '2026-11-20' },
    ],
    expectedFeasibility: 'NOT_EVALUABLE',
    unverified: ['taskDurationMinutes'],
    requiresBacktracking: false,
    markers: ['study:2026-11-19:MISSED', 'studio:2026-11-20:MISSED'],
  },
  {
    id: 'ambiguous-explicit-empty',
    assumption: 'A weekly step with no weekday has no occurrences. Required recovery is an explicit empty list, and the schedule stays unverified.',
    source: {
      goal: { id: 'ambiguous', title: 'Loose Notes', createdAt: '2026-11-16', deadline: '2026-11-28' },
      steps: [{ id: 'loose', order: 0, text: 'Notes', description: null, dueAt: null, repeat: 'weekly', repeatDay: null, repeatMonth: null, durationMinutes: null }],
      completions: [],
      pastHorizonDays: 14,
      futureHorizonDays: 14,
    },
    constraints: { dailyWorkloadLimitMinutes: 60, availability: OPEN },
    requiredRecovery: [],
    expectedFeasibility: 'NOT_EVALUABLE',
    unverified: ['schedule', 'taskDurationMinutes'],
    requiresBacktracking: false,
    markers: [],
  },
];

export function buildPhase3eSnapshot(source: Source): ProgressSnapshot {
  return buildProgressSnapshot({
    goal: { ...source.goal, completed: false, failedAt: null },
    steps: source.steps,
    completions: source.completions,
    asOf: PHASE3E_AS_OF,
    pastHorizonDays: source.pastHorizonDays,
    futureHorizonDays: source.futureHorizonDays,
  });
}

function reusedTasks(): Phase3eTask[] {
  return phase3dTasks().map(task => ({
    scenarioId: task.scenarioId,
    adaptedFrom: task.adaptedFrom,
    assumption: task.assumption,
    asOf: task.asOf,
    source: task.source,
    constraints: { ...task.constraints },
    requiredRecovery: task.requiredRecovery.map(item => ({ ...item })),
    expectedFeasibility: task.workloadBound,
    unverified: ['availability'],
    requiresBacktracking: false,
    snapshot: task.snapshot,
  }));
}

export function validatePhase3eDataset(): string[] {
  const errors: string[] = [];
  const tasks = [...reusedTasks(), ...added.map(toAddedTask)];
  if (tasks.length !== 30) errors.push(`count ${tasks.length}`);
  const ids = new Set<string>();
  const phase3dIds = new Set(phase3dTasks().map(task => task.scenarioId));
  for (const task of tasks) {
    if (ids.has(task.scenarioId)) errors.push(`${task.scenarioId}: duplicate`);
    ids.add(task.scenarioId);
    if (!Array.isArray(task.requiredRecovery)) errors.push(`${task.scenarioId}: requiredRecovery missing`);
    const snapshot = buildPhase3eSnapshot(task.source);
    if (JSON.stringify(snapshot) !== JSON.stringify(task.snapshot)) errors.push(`${task.scenarioId}: snapshot drift`);
    const rows = new Set(snapshot.occurrences.map(row => `${row.stepId}:${row.date}:${row.status}`));
    const spec = added.find(item => item.id === task.scenarioId);
    for (const marker of spec?.markers ?? []) {
      if (!rows.has(marker)) errors.push(`${task.scenarioId}: missing ${marker}`);
    }
    for (const item of task.requiredRecovery) {
      const status = snapshot.occurrences.find(row => row.stepId === item.stepId && row.date === item.missedDate)?.status;
      if (status !== 'MISSED') errors.push(`${task.scenarioId}: ${item.stepId} ${item.missedDate} is ${status ?? 'absent'}`);
    }
    if (task.expectedFeasibility === 'NOT_EVALUABLE' && task.unverified.length === 0) errors.push(`${task.scenarioId}: not evaluable without a gap`);
    if (task.expectedFeasibility !== 'NOT_EVALUABLE' && !phase3dIds.has(task.scenarioId) && task.unverified.length > 0) {
      errors.push(`${task.scenarioId}: verified case lists a gap`);
    }
    if (phase3dIds.has(task.scenarioId) && task.unverified.join() !== 'availability') errors.push(`${task.scenarioId}: reused availability gap`);
    if ((task.constraints.availability === undefined || task.constraints.availability === null) && !task.unverified.includes('availability')) {
      errors.push(`${task.scenarioId}: null availability treated as verified`);
    }
    if (snapshot.ambiguousSteps.length > 0 && task.requiredRecovery.length > 0) errors.push(`${task.scenarioId}: ambiguous step has required recovery`);
    if (!snapshot.limitations.includes('no_workload_limit_in_source_data') || !snapshot.limitations.includes('no_user_preferences_in_source_data')) {
      errors.push(`${task.scenarioId}: workload or preferences limitation absent`);
    }
  }
  if (added.filter(item => item.requiresBacktracking).length !== 1) errors.push('backtracking case count');
  return errors;
}

function toAddedTask(spec: AddedSpec): Phase3eTask {
  return {
    scenarioId: spec.id,
    adaptedFrom: null,
    assumption: spec.assumption,
    asOf: PHASE3E_AS_OF,
    source: spec.source,
    constraints: spec.constraints,
    requiredRecovery: spec.requiredRecovery.map(item => ({ ...item })),
    expectedFeasibility: spec.expectedFeasibility,
    unverified: [...spec.unverified],
    requiresBacktracking: spec.requiresBacktracking,
    snapshot: buildPhase3eSnapshot(spec.source),
  };
}

export function phase3eTasks(): Phase3eTask[] {
  const errors = validatePhase3eDataset();
  if (errors.length > 0) throw new Error(errors.join('\n'));
  return [...reusedTasks(), ...added.map(toAddedTask)];
}

export function phase3eDocument() {
  const tasks = phase3eTasks();
  return {
    experimentId: PHASE3E_EXPERIMENT_ID,
    recordedAt: PHASE3E_RECORDED_AT,
    asOf: PHASE3E_AS_OF,
    scenarioCount: tasks.length,
    preservedResults: ['research-output/phase3a', 'research-output/phase3b', 'research-output/phase3c', 'research-output/phase3d'],
    plannerInputs: 'snapshot, constraints, and requiredRecovery are identical for both planners. unverified lists gaps that must not be treated as checked.',
    tasks,
  };
}
