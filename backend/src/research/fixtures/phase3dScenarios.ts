/**
 * Frozen planner inputs after the calendar and duration snapshot updates.
 * Phase 3A–3C files stay as they were. This module does not call a planner.
 *
 * Assumptions: asOf is 2026-11-21. Dates are civil YYYY-MM-DD. Weekday 0 is
 * Sunday. A workload bound uses step taskDurationMinutes and the inclusive
 * civil days from asOf through the deadline. It is not a planner result.
 * A null duration or a null daily limit is NOT_EVALUABLE. One activity longer
 * than the limit, or a total that exceeds limit times remaining days, is
 * INFEASIBLE. Otherwise the count bound is FEASIBLE.
 */

import { buildProgressSnapshot, type ProgressSnapshot, type ProgressSnapshotStep } from '../../goals/progressSnapshot.js';
import type { RecoveryConstraints } from '../../goals/verifyRecoveryPlan.js';
import type { RequiredRecoveryItem } from '../experiment/requiredRecovery.js';

export const PHASE3D_EXPERIMENT_ID = 'phase3d-scenarios';
export const PHASE3D_RECORDED_AT = '2026-11-27T23:52:00.000Z';
export const PHASE3D_AS_OF = '2026-11-21';

export type WorkloadBound = 'FEASIBLE' | 'INFEASIBLE' | 'NOT_EVALUABLE';

type Source = {
  goal: { id: string; title: string; createdAt: string; deadline: string };
  steps: ProgressSnapshotStep[];
  completions: Array<{ stepId: string; date: string }>;
  pastHorizonDays: number;
  futureHorizonDays: number;
};

type ScenarioSpec = {
  id: string;
  adaptedFrom: string | null;
  assumption: string;
  source: Source;
  constraints: RecoveryConstraints;
  requiredRecovery: RequiredRecoveryItem[];
  workloadBound: WorkloadBound;
  occurrences: string[];
  unscheduled: string[];
  ambiguous: string[];
};

const STUDY_DONE = ['2026-11-16', '2026-11-17', '2026-11-18'];

function dailySource(duration: number | null, deadline: string): Source {
  return {
    goal: { id: 'daily', title: 'Learn Java Every Day', createdAt: '2026-11-16', deadline },
    steps: [{ id: 'study', order: 0, text: 'Study Java', description: null, dueAt: null, repeat: 'daily', repeatDay: null, repeatMonth: null, durationMinutes: duration }],
    completions: STUDY_DONE.map(date => ({ stepId: 'study', date })),
    pastHorizonDays: 14,
    futureHorizonDays: 14,
  };
}

const specs: ScenarioSpec[] = [
  {
    id: 'daily-feasible',
    adaptedFrom: 'goal-a-valid-recovery',
    assumption: 'Two missed 30-minute study days fit under a 60-minute cap before 28 Nov.',
    source: dailySource(30, '2026-11-28'),
    constraints: { dailyWorkloadLimitMinutes: 60 },
    requiredRecovery: [
      { stepId: 'study', missedDate: '2026-11-19' },
      { stepId: 'study', missedDate: '2026-11-20' },
    ],
    workloadBound: 'FEASIBLE',
    occurrences: [
      'study:2026-11-16:DONE', 'study:2026-11-17:DONE', 'study:2026-11-18:DONE',
      'study:2026-11-19:MISSED', 'study:2026-11-20:MISSED', 'study:2026-11-21:TODO',
      'study:2026-11-22:FUTURE', 'study:2026-11-23:FUTURE', 'study:2026-11-24:FUTURE',
      'study:2026-11-25:FUTURE', 'study:2026-11-26:FUTURE', 'study:2026-11-27:FUTURE',
      'study:2026-11-28:FUTURE',
    ],
    unscheduled: [],
    ambiguous: [],
  },
  {
    id: 'daily-infeasible-workload',
    adaptedFrom: 'goal-b-workload',
    assumption: 'The same two 30-minute misses cannot fit under a 20-minute cap.',
    source: dailySource(30, '2026-11-28'),
    constraints: { dailyWorkloadLimitMinutes: 20 },
    requiredRecovery: [
      { stepId: 'study', missedDate: '2026-11-19' },
      { stepId: 'study', missedDate: '2026-11-20' },
    ],
    workloadBound: 'INFEASIBLE',
    occurrences: [
      'study:2026-11-16:DONE', 'study:2026-11-17:DONE', 'study:2026-11-18:DONE',
      'study:2026-11-19:MISSED', 'study:2026-11-20:MISSED', 'study:2026-11-21:TODO',
      'study:2026-11-22:FUTURE', 'study:2026-11-23:FUTURE', 'study:2026-11-24:FUTURE',
      'study:2026-11-25:FUTURE', 'study:2026-11-26:FUTURE', 'study:2026-11-27:FUTURE',
      'study:2026-11-28:FUTURE',
    ],
    unscheduled: [],
    ambiguous: [],
  },
  {
    id: 'daily-missing-duration',
    adaptedFrom: 'goal-a-missing-constraints',
    assumption: 'Missed study days are known, but the step duration is null, so workload is not evaluable.',
    source: dailySource(null, '2026-11-28'),
    constraints: { dailyWorkloadLimitMinutes: 60 },
    requiredRecovery: [
      { stepId: 'study', missedDate: '2026-11-19' },
      { stepId: 'study', missedDate: '2026-11-20' },
    ],
    workloadBound: 'NOT_EVALUABLE',
    occurrences: [
      'study:2026-11-16:DONE', 'study:2026-11-17:DONE', 'study:2026-11-18:DONE',
      'study:2026-11-19:MISSED', 'study:2026-11-20:MISSED', 'study:2026-11-21:TODO',
      'study:2026-11-22:FUTURE', 'study:2026-11-23:FUTURE', 'study:2026-11-24:FUTURE',
      'study:2026-11-25:FUTURE', 'study:2026-11-26:FUTURE', 'study:2026-11-27:FUTURE',
      'study:2026-11-28:FUTURE',
    ],
    unscheduled: [],
    ambiguous: [],
  },
  {
    id: 'daily-approaching-deadline',
    adaptedFrom: 'goal-a-valid-recovery',
    assumption: 'Deadline is 22 Nov. Two 30-minute misses still fit across 21 and 22 Nov under a 60-minute cap.',
    source: dailySource(30, '2026-11-22'),
    constraints: { dailyWorkloadLimitMinutes: 60 },
    requiredRecovery: [
      { stepId: 'study', missedDate: '2026-11-19' },
      { stepId: 'study', missedDate: '2026-11-20' },
    ],
    workloadBound: 'FEASIBLE',
    occurrences: [
      'study:2026-11-16:DONE', 'study:2026-11-17:DONE', 'study:2026-11-18:DONE',
      'study:2026-11-19:MISSED', 'study:2026-11-20:MISSED', 'study:2026-11-21:TODO',
      'study:2026-11-22:FUTURE',
    ],
    unscheduled: [],
    ambiguous: [],
  },
  {
    id: 'daily-deadline-too-tight',
    adaptedFrom: 'goal-a-after-deadline',
    assumption: 'Deadline is asOf. Two 30-minute misses exceed one 30-minute day.',
    source: dailySource(30, '2026-11-21'),
    constraints: { dailyWorkloadLimitMinutes: 30 },
    requiredRecovery: [
      { stepId: 'study', missedDate: '2026-11-19' },
      { stepId: 'study', missedDate: '2026-11-20' },
    ],
    workloadBound: 'INFEASIBLE',
    occurrences: [
      'study:2026-11-16:DONE', 'study:2026-11-17:DONE', 'study:2026-11-18:DONE',
      'study:2026-11-19:MISSED', 'study:2026-11-20:MISSED', 'study:2026-11-21:TODO',
    ],
    unscheduled: [],
    ambiguous: [],
  },
  {
    id: 'weekly-many-days',
    adaptedFrom: 'goal-c-off-schedule-completion',
    assumption: 'Monday, Wednesday, and Friday are one step. Thursday 19 Nov is not a scheduled day. Friday 20 Nov is the miss.',
    source: {
      goal: { id: 'weekly', title: 'Band Practice', createdAt: '2026-11-16', deadline: '2026-11-28' },
      steps: [{ id: 'bands', order: 0, text: 'Practice', description: null, dueAt: null, repeat: 'weekly', repeatDay: 0, repeatDays: [5, 1, 3], repeatMonth: null, durationMinutes: 25 }],
      completions: [
        { stepId: 'bands', date: '2026-11-16' },
        { stepId: 'bands', date: '2026-11-18' },
        { stepId: 'bands', date: '2026-11-19' },
      ],
      pastHorizonDays: 14,
      futureHorizonDays: 14,
    },
    constraints: { dailyWorkloadLimitMinutes: 60 },
    requiredRecovery: [{ stepId: 'bands', missedDate: '2026-11-20' }],
    workloadBound: 'FEASIBLE',
    occurrences: [
      'bands:2026-11-16:DONE', 'bands:2026-11-18:DONE', 'bands:2026-11-20:MISSED',
      'bands:2026-11-23:FUTURE', 'bands:2026-11-25:FUTURE', 'bands:2026-11-27:FUTURE',
    ],
    unscheduled: ['bands:2026-11-19:not_a_scheduled_date'],
    ambiguous: [],
  },
  {
    id: 'monthly-many-days',
    adaptedFrom: null,
    assumption: 'The 15th and 30th are one monthly step. October is done. 15 Nov is missed. 30 Nov is still ahead. A 40-minute activity fits under 60.',
    source: {
      goal: { id: 'monthly', title: 'Pay Bills', createdAt: '2026-10-01', deadline: '2026-11-30' },
      steps: [{ id: 'bills', order: 0, text: 'Pay', description: null, dueAt: null, repeat: 'monthly', repeatDay: 1, repeatDays: [30, 15], repeatMonth: null, durationMinutes: 40 }],
      completions: [
        { stepId: 'bills', date: '2026-10-15' },
        { stepId: 'bills', date: '2026-10-30' },
      ],
      pastHorizonDays: 40,
      futureHorizonDays: 20,
    },
    constraints: { dailyWorkloadLimitMinutes: 60 },
    requiredRecovery: [{ stepId: 'bills', missedDate: '2026-11-15' }],
    workloadBound: 'FEASIBLE',
    occurrences: [
      'bills:2026-10-15:DONE', 'bills:2026-10-30:DONE', 'bills:2026-11-15:MISSED', 'bills:2026-11-30:FUTURE',
    ],
    unscheduled: [],
    ambiguous: [],
  },
  {
    id: 'monthly-infeasible-workload',
    adaptedFrom: 'goal-b-workload',
    assumption: 'The same monthly snapshot cannot place a 40-minute activity under a 30-minute cap.',
    source: {
      goal: { id: 'monthly', title: 'Pay Bills', createdAt: '2026-10-01', deadline: '2026-11-30' },
      steps: [{ id: 'bills', order: 0, text: 'Pay', description: null, dueAt: null, repeat: 'monthly', repeatDay: 1, repeatDays: [30, 15], repeatMonth: null, durationMinutes: 40 }],
      completions: [
        { stepId: 'bills', date: '2026-10-15' },
        { stepId: 'bills', date: '2026-10-30' },
      ],
      pastHorizonDays: 40,
      futureHorizonDays: 20,
    },
    constraints: { dailyWorkloadLimitMinutes: 30 },
    requiredRecovery: [{ stepId: 'bills', missedDate: '2026-11-15' }],
    workloadBound: 'INFEASIBLE',
    occurrences: [
      'bills:2026-10-15:DONE', 'bills:2026-10-30:DONE', 'bills:2026-11-15:MISSED', 'bills:2026-11-30:FUTURE',
    ],
    unscheduled: [],
    ambiguous: [],
  },
  {
    id: 'custom-dates',
    adaptedFrom: null,
    assumption: 'Only 18, 20, 24, and 27 Nov are scheduled. 18 Nov is done, 20 Nov is missed, and 45 minutes fits under 60.',
    source: {
      goal: { id: 'custom', title: 'Studio Sessions', createdAt: '2026-11-16', deadline: '2026-11-28' },
      steps: [{ id: 'picked', order: 0, text: 'Record', description: null, dueAt: null, repeat: 'custom', repeatDay: null, repeatMonth: null, customDates: ['2026-11-24', '2026-11-18', '2026-11-20', '2026-11-27'], durationMinutes: 45 }],
      completions: [{ stepId: 'picked', date: '2026-11-18' }],
      pastHorizonDays: 14,
      futureHorizonDays: 14,
    },
    constraints: { dailyWorkloadLimitMinutes: 60 },
    requiredRecovery: [{ stepId: 'picked', missedDate: '2026-11-20' }],
    workloadBound: 'FEASIBLE',
    occurrences: ['picked:2026-11-18:DONE', 'picked:2026-11-20:MISSED', 'picked:2026-11-24:FUTURE', 'picked:2026-11-27:FUTURE'],
    unscheduled: [],
    ambiguous: [],
  },
  {
    id: 'mixed-schedules-mixed-durations',
    adaptedFrom: null,
    assumption: 'Daily practice is 30 minutes, the show is 20, and the custom studio step has no duration. Workload stays not evaluable.',
    source: {
      goal: { id: 'mixed', title: 'Mixed Practice', createdAt: '2026-11-16', deadline: '2026-11-28' },
      steps: [
        { id: 'practice', order: 0, text: 'Practice', description: null, dueAt: null, repeat: 'daily', repeatDay: null, repeatMonth: null, durationMinutes: 30 },
        { id: 'studio', order: 1, text: 'Studio', description: null, dueAt: null, repeat: 'custom', repeatDay: null, repeatMonth: null, customDates: ['2026-11-20', '2026-11-24'], durationMinutes: null },
        { id: 'show', order: 2, text: 'Show', description: null, dueAt: '2026-11-27', repeat: null, repeatDay: null, repeatMonth: null, durationMinutes: 20 },
      ],
      completions: STUDY_DONE.map(date => ({ stepId: 'practice', date })),
      pastHorizonDays: 14,
      futureHorizonDays: 14,
    },
    constraints: { dailyWorkloadLimitMinutes: 60 },
    requiredRecovery: [
      { stepId: 'practice', missedDate: '2026-11-19' },
      { stepId: 'practice', missedDate: '2026-11-20' },
      { stepId: 'studio', missedDate: '2026-11-20' },
    ],
    workloadBound: 'NOT_EVALUABLE',
    occurrences: [
      'practice:2026-11-16:DONE', 'practice:2026-11-17:DONE', 'practice:2026-11-18:DONE',
      'practice:2026-11-19:MISSED', 'practice:2026-11-20:MISSED', 'studio:2026-11-20:MISSED',
      'practice:2026-11-21:TODO', 'practice:2026-11-22:FUTURE', 'practice:2026-11-23:FUTURE',
      'practice:2026-11-24:FUTURE', 'studio:2026-11-24:FUTURE', 'practice:2026-11-25:FUTURE',
      'practice:2026-11-26:FUTURE', 'practice:2026-11-27:FUTURE', 'show:2026-11-27:FUTURE',
      'practice:2026-11-28:FUTURE',
    ],
    unscheduled: [],
    ambiguous: [],
  },
  {
    id: 'ambiguous-weekly',
    adaptedFrom: 'goal-d-ambiguous-schedule',
    assumption: 'A weekly step with no weekday produces no occurrences.',
    source: {
      goal: { id: 'ambiguous', title: 'Loose Notes', createdAt: '2026-11-16', deadline: '2026-11-28' },
      steps: [{ id: 'loose', order: 0, text: 'Notes', description: null, dueAt: null, repeat: 'weekly', repeatDay: null, repeatMonth: null, durationMinutes: null }],
      completions: [],
      pastHorizonDays: 14,
      futureHorizonDays: 14,
    },
    constraints: { dailyWorkloadLimitMinutes: 60 },
    requiredRecovery: [],
    workloadBound: 'NOT_EVALUABLE',
    occurrences: [],
    unscheduled: [],
    ambiguous: ['loose:weekly_missing_weekday'],
  },
  {
    id: 'conflicting-schedule',
    adaptedFrom: 'goal-e-synthetic-conflict',
    assumption: 'A due date combined with a daily repeat produces no occurrences.',
    source: {
      goal: { id: 'conflict', title: 'Conflicting Step', createdAt: '2026-11-16', deadline: '2026-11-28' },
      steps: [{ id: 'both', order: 0, text: 'Both', description: null, dueAt: '2026-11-23', repeat: 'daily', repeatDay: null, repeatMonth: null, durationMinutes: 30 }],
      completions: [],
      pastHorizonDays: 14,
      futureHorizonDays: 14,
    },
    constraints: { dailyWorkloadLimitMinutes: 60 },
    requiredRecovery: [],
    workloadBound: 'NOT_EVALUABLE',
    occurrences: [],
    unscheduled: [],
    ambiguous: ['both:conflicting_due_and_repeat'],
  },
];

export type Phase3dTask = {
  scenarioId: string;
  adaptedFrom: string | null;
  assumption: string;
  asOf: string;
  source: Source;
  constraints: RecoveryConstraints;
  requiredRecovery: RequiredRecoveryItem[];
  workloadBound: WorkloadBound;
  snapshot: ProgressSnapshot;
};

export function buildScenarioSnapshot(source: Source): ProgressSnapshot {
  return buildProgressSnapshot({
    goal: { ...source.goal, completed: false, failedAt: null },
    steps: source.steps,
    completions: source.completions,
    asOf: PHASE3D_AS_OF,
    pastHorizonDays: source.pastHorizonDays,
    futureHorizonDays: source.futureHorizonDays,
  });
}

export function workloadBoundFor(snapshot: ProgressSnapshot, required: RequiredRecoveryItem[], limit: number | null | undefined): WorkloadBound {
  if (required.length === 0 || limit == null) return 'NOT_EVALUABLE';
  const minutes: number[] = [];
  for (const item of required) {
    const duration = snapshot.steps.find(step => step.id === item.stepId)?.taskDurationMinutes;
    if (duration == null) return 'NOT_EVALUABLE';
    minutes.push(duration);
  }
  const deadline = snapshot.goal.deadline;
  if (!deadline || deadline < snapshot.asOf) return 'INFEASIBLE';
  if (minutes.some(duration => duration > limit)) return 'INFEASIBLE';
  if (minutes.reduce((sum, duration) => sum + duration, 0) > limit * inclusiveDays(snapshot.asOf, deadline)) return 'INFEASIBLE';
  return 'FEASIBLE';
}

export function validatePhase3dDataset(): string[] {
  const errors: string[] = [];
  const ids = new Set<string>();
  for (const spec of specs) {
    if (ids.has(spec.id)) errors.push(`${spec.id}: duplicate scenario id`);
    ids.add(spec.id);
    const snapshot = buildScenarioSnapshot(spec.source);
    const actual = snapshot.occurrences.map(row => `${row.stepId}:${row.date}:${row.status}`);
    if (actual.join('|') !== spec.occurrences.join('|')) errors.push(`${spec.id}: occurrences ${actual.join(',')}`);
    const unscheduled = snapshot.unscheduledCompletions.map(row => `${row.stepId}:${row.date}:${row.reason}`);
    if (unscheduled.join('|') !== spec.unscheduled.join('|')) errors.push(`${spec.id}: unscheduled ${unscheduled.join(',')}`);
    const ambiguous = snapshot.ambiguousSteps.map(row => `${row.stepId}:${row.reason}`);
    if (ambiguous.join('|') !== spec.ambiguous.join('|')) errors.push(`${spec.id}: ambiguous ${ambiguous.join(',')}`);
    for (const item of spec.requiredRecovery) {
      if (snapshot.occurrences.find(row => row.stepId === item.stepId && row.date === item.missedDate)?.status !== 'MISSED') {
        errors.push(`${spec.id}: ${item.stepId} ${item.missedDate} is not MISSED`);
      }
    }
    const bound = workloadBoundFor(snapshot, spec.requiredRecovery, spec.constraints.dailyWorkloadLimitMinutes);
    if (bound !== spec.workloadBound) errors.push(`${spec.id}: workload ${bound}`);
    if (snapshot.limitations.includes('no_duration_workload_or_preferences_in_source_data')) errors.push(`${spec.id}: outdated limitation`);
    const known = snapshot.steps.filter(step => step.taskDurationMinutes != null).length;
    const durationCode = known === 0 ? 'step_durations_missing' : known < snapshot.steps.length ? 'some_step_durations_missing' : null;
    if (durationCode && !snapshot.limitations.includes(durationCode)) errors.push(`${spec.id}: missing ${durationCode}`);
    if (!durationCode && (snapshot.limitations.includes('step_durations_missing') || snapshot.limitations.includes('some_step_durations_missing'))) {
      errors.push(`${spec.id}: duration limitation should be absent`);
    }
    if (!snapshot.limitations.includes('no_workload_limit_in_source_data') || !snapshot.limitations.includes('no_user_preferences_in_source_data')) {
      errors.push(`${spec.id}: workload or preferences limitation absent`);
    }
  }
  return errors;
}

export function phase3dTasks(): Phase3dTask[] {
  const errors = validatePhase3dDataset();
  if (errors.length > 0) throw new Error(errors.join('\n'));
  return specs.map(spec => ({
    scenarioId: spec.id,
    adaptedFrom: spec.adaptedFrom,
    assumption: spec.assumption,
    asOf: PHASE3D_AS_OF,
    source: spec.source,
    constraints: spec.constraints,
    requiredRecovery: spec.requiredRecovery.map(item => ({ ...item })),
    workloadBound: spec.workloadBound,
    snapshot: buildScenarioSnapshot(spec.source),
  }));
}

export function phase3dDocument() {
  const tasks = phase3dTasks();
  return {
    experimentId: PHASE3D_EXPERIMENT_ID,
    recordedAt: PHASE3D_RECORDED_AT,
    asOf: PHASE3D_AS_OF,
    scenarioCount: tasks.length,
    preservedResults: ['research-output/phase3a', 'research-output/phase3b', 'research-output/phase3c'],
    plannerInputs: 'snapshot, constraints, and requiredRecovery are identical for the rule planner and the LLM planner',
    tasks,
  };
}

function inclusiveDays(from: string, to: string): number {
  const start = Date.parse(`${from}T00:00:00.000Z`);
  const end = Date.parse(`${to}T00:00:00.000Z`);
  return Math.round((end - start) / 86_400_000) + 1;
}
