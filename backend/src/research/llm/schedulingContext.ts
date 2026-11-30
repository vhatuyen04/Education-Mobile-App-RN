/**
 * Date window and leftover minutes for the direct planner.
 * It does not choose a recovery date.
 */

import type { ProgressSnapshot } from '../../goals/progressSnapshot.js';
import type { RecoveryConstraints } from '../../goals/verifyRecoveryPlan.js';
import { validateUserAvailability, type UserAvailability } from '../availability.js';
import type { RequiredRecoveryItem } from '../experiment/requiredRecovery.js';
import { RULE_MAX_CANDIDATE_DAYS } from '../rulePlanner.js';

export type SchedulingContext = {
  required: Array<{ itemId: string; stepId: string; missedDate: string; eligibleDates: string[] | null }>;
  candidateDates: Array<{ date: string; remainingMinutes: number | null }> | null;
};

export function buildSchedulingContext(input: {
  snapshot: ProgressSnapshot;
  constraints: RecoveryConstraints;
  requiredRecovery: RequiredRecoveryItem[];
}): SchedulingContext {
  const dates = candidateWindow(input.snapshot, input.constraints);
  if (dates == null) {
    return {
      required: input.requiredRecovery.map((item, index) => ({ itemId: `R${index + 1}`, stepId: item.stepId, missedDate: item.missedDate, eligibleDates: null })),
      candidateDates: null,
    };
  }
  const requiredSteps = new Set(input.requiredRecovery.map(item => item.stepId));
  const limit = planningLimit(input.constraints);
  const steps = new Map(input.snapshot.steps.map(step => [step.id, step]));
  return {
    required: input.requiredRecovery.map((item, index) => ({
      itemId: `R${index + 1}`,
      stepId: item.stepId,
      missedDate: item.missedDate,
      eligibleDates: eligibleFor(item, dates, input.snapshot, steps.get(item.stepId)),
    })),
    candidateDates: dates.map(date => ({ date, remainingMinutes: remainingMinutes(date, limit, input.snapshot, requiredSteps) })),
  };
}

function candidateWindow(snapshot: ProgressSnapshot, constraints: RecoveryConstraints): string[] | null {
  if (constraints.availability === null) return null;
  if (constraints.availability !== undefined && validateUserAvailability(constraints.availability).length > 0) return null;
  if (snapshot.steps.some(step => step.occurrenceStatus !== 'scheduled')) return null;
  const deadline = snapshot.goal.deadline;
  if (deadline == null || !isCivil(deadline)) return null;
  if (deadline < snapshot.asOf) return [];
  if (inclusiveDays(snapshot.asOf, deadline) > RULE_MAX_CANDIDATE_DAYS) return null;
  return openDates(enumerateDates(snapshot.asOf, deadline), constraints.availability);
}

function eligibleFor(
  item: RequiredRecoveryItem,
  dates: string[],
  snapshot: ProgressSnapshot,
  step: ProgressSnapshot['steps'][number] | undefined
): string[] | null {
  if (!step) return null;
  if (step.lifecycle === 'archived') return [];
  const done = new Set(
    snapshot.occurrences.filter(occurrence => occurrence.stepId === item.stepId && occurrence.status === 'DONE').map(occurrence => occurrence.date)
  );
  return dates.filter(date => date !== item.missedDate && !done.has(date));
}

function remainingMinutes(
  date: string,
  limit: number | null,
  snapshot: ProgressSnapshot,
  requiredSteps: Set<string>
): number | null {
  if (limit == null) return null;
  const steps = new Map(snapshot.steps.map(step => [step.id, step]));
  let used = 0;
  for (const occurrence of snapshot.occurrences) {
    if (occurrence.date !== date) continue;
    const other = !requiredSteps.has(occurrence.stepId);
    const occupies = occurrence.status === 'DONE' || (other && (occurrence.status === 'TODO' || occurrence.status === 'FUTURE'));
    if (!occupies) continue;
    const minutes = positive(steps.get(occurrence.stepId)?.taskDurationMinutes);
    if (minutes == null) return null;
    used += minutes;
  }
  return limit - used;
}

function planningLimit(constraints: RecoveryConstraints): number | null {
  const stated = nonNegative(constraints.dailyWorkloadLimitMinutes);
  const workload = constraints.availability?.workload;
  if (workload?.status !== 'LIMITED') return stated;
  const cap = nonNegative(workload.minutes);
  if (cap == null) return stated;
  return stated == null ? cap : Math.min(stated, cap);
}

function openDates(dates: string[], availability: UserAvailability | null | undefined): string[] {
  if (availability == null) return dates;
  const weekdays = new Set(availability.unavailableWeekdays);
  const blocked = new Set(availability.unavailableDates);
  return dates.filter(date => !blocked.has(date) && !weekdays.has(weekday(date)));
}

function enumerateDates(fromText: string, toText: string): string[] {
  const dates: string[] = [];
  let cursor = Date.parse(`${fromText}T00:00:00Z`);
  const end = Date.parse(`${toText}T00:00:00Z`);
  while (cursor <= end) {
    dates.push(new Date(cursor).toISOString().slice(0, 10));
    cursor += 86400000;
  }
  return dates;
}

function inclusiveDays(fromText: string, toText: string): number {
  return Math.round((Date.parse(`${toText}T00:00:00Z`) - Date.parse(`${fromText}T00:00:00Z`)) / 86400000) + 1;
}

function isCivil(value: string): boolean {
  return /^(\d{4})-(\d{2})-(\d{2})$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`));
}

function weekday(date: string): number {
  return new Date(`${date}T00:00:00Z`).getUTCDay();
}

function positive(value: number | null | undefined): number | null {
  if (typeof value !== 'number' || !Number.isInteger(value) || value <= 0) return null;
  return value;
}

function nonNegative(value: number | null | undefined): number | null {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0) return null;
  return value;
}
