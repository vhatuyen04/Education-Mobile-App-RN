/**
 * Deterministic rule baseline. It places declared missed occurrences onto
 * dates the existing verifier can accept. It does not invent duration, a daily
 * limit, a start time, or a weekday for an ambiguous step.
 *
 * Search tries the earliest feasible date, then backtracks. A branch whose
 * remaining minutes cannot fit is pruned. Hitting the node cap is
 * SEARCH_FAILED. INFEASIBLE is used only when a bound or the finished search
 * proves that no plan exists. Missing inputs stay INSUFFICIENT_INFORMATION.
 */

import type { ProgressSnapshot } from '../goals/progressSnapshot.js';
import type { RecoveryPlan } from '../goals/verifyRecoveryPlan.js';
import { validateUserAvailability, type UserAvailability } from './availability.js';
import type { RequiredRecoveryItem } from './experiment/requiredRecovery.js';

export const RULE_SEARCH_NODE_LIMIT = 256;
export const RULE_MAX_CANDIDATE_DAYS = 366;

export type RulePlanningConstraints = {
  dailyWorkloadLimitMinutes?: number | null;
  /** Explicitly supplied legacy duration for required activities lacking a step duration. */
  activityDurationMinutes?: number | null;
  availabilityStartMinute?: number | null;
  /** Omitted: this call does not supply availability. Null: unspecified, not an empty block list. */
  availability?: UserAvailability | null;
};

export type PlannerOutcome = 'PLAN_GENERATED' | 'INSUFFICIENT_INFORMATION' | 'INFEASIBLE' | 'SEARCH_FAILED';

export type RulePlanningResult = {
  outcome: PlannerOutcome;
  plan: RecoveryPlan | null;
  recoveryAssignments: Array<RequiredRecoveryItem & { recoveryDate: string }> | null;
  reasons: string[];
  missing: string[];
  placed: RequiredRecoveryItem[];
  unplaced: RequiredRecoveryItem[];
  searchNodes: number;
  searchNodeLimit: number;
  /** False when the items are proven not to fit. Null when the inputs are incomplete. */
  countBoundFeasible: boolean | null;
};

type Civil = { y: number; m: number; d: number };
type Placement = { item: RequiredRecoveryItem; date: string };

export function planRuleRecovery(input: {
  snapshot: ProgressSnapshot;
  requiredRecovery: RequiredRecoveryItem[];
  constraints?: RulePlanningConstraints;
  maxSearchNodes?: number;
}): RulePlanningResult {
  const constraints = input.constraints ?? {};
  const searchNodeLimit = normalizeLimit(input.maxSearchNodes);
  const required = input.requiredRecovery.map(item => ({ stepId: item.stepId, missedDate: item.missedDate }));
  required.sort((left, right) => left.missedDate.localeCompare(right.missedDate) || left.stepId.localeCompare(right.stepId));
  const base = {
    searchNodes: 0,
    searchNodeLimit,
    missing: [] as string[],
    placed: [] as RequiredRecoveryItem[],
    unplaced: required.map(item => ({ ...item })),
    plan: null,
    recoveryAssignments: null,
    countBoundFeasible: null as boolean | null,
  };

  const deadline = input.snapshot.goal.deadline;
  if (constraints.availability === null) {
    return {
      ...base,
      outcome: 'INSUFFICIENT_INFORMATION',
      reasons: ['unspecified_availability'],
      missing: ['unspecified_availability'],
    };
  }
  if (constraints.availability != null && validateUserAvailability(constraints.availability).length > 0) {
    return {
      ...base,
      outcome: 'INSUFFICIENT_INFORMATION',
      reasons: ['invalid_availability'],
      missing: ['invalid_availability'],
    };
  }
  const dailyLimit = planningLimit(constraints);
  const unrestricted = dailyLimit == null && constraints.availability?.workload.status === 'UNRESTRICTED';
  const limit = unrestricted ? Infinity : dailyLimit;
  const suppliedDuration = readPositiveInt(constraints.activityDurationMinutes);
  const requiredStepIds = new Set(required.map(item => item.stepId));
  const startMinute = readMinute(constraints.availabilityStartMinute);
  const durationOf = (stepId: string): number | null => {
    const step = input.snapshot.steps.find(item => item.id === stepId);
    return readPositiveInt(step?.taskDurationMinutes) ?? (requiredStepIds.has(stepId) ? suppliedDuration : null);
  };
  const scheduleProblems = scheduleBlockers(input.snapshot, required);
  const preserved = preservedByStep(input.snapshot, requiredStepIds);
  const unknownLoadDates = new Set<string>();
  for (const [stepId, dates] of preserved) {
    if (durationOf(stepId) == null) for (const date of dates) unknownLoadDates.add(date);
  }
  // Optimistic bound for proof and search only. Plans retain actual durations.
  const minimumMinutes = (stepId: string): number => durationOf(stepId) ?? 1;
  const missing = missingConstraints({ deadline, limit, ambiguous: scheduleProblems.ambiguous });
  if (missing.length > 0 && required.some(item => durationOf(item.stepId) == null) && (!unrestricted || startMinute != null)) {
    missing.push('missing_activity_duration');
  }
  const requiredExceedsDailyLimit = dailyLimit != null && required.some(item => minimumMinutes(item.stepId) > dailyLimit);
  if (required.length > 0 && deadline != null && isCivil(deadline) && deadline < input.snapshot.asOf) {
    return {
      ...base,
      outcome: 'INFEASIBLE',
      reasons: ['no_feasible_date'],
      missing: [],
      countBoundFeasible: false,
    };
  }
  if (dailyLimit != null && [...new Set([...preserved.values()].flat())].some(date => preservedMinutes(date, preserved, minimumMinutes) > dailyLimit)) {
    return {
      ...base,
      outcome: 'INFEASIBLE',
      reasons: [requiredExceedsDailyLimit ? 'duration_exceeds_daily_limit' : 'existing_workload'],
      countBoundFeasible: false,
    };
  }
  if (required.length === 0 && missing.length === 0 && deadline != null && limit != null) {
    return {
      ...base,
      outcome: 'PLAN_GENERATED',
      reasons: [],
      missing: [],
      unplaced: [],
      countBoundFeasible: true,
      plan: { goalId: input.snapshot.goal.id, activities: [] },
      recoveryAssignments: [],
    };
  }
  if (missing.length > 0 || scheduleProblems.ambiguous.length > 0) {
    return {
      ...base,
      outcome: 'INSUFFICIENT_INFORMATION',
      reasons: missing,
      missing,
    };
  }
  if (scheduleProblems.unknown.length > 0) {
    return {
      ...base,
      outcome: 'INFEASIBLE',
      reasons: ['unknown_step'],
      missing: [],
      countBoundFeasible: false,
    };
  }
  if (scheduleProblems.archived.length > 0) {
    return {
      ...base,
      outcome: 'INFEASIBLE',
      reasons: ['archived_step'],
      missing: [],
      countBoundFeasible: false,
    };
  }
  if (deadline == null || limit == null) {
    return { ...base, outcome: 'INSUFFICIENT_INFORMATION', reasons: missing, missing };
  }
  if (deadline < input.snapshot.asOf) {
    return {
      ...base,
      outcome: 'INFEASIBLE',
      reasons: ['no_feasible_date'],
      missing: [],
      countBoundFeasible: false,
    };
  }

  const span = inclusiveDays(input.snapshot.asOf, deadline);
  if (span > RULE_MAX_CANDIDATE_DAYS) {
    return {
      ...base,
      outcome: 'SEARCH_FAILED',
      reasons: ['date_span_exceeds_supported_bound'],
      missing: [],
      countBoundFeasible: null,
    };
  }
  const dates = openDates(enumerateDates(input.snapshot.asOf, deadline), constraints.availability);
  const packClock = startMinute != null;
  orderRecovery(required, {
    dates,
    preserved,
    durationOf: minimumMinutes,
    limit,
    startMinute: startMinute ?? 0,
    packClock,
    deadline,
  });
  if (requiredExceedsDailyLimit) {
    return {
      ...base,
      outcome: 'INFEASIBLE',
      reasons: ['duration_exceeds_daily_limit'],
      missing: [],
      countBoundFeasible: false,
    };
  }
  if (startMinute != null && required.some(item => startMinute + minimumMinutes(item.stepId) > 1440)) {
    return {
      ...base,
      outcome: 'INFEASIBLE',
      reasons: ['duration_exceeds_day'],
      missing: [],
      countBoundFeasible: false,
    };
  }

  const durationMatters = !unrestricted || packClock;
  const unknownRequired = durationMatters && required.some(item => durationOf(item.stepId) == null);
  const verifiedDates = durationMatters ? dates.filter(date => !unknownLoadDates.has(date)) : dates;
  const hasUncertainty = unknownRequired || verifiedDates.length < dates.length;
  const searchInput = {
    preserved,
    durationOf: minimumMinutes,
    limit,
    startMinute: startMinute ?? 0,
    packClock,
  };
  const full = { ...searchInput, items: required, dates };
  let usedNodes = 0;
  if (hasUncertainty && !unknownRequired && prefixFits(required, { ...searchInput, dates: verifiedDates })) {
    const verified = searchAssignments({ ...full, dates: verifiedDates, maxSearchNodes: searchNodeLimit });
    usedNodes = verified.nodes;
    if (verified.status === 'found') return complete(verified.placements, usedNodes);
    if (verified.status === 'limit') return searchFailed(usedNodes);
  }

  const prefix = longestFeasiblePrefix(full);
  if (prefix.length === 0 || (hasUncertainty && prefix.length < required.length)) {
    return {
      ...base,
      outcome: 'INFEASIBLE',
      reasons: infeasibleReasons(required, dates, preserved, minimumMinutes, limit, startMinute ?? 0, packClock),
      searchNodes: usedNodes,
      countBoundFeasible: false,
    };
  }
  const search = searchAssignments({ ...full, items: prefix, maxSearchNodes: searchNodeLimit - usedNodes });
  const searchNodes = usedNodes + search.nodes;
  if (search.status === 'limit') return searchFailed(searchNodes);
  if (search.status === 'none') {
    return {
      ...base,
      outcome: 'INFEASIBLE',
      reasons: ['no_assignment'],
      missing: [],
      searchNodes,
      countBoundFeasible: false,
    };
  }

  if (hasUncertainty) {
    const reason = unknownRequired ? 'missing_activity_duration' : 'unknown_existing_workload';
    return { ...base, outcome: 'INSUFFICIENT_INFORMATION', reasons: [reason], missing: [reason], searchNodes };
  }

  const remaining = [...search.placements];
  const placed: RequiredRecoveryItem[] = [];
  const unplaced: RequiredRecoveryItem[] = [];
  for (const item of required) {
    const index = remaining.findIndex(
      placement => placement.item.stepId === item.stepId && placement.item.missedDate === item.missedDate
    );
    if (index === -1) unplaced.push({ ...item });
    else {
      remaining.splice(index, 1);
      placed.push({ ...item });
    }
  }
  if (unplaced.length > 0) {
    return {
      ...base,
      outcome: 'INFEASIBLE',
      reasons: ['full_recovery_exceeds_capacity'],
      missing: [],
      placed,
      unplaced,
      searchNodes,
      countBoundFeasible: false,
    };
  }
  return complete(search.placements, searchNodes);

  function complete(placements: Placement[], nodes: number): RulePlanningResult {
    return {
      ...base,
      outcome: 'PLAN_GENERATED',
      reasons: [],
      missing: [],
      placed: required,
      unplaced: [],
      searchNodes: nodes,
      countBoundFeasible: true,
      plan: buildPlan({ goalId: input.snapshot.goal.id, placements, preserved, durationOf, startMinute }),
      recoveryAssignments: placements.map(({ item, date }) => ({ ...item, recoveryDate: date })),
    };
  }

  function searchFailed(nodes: number): RulePlanningResult {
    return {
      ...base,
      outcome: 'SEARCH_FAILED',
      reasons: ['search_node_limit'],
      searchNodes: nodes,
      countBoundFeasible: true,
    };
  }
}

function missingConstraints(input: {
  deadline: string | null;
  limit: number | null;
  ambiguous: string[];
}): string[] {
  const missing: string[] = [];
  if (input.deadline == null || !isCivil(input.deadline)) missing.push('missing_deadline');
  if (input.limit == null) missing.push('missing_daily_workload_limit');
  if (input.ambiguous.length > 0) missing.push('ambiguous_schedule');
  return missing;
}

function scheduleBlockers(snapshot: ProgressSnapshot, required: RequiredRecoveryItem[]) {
  const steps = new Map(snapshot.steps.map(step => [step.id, step]));
  const ambiguous: string[] = [];
  const unknown: string[] = [];
  const archived: string[] = [];
  for (const step of snapshot.steps) {
    if (step.occurrenceStatus !== 'scheduled') ambiguous.push(step.id);
  }
  for (const item of required) {
    const step = steps.get(item.stepId);
    if (!step) unknown.push(item.stepId);
    else if (step.lifecycle === 'archived') archived.push(item.stepId);
  }
  return {
    ambiguous: [...new Set(ambiguous)].sort(),
    unknown: [...new Set(unknown)].sort(),
    archived: [...new Set(archived)].sort(),
  };
}

function preservedByStep(snapshot: ProgressSnapshot, requiredStepIds: Set<string>): Map<string, string[]> {
  const byStep = new Map<string, string[]>();
  for (const occurrence of snapshot.occurrences) {
    const otherStep = !requiredStepIds.has(occurrence.stepId);
    const occupies = occurrence.status === 'DONE' || (otherStep && (occurrence.status === 'TODO' || occurrence.status === 'FUTURE'));
    if (!occupies) continue;
    const dates = byStep.get(occurrence.stepId) ?? [];
    dates.push(occurrence.date);
    byStep.set(occurrence.stepId, dates);
  }
  for (const dates of byStep.values()) dates.sort();
  return byStep;
}

function orderRecovery(
  items: RequiredRecoveryItem[],
  input: {
    dates: string[];
    preserved: Map<string, string[]>;
    durationOf: (stepId: string) => number;
    limit: number;
    startMinute: number;
    packClock: boolean;
    deadline: string;
  }
) {
  const openCount = new Map<RequiredRecoveryItem, number>();
  for (const item of items) openCount.set(item, feasibleDateCount(item, input));
  items.sort(
    (left, right) =>
      input.deadline.localeCompare(input.deadline) ||
      (openCount.get(left) ?? 0) - (openCount.get(right) ?? 0) ||
      input.durationOf(right.stepId) - input.durationOf(left.stepId) ||
      left.missedDate.localeCompare(right.missedDate) ||
      left.stepId.localeCompare(right.stepId)
  );
}

function feasibleDateCount(
  item: RequiredRecoveryItem,
  input: {
    dates: string[];
    preserved: Map<string, string[]>;
    durationOf: (stepId: string) => number;
    limit: number;
    startMinute: number;
    packClock: boolean;
  }
): number {
  const taken = new Set(input.preserved.get(item.stepId) ?? []);
  const minutes = input.durationOf(item.stepId);
  return input.dates.filter(date => {
    if (taken.has(date)) return false;
    const used = preservedMinutes(date, input.preserved, input.durationOf);
    if (used + minutes > input.limit) return false;
    return !input.packClock || input.startMinute + used + minutes <= 1440;
  }).length;
}

function longestFeasiblePrefix(input: {
  items: RequiredRecoveryItem[];
  dates: string[];
  preserved: Map<string, string[]>;
  durationOf: (stepId: string) => number;
  limit: number;
  startMinute: number;
  packClock: boolean;
}): RequiredRecoveryItem[] {
  for (let count = input.items.length; count >= 1; count -= 1) {
    const prefix = input.items.slice(0, count);
    if (prefixFits(prefix, input)) return prefix;
  }
  return [];
}

function prefixFits(
  items: RequiredRecoveryItem[],
  input: {
    dates: string[];
    preserved: Map<string, string[]>;
    durationOf: (stepId: string) => number;
    limit: number;
    startMinute: number;
    packClock: boolean;
  }
): boolean {
  const steps = new Set(items.map(item => item.stepId));
  const blocked = blockedDates(steps, input.preserved, input.dates);
  const counts = new Map<string, number>();
  for (const item of items) counts.set(item.stepId, (counts.get(item.stepId) ?? 0) + 1);
  for (const [stepId, count] of counts) {
    if (count > input.dates.length - (blocked.get(stepId)?.size ?? 0)) return false;
  }
  let capacity = 0;
  for (const date of input.dates) {
    const used = preservedMinutes(date, input.preserved, input.durationOf);
    if (used > input.limit) return false;
    const workRoom = input.limit - used;
    const clockRoom = input.packClock ? 1440 - input.startMinute - used : workRoom;
    capacity += Math.max(0, Math.min(workRoom, clockRoom));
  }
  if (pastOverload(steps, input.preserved, input.dates, input.durationOf, input.limit, input.startMinute, input.packClock)) {
    return false;
  }
  const needed = items.reduce((sum, item) => sum + input.durationOf(item.stepId), 0);
  return needed <= capacity;
}

function pastOverload(
  steps: Set<string>,
  preserved: Map<string, string[]>,
  candidateDates: string[],
  durationOf: (stepId: string) => number,
  limit: number,
  startMinute: number,
  packClock: boolean
): boolean {
  const candidate = new Set(candidateDates);
  const perDate = new Map<string, number>();
  for (const stepId of steps) {
    for (const date of preserved.get(stepId) ?? []) {
      if (candidate.has(date)) continue;
      perDate.set(date, (perDate.get(date) ?? 0) + durationOf(stepId));
    }
  }
  for (const minutes of perDate.values()) {
    if (minutes > limit) return true;
    if (packClock && startMinute + minutes > 1440) return true;
  }
  return false;
}

function infeasibleReasons(
  items: RequiredRecoveryItem[],
  dates: string[],
  preserved: Map<string, string[]>,
  durationOf: (stepId: string) => number,
  limit: number,
  startMinute: number,
  packClock: boolean
): string[] {
  const reasons: string[] = [];
  const steps = new Set(items.map(item => item.stepId));
  const blocked = blockedDates(steps, preserved, dates);
  const counts = new Map<string, number>();
  for (const item of items) counts.set(item.stepId, (counts.get(item.stepId) ?? 0) + 1);
  for (const [stepId, count] of counts) {
    if (count > dates.length - (blocked.get(stepId)?.size ?? 0)) reasons.push('step_exceeds_available_days');
  }
  if (pastOverload(steps, preserved, dates, durationOf, limit, startMinute, packClock)) reasons.push('preserved_workload');
  if (!prefixFits(items.slice(0, 1), { dates, preserved, durationOf, limit, startMinute, packClock }) && reasons.length === 0) {
    reasons.push('workload_capacity');
  }
  if (reasons.length === 0) reasons.push('workload_capacity');
  return [...new Set(reasons)];
}

function searchAssignments(input: {
  items: RequiredRecoveryItem[];
  dates: string[];
  preserved: Map<string, string[]>;
  durationOf: (stepId: string) => number;
  limit: number;
  startMinute: number;
  packClock: boolean;
  maxSearchNodes: number;
}): { status: 'found' | 'limit' | 'none'; nodes: number; placements: Placement[] } {
  const steps = new Set(input.items.map(item => item.stepId));
  const preservedSteps = new Map<string, Set<string>>();
  for (const date of input.dates) {
    const present = new Set<string>();
    for (const stepId of steps) {
      if ((input.preserved.get(stepId) ?? []).includes(date)) present.add(stepId);
    }
    preservedSteps.set(date, present);
  }
  const addedSteps = new Map<string, string[]>();
  const placements: Placement[] = [];
  let nodes = 0;

  const status = visit(0);
  return { status, nodes, placements: status === 'found' ? placements.map(item => ({ item: { ...item.item }, date: item.date })) : [] };

  function visit(index: number): 'found' | 'limit' | 'none' {
    if (nodes >= input.maxSearchNodes) return 'limit';
    nodes += 1;
    if (index === input.items.length) return 'found';
    if (remainingMinutes(index) > freeCapacity()) return 'none';
    const item = input.items[index];
    for (const date of input.dates) {
      if ((preservedSteps.get(date)?.has(item.stepId) ?? false) || (addedSteps.get(date) ?? []).includes(item.stepId)) continue;
      const minutes = usedMinutes(date);
      const activityMinutes = input.durationOf(item.stepId);
      if (minutes + activityMinutes > input.limit) continue;
      if (input.packClock && input.startMinute + minutes + activityMinutes > 1440) continue;
      placements.push({ item, date });
      const stepsOnDate = addedSteps.get(date) ?? [];
      stepsOnDate.push(item.stepId);
      addedSteps.set(date, stepsOnDate);
      const next = visit(index + 1);
      if (next !== 'none') return next;
      placements.pop();
      stepsOnDate.pop();
    }
    return 'none';
  }

  function usedMinutes(date: string): number {
    return preservedMinutes(date, input.preserved, input.durationOf) + (addedSteps.get(date) ?? []).reduce((sum, stepId) => sum + input.durationOf(stepId), 0);
  }

  function freeCapacity(): number {
    let capacity = 0;
    for (const date of input.dates) {
      const used = usedMinutes(date);
      const workRoom = input.limit - used;
      const clockRoom = input.packClock ? 1440 - input.startMinute - used : workRoom;
      capacity += Math.max(0, Math.min(workRoom, clockRoom));
    }
    return capacity;
  }

  function remainingMinutes(index: number): number {
    let needed = 0;
    for (let cursor = index; cursor < input.items.length; cursor += 1) needed += input.durationOf(input.items[cursor].stepId);
    return needed;
  }
}

function buildPlan(input: {
  goalId: string;
  placements: Placement[];
  preserved: Map<string, string[]>;
  durationOf: (stepId: string) => number | null;
  startMinute: number | null;
}): RecoveryPlan {
  const steps = [...new Set(input.placements.map(item => item.item.stepId))].sort();
  const activities: RecoveryPlan['activities'] = [];
  for (const stepId of steps) {
    for (const date of input.preserved.get(stepId) ?? []) {
      activities.push({
        activityId: `preserve:${stepId}:${date}`,
        stepId,
        date,
        durationMinutes: input.durationOf(stepId),
        ...(input.startMinute == null ? {} : { startMinuteOfDay: input.startMinute }),
      });
    }
  }
  const recoveries = [...input.placements].sort(
    (left, right) =>
      left.date.localeCompare(right.date) ||
      left.item.stepId.localeCompare(right.item.stepId) ||
      left.item.missedDate.localeCompare(right.item.missedDate)
  );
  recoveries.forEach((placement, index) => {
    activities.push({
      activityId: `recover:${placement.item.stepId}:${placement.item.missedDate}:${index}`,
      stepId: placement.item.stepId,
      date: placement.date,
      durationMinutes: input.durationOf(placement.item.stepId),
      ...(input.startMinute == null ? {} : { startMinuteOfDay: input.startMinute }),
    });
  });
  if (input.startMinute != null) assignStarts(activities, input.startMinute);
  activities.sort((left, right) => left.date.localeCompare(right.date) || left.activityId.localeCompare(right.activityId));
  return { goalId: input.goalId, activities };
}

function assignStarts(activities: RecoveryPlan['activities'], startMinute: number) {
  const byDate = new Map<string, RecoveryPlan['activities']>();
  for (const activity of activities) {
    const group = byDate.get(activity.date) ?? [];
    group.push(activity);
    byDate.set(activity.date, group);
  }
  for (const group of byDate.values()) {
    group.sort((left, right) => left.activityId.localeCompare(right.activityId));
    let cursor = startMinute;
    for (const activity of group) {
      activity.startMinuteOfDay = cursor;
      if (activity.durationMinutes == null) throw new Error('Cannot assign start times without confirmed durations.');
      cursor += activity.durationMinutes;
    }
  }
}

function preservedMinutes(date: string, preserved: Map<string, string[]>, durationOf: (stepId: string) => number): number {
  let total = 0;
  for (const [stepId, dates] of preserved) {
    if (dates.includes(date)) total += durationOf(stepId);
  }
  return total;
}

function blockedDates(steps: Set<string>, preserved: Map<string, string[]>, dates: string[]): Map<string, Set<string>> {
  const candidate = new Set(dates);
  const blocked = new Map<string, Set<string>>();
  for (const stepId of steps) {
    const datesForStep = new Set((preserved.get(stepId) ?? []).filter(date => candidate.has(date)));
    blocked.set(stepId, datesForStep);
  }
  return blocked;
}

function preservedOnDate(date: string, steps: Set<string>, preserved: Map<string, string[]>): number {
  let count = 0;
  for (const stepId of steps) {
    if ((preserved.get(stepId) ?? []).includes(date)) count += 1;
  }
  return count;
}

function normalizeLimit(value: number | undefined): number {
  if (value == null) return RULE_SEARCH_NODE_LIMIT;
  if (!Number.isInteger(value) || value < 0) throw new RangeError('maxSearchNodes must be an integer >= 0');
  return value;
}

function planningLimit(constraints: RulePlanningConstraints): number | null {
  const stated = readNonNegativeInt(constraints.dailyWorkloadLimitMinutes);
  const workload = constraints.availability?.workload;
  if (workload?.status !== 'LIMITED') return stated;
  const cap = readNonNegativeInt(workload.minutes);
  if (cap == null) return stated;
  return stated == null ? cap : Math.min(stated, cap);
}

function openDates(dates: string[], availability: UserAvailability | null | undefined): string[] {
  if (availability == null) return dates;
  const weekdays = new Set(availability.unavailableWeekdays);
  const blocked = new Set(availability.unavailableDates);
  return dates.filter(date => !blocked.has(date) && !weekdays.has(weekdayNumber(date)));
}

function weekdayNumber(date: string): number {
  const parsed = parseCivil(date);
  if (!parsed) return -1;
  return new Date(Date.UTC(parsed.y, parsed.m - 1, parsed.d)).getUTCDay();
}

function readNonNegativeInt(value: number | null | undefined): number | null {
  if (value == null) return null;
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0) return null;
  return value;
}

function readPositiveInt(value: number | null | undefined): number | null {
  if (value == null) return null;
  if (typeof value !== 'number' || !Number.isInteger(value) || value <= 0) return null;
  return value;
}

function readMinute(value: number | null | undefined): number | null {
  if (value == null) return null;
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0 || value > 1439) return null;
  return value;
}

function isCivil(value: string): boolean {
  return parseCivil(value) != null;
}

function parseCivil(value: string): Civil | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  if (m < 1 || m > 12 || d < 1 || d > new Date(Date.UTC(y, m, 0)).getUTCDate()) return null;
  return { y, m, d };
}

function inclusiveDays(fromText: string, toText: string): number {
  const from = parseCivil(fromText);
  const to = parseCivil(toText);
  if (!from || !to) return 0;
  const start = Date.UTC(from.y, from.m - 1, from.d);
  const end = Date.UTC(to.y, to.m - 1, to.d);
  return Math.round((end - start) / 86400000) + 1;
}

function enumerateDates(fromText: string, toText: string): string[] {
  const dates: string[] = [];
  let cursor = parseCivil(fromText);
  const end = parseCivil(toText);
  if (!cursor || !end) return dates;
  while (compareCivil(cursor, end) <= 0) {
    dates.push(formatCivil(cursor));
    cursor = addDays(cursor, 1);
  }
  return dates;
}

function addDays(date: Civil, days: number): Civil {
  const utc = new Date(Date.UTC(date.y, date.m - 1, date.d + days));
  return { y: utc.getUTCFullYear(), m: utc.getUTCMonth() + 1, d: utc.getUTCDate() };
}

function compareCivil(left: Civil, right: Civil): number {
  if (left.y !== right.y) return left.y - right.y;
  if (left.m !== right.m) return left.m - right.m;
  return left.d - right.d;
}

function formatCivil(date: Civil): string {
  return `${String(date.y).padStart(4, '0')}-${String(date.m).padStart(2, '0')}-${String(date.d).padStart(2, '0')}`;
}
