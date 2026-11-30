/**
 * Phase 3F scalability inputs. Expected labels and proofs are independent of
 * the planners. Reference assignments are not part of the task document.
 * This module does not call a planner or the verifier.
 *
 * asOf is 2026-11-21. Weekday 0 is Sunday.
 */

import { buildProgressSnapshot, type ProgressSnapshot, type ProgressSnapshotStep } from '../../goals/progressSnapshot.js';
import type { RecoveryConstraints } from '../../goals/verifyRecoveryPlan.js';
import type { UserAvailability } from '../availability.js';
import type { WorkloadBound } from './phase3dScenarios.js';

export const PHASE3F_EXPERIMENT_ID = 'phase3f-scenarios';
export const PHASE3F_RECORDED_AT = '2026-11-28T05:04:07.163Z';
export const PHASE3F_AS_OF = '2026-11-21';

const MISSED = '2026-11-20';

type Source = {
  goal: { id: string; title: string; createdAt: string; deadline: string };
  steps: ProgressSnapshotStep[];
  completions: Array<{ stepId: string; date: string }>;
  pastHorizonDays: number;
  futureHorizonDays: number;
};

type EvidenceKind = 'assignment' | 'item_exceeds_daily_limit' | 'same_step_exceeds_dates' | 'exclusive_days_exceed_dates' | 'demand_exceeds_capacity';

type Assignment = { stepId: string; missedDate: string; recoveryDate: string };

export type Phase3fReference = {
  scenarioId: string;
  expectedFeasibility: WorkloadBound;
  evidence: EvidenceKind;
  assignments: Assignment[];
  demandMinutes: number | null;
  capacityMinutes: number | null;
  exclusiveItems: number | null;
  openDates: number | null;
};

export type Phase3fTask = {
  scenarioId: string;
  assumption: string;
  asOf: string;
  constraints: RecoveryConstraints;
  requiredRecovery: Array<{ stepId: string; missedDate: string }>;
  expectedFeasibility: WorkloadBound;
  unverified: string[];
  requiresBacktracking: boolean;
  requiredCount: number;
  candidateDates: number;
  snapshot: ProgressSnapshot;
};

type Item = { stepId: string; missedDate: string; duration: number };

type Spec = {
  id: string;
  assumption: string;
  deadline: string;
  limit: number;
  unavailableWeekdays: number[];
  unavailableDates: string[];
  items: Item[];
  anchors: Array<{ stepId: string; date: string; duration: number }>;
  daily?: { stepId: string; duration: number; createdAt: string; pastHorizonDays: number };
  expectedFeasibility: WorkloadBound;
  evidence: EvidenceKind;
  assignments: Assignment[];
  createdAt: string;
  pastHorizonDays: number;
  futureHorizonDays: number;
};

function addDays(iso: string, days: number): string {
  const [year, month, day] = iso.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

function weekday(iso: string): number {
  const [year, month, day] = iso.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}

function span(deadline: string, unavailableWeekdays: number[], unavailableDates: string[]): string[] {
  const dates: string[] = [];
  for (let cursor = PHASE3F_AS_OF; cursor <= deadline; cursor = addDays(cursor, 1)) {
    if (unavailableWeekdays.includes(weekday(cursor)) || unavailableDates.includes(cursor)) continue;
    dates.push(cursor);
  }
  return dates;
}

function untilOpen(count: number, unavailableWeekdays: number[], unavailableDates: string[]): string {
  let deadline = PHASE3F_AS_OF;
  while (span(deadline, unavailableWeekdays, unavailableDates).length < count) deadline = addDays(deadline, 1);
  return deadline;
}

function pad(index: number): string {
  return String(index + 1).padStart(2, '0');
}

function onceItems(prefix: string, count: number, duration: number): Item[] {
  return Array.from({ length: count }, (_, index) => ({ stepId: `${prefix}-${pad(index)}`, missedDate: MISSED, duration }));
}

function pairSolution(dates: string[], large: Item[], small: Item[]): Assignment[] {
  return dates.flatMap((date, index) => [large[index], small[index]].filter(Boolean).map(item => ({
    stepId: item.stepId,
    missedDate: item.missedDate,
    recoveryDate: date,
  })));
}

function backtrackSpec(id: string, assumption: string, fullDays: number): Spec {
  const deadline = addDays(PHASE3F_AS_OF, fullDays);
  const dates = span(deadline, [], []);
  const forties = onceItems('long', fullDays, 40);
  const thirties = onceItems('mid', 2, 30);
  const twenties = onceItems('short', fullDays - 1, 20);
  const full = dates.slice(0, -1);
  const partial = dates[dates.length - 1];
  const assignments: Assignment[] = [
    { stepId: forties[0].stepId, missedDate: MISSED, recoveryDate: partial },
    { stepId: thirties[0].stepId, missedDate: MISSED, recoveryDate: full[0] },
    { stepId: thirties[1].stepId, missedDate: MISSED, recoveryDate: full[0] },
  ];
  twenties.forEach((item, index) => {
    assignments.push(
      { stepId: forties[index + 1].stepId, missedDate: MISSED, recoveryDate: full[index + 1] },
      { stepId: item.stepId, missedDate: MISSED, recoveryDate: full[index + 1] },
    );
  });
  return {
    id,
    assumption,
    deadline,
    limit: 60,
    unavailableWeekdays: [],
    unavailableDates: [],
    items: [...forties, ...thirties, ...twenties],
    anchors: [{ stepId: 'anchor', date: partial, duration: 10 }],
    expectedFeasibility: 'FEASIBLE',
    evidence: 'assignment',
    assignments,
    createdAt: '2026-11-16',
    pastHorizonDays: 14,
    futureHorizonDays: fullDays + 2,
  };
}

const weekend: number[] = [0, 6];
const weekendDeadline = untilOpen(20, weekend, []);
const blocked = [addDays(PHASE3F_AS_OF, 1), addDays(PHASE3F_AS_OF, 4), addDays(PHASE3F_AS_OF, 11), addDays(PHASE3F_AS_OF, 18)];
const blockedDeadline = untilOpen(17, [], blocked);

function spread(dates: string[], items: Item[], limit: number): Assignment[] {
  const remaining = new Map(dates.map(date => [date, limit]));
  const used = new Map<string, Set<string>>();
  return items.map(item => {
    const date = dates.find(candidate => (remaining.get(candidate) ?? 0) >= item.duration && !used.get(candidate)?.has(item.stepId));
    if (!date) throw new Error(`no constructed date for ${item.stepId}`);
    remaining.set(date, (remaining.get(date) ?? 0) - item.duration);
    const steps = used.get(date) ?? new Set<string>();
    steps.add(item.stepId);
    used.set(date, steps);
    return { stepId: item.stepId, missedDate: item.missedDate, recoveryDate: date };
  });
}

const mixLarge = onceItems('wide', 4, 40);
const mixSmall = onceItems('narrow', 4, 20);
const mixDates = span(addDays(PHASE3F_AS_OF, 5), [], []);
const tightLarge = onceItems('wide', 16, 40);
const tightSmall = onceItems('narrow', 16, 20);
const tightDates = span(blockedDeadline, [], blocked);
const weekLarge = onceItems('wide', 20, 35);
const weekSmall = onceItems('narrow', 20, 25);
const weekDates = span(weekendDeadline, weekend, []);
const fit24 = onceItems('piece', 24, 20);
const fit36 = onceItems('piece', 36, 20);

const specs: Spec[] = [
  {
    id: 'fit-4',
    assumption: 'Four 30-minute recoveries, four open days, and a 30-minute cap.',
    deadline: addDays(PHASE3F_AS_OF, 3),
    limit: 30,
    unavailableWeekdays: [],
    unavailableDates: [],
    items: onceItems('piece', 4, 30),
    anchors: [],
    expectedFeasibility: 'FEASIBLE',
    evidence: 'assignment',
    assignments: [],
    createdAt: '2026-11-16',
    pastHorizonDays: 14,
    futureHorizonDays: 8,
  },
  {
    id: 'mix-8',
    assumption: 'Eight recoveries of 40 and 20 minutes, six open days, and a 60-minute cap.',
    deadline: addDays(PHASE3F_AS_OF, 5),
    limit: 60,
    unavailableWeekdays: [],
    unavailableDates: [],
    items: [...mixLarge, ...mixSmall],
    anchors: [],
    expectedFeasibility: 'FEASIBLE',
    evidence: 'assignment',
    assignments: pairSolution(mixDates.slice(0, 4), mixLarge, mixSmall),
    createdAt: '2026-11-16',
    pastHorizonDays: 14,
    futureHorizonDays: 10,
  },
  {
    id: 'oversize-10',
    assumption: 'Ten recoveries include one 90-minute step. The daily cap is 60.',
    deadline: addDays(PHASE3F_AS_OF, 7),
    limit: 60,
    unavailableWeekdays: [],
    unavailableDates: [],
    items: [...onceItems('piece', 9, 20), ...onceItems('huge', 1, 90)],
    anchors: [],
    expectedFeasibility: 'INFEASIBLE',
    evidence: 'item_exceeds_daily_limit',
    assignments: [],
    createdAt: '2026-11-16',
    pastHorizonDays: 14,
    futureHorizonDays: 12,
  },
  backtrackSpec('backtrack-17', 'Seventeen mixed recoveries on nine days. A completed 10-minute anchor occupies the last day.', 8),
  {
    id: 'pigeon-20',
    assumption: 'Twenty misses of one daily step and eleven open days. One step cannot occupy a date twice.',
    deadline: addDays(PHASE3F_AS_OF, 10),
    limit: 60,
    unavailableWeekdays: [],
    unavailableDates: [],
    items: [],
    anchors: [],
    daily: { stepId: 'study', duration: 30, createdAt: '2026-11-01', pastHorizonDays: 20 },
    expectedFeasibility: 'INFEASIBLE',
    evidence: 'same_step_exceeds_dates',
    assignments: [],
    createdAt: '2026-11-01',
    pastHorizonDays: 20,
    futureHorizonDays: 14,
  },
  {
    id: 'fit-24',
    assumption: 'Twenty-four 20-minute recoveries, thirteen open days, and a 40-minute cap.',
    deadline: addDays(PHASE3F_AS_OF, 12),
    limit: 40,
    unavailableWeekdays: [],
    unavailableDates: [],
    items: fit24,
    anchors: [],
    expectedFeasibility: 'FEASIBLE',
    evidence: 'assignment',
    assignments: [],
    createdAt: '2026-11-16',
    pastHorizonDays: 14,
    futureHorizonDays: 16,
  },
  {
    id: 'overflow-28',
    assumption: 'Twenty-eight 30-minute recoveries, fifteen open days, and a 50-minute cap.',
    deadline: addDays(PHASE3F_AS_OF, 14),
    limit: 50,
    unavailableWeekdays: [],
    unavailableDates: [],
    items: onceItems('piece', 28, 30),
    anchors: [],
    expectedFeasibility: 'INFEASIBLE',
    evidence: 'exclusive_days_exceed_dates',
    assignments: [],
    createdAt: '2026-11-16',
    pastHorizonDays: 14,
    futureHorizonDays: 18,
  },
  {
    id: 'tight-32',
    assumption: 'Thirty-two recoveries of 40 and 20 minutes. Four dates are blocked. The cap is 60.',
    deadline: blockedDeadline,
    limit: 60,
    unavailableWeekdays: [],
    unavailableDates: blocked,
    items: [...tightLarge, ...tightSmall],
    anchors: [],
    expectedFeasibility: 'FEASIBLE',
    evidence: 'assignment',
    assignments: pairSolution(tightDates.slice(0, 16), tightLarge, tightSmall),
    createdAt: '2026-11-16',
    pastHorizonDays: 14,
    futureHorizonDays: 24,
  },
  {
    id: 'fit-36',
    assumption: 'Thirty-six 20-minute recoveries, eighteen open days, and a 40-minute cap.',
    deadline: addDays(PHASE3F_AS_OF, 17),
    limit: 40,
    unavailableWeekdays: [],
    unavailableDates: [],
    items: fit36,
    anchors: [],
    expectedFeasibility: 'FEASIBLE',
    evidence: 'assignment',
    assignments: [],
    createdAt: '2026-11-16',
    pastHorizonDays: 14,
    futureHorizonDays: 22,
  },
  {
    id: 'weekend-40',
    assumption: 'Forty recoveries of 35 and 25 minutes. Weekends are blocked. The cap is 60.',
    deadline: weekendDeadline,
    limit: 60,
    unavailableWeekdays: weekend,
    unavailableDates: [],
    items: [...weekLarge, ...weekSmall],
    anchors: [],
    expectedFeasibility: 'FEASIBLE',
    evidence: 'assignment',
    assignments: pairSolution(weekDates, weekLarge, weekSmall),
    createdAt: '2026-11-16',
    pastHorizonDays: 14,
    futureHorizonDays: 40,
  },
  backtrackSpec('backtrack-41', 'Forty-one mixed recoveries on twenty-one days. A completed 10-minute anchor occupies the last day.', 20),
  {
    id: 'halfcap-48',
    assumption: 'Forty-eight 45-minute recoveries, twenty-four open days, and a 60-minute cap.',
    deadline: addDays(PHASE3F_AS_OF, 23),
    limit: 60,
    unavailableWeekdays: [],
    unavailableDates: [],
    items: onceItems('piece', 48, 45),
    anchors: [],
    expectedFeasibility: 'INFEASIBLE',
    evidence: 'exclusive_days_exceed_dates',
    assignments: [],
    createdAt: '2026-11-16',
    pastHorizonDays: 14,
    futureHorizonDays: 28,
  },
];

const fit4 = specs[0];
fit4.assignments = spread(span(fit4.deadline, [], []), fit4.items, fit4.limit);
const fit24Spec = specs.find(spec => spec.id === 'fit-24');
const fit36Spec = specs.find(spec => spec.id === 'fit-36');
if (!fit24Spec || !fit36Spec) throw new Error('missing fit specs');
fit24Spec.assignments = spread(span(fit24Spec.deadline, [], []), fit24Spec.items, fit24Spec.limit);
fit36Spec.assignments = spread(span(fit36Spec.deadline, [], []), fit36Spec.items, fit36Spec.limit);

function availability(spec: Spec): UserAvailability {
  return {
    unavailableWeekdays: spec.unavailableWeekdays,
    unavailableDates: spec.unavailableDates,
    workload: { status: 'LIMITED', minutes: spec.limit },
  };
}

function sourceFor(spec: Spec): Source {
  const steps: ProgressSnapshotStep[] = [];
  if (spec.daily) {
    steps.push({ id: spec.daily.stepId, order: 0, text: spec.daily.stepId, description: null, dueAt: null, repeat: 'daily', repeatDay: null, repeatMonth: null, durationMinutes: spec.daily.duration });
  }
  spec.items.forEach((item, index) => {
    steps.push({ id: item.stepId, order: index + 1, text: item.stepId, description: null, dueAt: item.missedDate, repeat: 'once', repeatDay: null, repeatMonth: null, durationMinutes: item.duration });
  });
  spec.anchors.forEach((anchor, index) => {
    steps.push({ id: anchor.stepId, order: 100 + index, text: anchor.stepId, description: null, dueAt: anchor.date, repeat: null, repeatDay: null, repeatMonth: null, durationMinutes: anchor.duration });
  });
  return {
    goal: { id: spec.id, title: spec.id, createdAt: spec.createdAt, deadline: spec.deadline },
    steps,
    completions: spec.anchors.map(anchor => ({ stepId: anchor.stepId, date: anchor.date })),
    pastHorizonDays: spec.pastHorizonDays,
    futureHorizonDays: spec.futureHorizonDays,
  };
}

function snapshotFor(spec: Spec): ProgressSnapshot {
  const source = sourceFor(spec);
  return buildProgressSnapshot({
    goal: { ...source.goal, completed: false, failedAt: null },
    steps: source.steps,
    completions: source.completions,
    asOf: PHASE3F_AS_OF,
    pastHorizonDays: source.pastHorizonDays,
    futureHorizonDays: source.futureHorizonDays,
  });
}

function requiredOf(spec: Spec, snapshot: ProgressSnapshot): Array<{ stepId: string; missedDate: string }> {
  if (spec.daily) {
    return snapshot.occurrences
      .filter(row => row.stepId === spec.daily?.stepId && row.status === 'MISSED')
      .map(row => ({ stepId: row.stepId, missedDate: row.date }));
  }
  return spec.items.map(item => ({ stepId: item.stepId, missedDate: item.missedDate }));
}

function durationOf(spec: Spec, stepId: string, snapshot: ProgressSnapshot): number | null {
  const listed = spec.items.find(item => item.stepId === stepId)?.duration ?? spec.anchors.find(anchor => anchor.stepId === stepId)?.duration;
  if (spec.daily?.stepId === stepId) return spec.daily.duration;
  const stored = snapshot.steps.find(step => step.id === stepId)?.taskDurationMinutes;
  return listed ?? stored ?? null;
}

function openOf(spec: Spec): string[] {
  return span(spec.deadline, spec.unavailableWeekdays, spec.unavailableDates);
}

function preserved(spec: Spec, snapshot: ProgressSnapshot): Map<string, number> {
  const totals = new Map<string, number>();
  for (const row of snapshot.occurrences) {
    if (row.status !== 'DONE') continue;
    const duration = durationOf(spec, row.stepId, snapshot);
    if (duration == null) continue;
    totals.set(row.date, (totals.get(row.date) ?? 0) + duration);
  }
  return totals;
}

function greedySucceeds(spec: Spec, dates: string[], required: Array<{ stepId: string; missedDate: string }>, snapshot: ProgressSnapshot): boolean {
  const loads = preserved(spec, snapshot);
  const used = new Map<string, Set<string>>();
  const ordered = [...required].sort((left, right) => {
    const gap = (durationOf(spec, right.stepId, snapshot) ?? 0) - (durationOf(spec, left.stepId, snapshot) ?? 0);
    return gap || left.stepId.localeCompare(right.stepId) || left.missedDate.localeCompare(right.missedDate);
  });
  for (const item of ordered) {
    const duration = durationOf(spec, item.stepId, snapshot) ?? 0;
    const date = dates.find(candidate => candidate !== item.missedDate && (loads.get(candidate) ?? 0) + duration <= spec.limit && !used.get(candidate)?.has(item.stepId));
    if (!date) return false;
    loads.set(date, (loads.get(date) ?? 0) + duration);
    const steps = used.get(date) ?? new Set<string>();
    steps.add(item.stepId);
    used.set(date, steps);
  }
  return true;
}

function assignmentFits(spec: Spec, dates: string[], snapshot: ProgressSnapshot): string | null {
  const seen = new Set<string>();
  const used = new Map<string, Set<string>>();
  const loads = preserved(spec, snapshot);
  for (const assignment of spec.assignments) {
    const key = `${assignment.stepId}|${assignment.missedDate}`;
    if (seen.has(key)) return `${spec.id}: duplicate assignment`;
    seen.add(key);
    if (!dates.includes(assignment.recoveryDate) || assignment.recoveryDate === assignment.missedDate) return `${spec.id}: bad date ${assignment.recoveryDate}`;
    if (used.get(assignment.recoveryDate)?.has(assignment.stepId)) return `${spec.id}: step twice`;
    const duration = durationOf(spec, assignment.stepId, snapshot);
    if (duration == null) return `${spec.id}: missing duration`;
    loads.set(assignment.recoveryDate, (loads.get(assignment.recoveryDate) ?? 0) + duration);
    const steps = used.get(assignment.recoveryDate) ?? new Set<string>();
    steps.add(assignment.stepId);
    used.set(assignment.recoveryDate, steps);
  }
  for (const [date, load] of loads) {
    if (load > spec.limit) return `${spec.id}: ${date} holds ${load}`;
  }
  return null;
}

export function validatePhase3fDataset(): string[] {
  const errors: string[] = [];
  if (specs.length !== 12) errors.push(`count ${specs.length}`);
  let previousRequired = 0;
  let previousDates = 0;
  for (const spec of specs) {
    const dates = openOf(spec);
    const snapshot = snapshotFor(spec);
    const required = requiredOf(spec, snapshot);
    if (required.length <= previousRequired) errors.push(`${spec.id}: required not increasing`);
    if (dates.length <= previousDates) errors.push(`${spec.id}: dates not increasing`);
    previousRequired = required.length;
    previousDates = dates.length;
    for (const item of required) {
      const status = snapshot.occurrences.find(row => row.stepId === item.stepId && row.date === item.missedDate)?.status;
      if (status !== 'MISSED') errors.push(`${spec.id}: ${item.stepId} ${item.missedDate} is ${status ?? 'absent'}`);
    }
    if (snapshot.ambiguousSteps.length > 0) errors.push(`${spec.id}: ambiguous`);
    for (const anchor of spec.anchors) {
      const status = snapshot.occurrences.find(row => row.stepId === anchor.stepId && row.date === anchor.date)?.status;
      if (status !== 'DONE') errors.push(`${spec.id}: anchor ${anchor.date} is ${status ?? 'absent'}`);
    }
    const demand = required.reduce((sum, item) => sum + (durationOf(spec, item.stepId, snapshot) ?? 0), 0);
    const capacity = dates.reduce((sum, date) => sum + spec.limit - (preserved(spec, snapshot).get(date) ?? 0), 0);
    if (spec.evidence === 'assignment') {
      if (spec.assignments.length !== required.length) errors.push(`${spec.id}: assignment count ${spec.assignments.length}`);
      const covered = new Set(spec.assignments.map(item => `${item.stepId}|${item.missedDate}`));
      if (required.some(item => !covered.has(`${item.stepId}|${item.missedDate}`))) errors.push(`${spec.id}: assignment misses an item`);
      const fit = assignmentFits(spec, dates, snapshot);
      if (fit) errors.push(fit);
      if (spec.expectedFeasibility !== 'FEASIBLE') errors.push(`${spec.id}: assignment is not feasible`);
    } else if (spec.assignments.length > 0) errors.push(`${spec.id}: infeasible case has an assignment`);
    if (spec.evidence === 'item_exceeds_daily_limit') {
      const duration = Math.max(...required.map(item => durationOf(spec, item.stepId, snapshot) ?? 0));
      if (duration <= spec.limit) errors.push(`${spec.id}: no oversize item`);
      if (spec.expectedFeasibility !== 'INFEASIBLE') errors.push(`${spec.id}: label`);
    }
    if (spec.evidence === 'same_step_exceeds_dates' && required.length <= dates.length) errors.push(`${spec.id}: pigeon does not hold`);
    if (spec.evidence === 'exclusive_days_exceed_dates') {
      const exclusive = required.filter(item => (durationOf(spec, item.stepId, snapshot) ?? 0) * 2 > spec.limit).length;
      if (exclusive <= dates.length) errors.push(`${spec.id}: exclusive count ${exclusive} dates ${dates.length}`);
    }
    if (spec.evidence === 'demand_exceeds_capacity' && demand <= capacity) errors.push(`${spec.id}: demand fits`);
    const backtracks = spec.expectedFeasibility === 'FEASIBLE' && !greedySucceeds(spec, dates, required, snapshot);
    if (backtracks !== spec.id.startsWith('backtrack')) errors.push(`${spec.id}: backtracking ${backtracks}`);
    if (spec.expectedFeasibility === 'INFEASIBLE' && greedySucceeds(spec, dates, required, snapshot)) errors.push(`${spec.id}: greedy placed an infeasible set`);
  }
  return errors;
}

function materialize() {
  const errors = validatePhase3fDataset();
  if (errors.length > 0) throw new Error(errors.join('\n'));
  return specs.map(spec => {
    const snapshot = snapshotFor(spec);
    const required = requiredOf(spec, snapshot);
    const dates = openOf(spec);
    return { spec, snapshot, required, dates };
  });
}

export function phase3fTasks(): Phase3fTask[] {
  return materialize().map(({ spec, snapshot, required, dates }) => ({
    scenarioId: spec.id,
    assumption: spec.assumption,
    asOf: PHASE3F_AS_OF,
    constraints: { dailyWorkloadLimitMinutes: spec.limit, availability: availability(spec) },
    requiredRecovery: required,
    expectedFeasibility: spec.expectedFeasibility,
    unverified: [],
    requiresBacktracking: spec.id.startsWith('backtrack'),
    requiredCount: required.length,
    candidateDates: dates.length,
    snapshot,
  }));
}

export function phase3fReferences(): Phase3fReference[] {
  return materialize().map(({ spec, snapshot, required, dates }) => {
    const demand = required.reduce((sum, item) => sum + (durationOf(spec, item.stepId, snapshot) ?? 0), 0);
    const capacity = dates.reduce((sum, date) => sum + spec.limit - (preserved(spec, snapshot).get(date) ?? 0), 0);
    const exclusive = required.filter(item => (durationOf(spec, item.stepId, snapshot) ?? 0) * 2 > spec.limit).length;
    return {
      scenarioId: spec.id,
      expectedFeasibility: spec.expectedFeasibility,
      evidence: spec.evidence,
      assignments: spec.assignments.map(item => ({ ...item })),
      demandMinutes: spec.evidence === 'assignment' ? null : demand,
      capacityMinutes: spec.evidence === 'assignment' ? null : capacity,
      exclusiveItems: spec.evidence === 'exclusive_days_exceed_dates' ? exclusive : null,
      openDates: spec.evidence === 'assignment' ? null : dates.length,
    };
  });
}

export function phase3fDocument() {
  const tasks = phase3fTasks();
  return {
    experimentId: PHASE3F_EXPERIMENT_ID,
    recordedAt: PHASE3F_RECORDED_AT,
    asOf: PHASE3F_AS_OF,
    scenarioCount: tasks.length,
    preservedResults: ['research-output/phase3a', 'research-output/phase3b', 'research-output/phase3c', 'research-output/phase3d', 'research-output/phase3e'],
    plannerInputs: 'snapshot, constraints, and requiredRecovery. expectedFeasibility, assumptions, and reference files are not planner inputs.',
    tasks,
  };
}
