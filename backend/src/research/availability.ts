/**
 * Structured availability on a planner input.
 * Omitted or null means the user did not specify availability.
 * An object with empty block lists means the user explicitly blocked nothing.
 * This module does not place activities.
 */

export type WorkloadConstraint =
  | { status: 'UNSPECIFIED' }
  | { status: 'UNRESTRICTED' }
  | { status: 'LIMITED'; minutes: number };

export type UserAvailability = {
  /** 0 = Sunday … 6 = Saturday. Empty means no weekday is blocked. */
  unavailableWeekdays: number[];
  /** Civil YYYY-MM-DD values. Empty means no date is blocked. */
  unavailableDates: string[];
  workload: WorkloadConstraint;
};

export type AvailabilityDays = 'UNSPECIFIED' | 'UNRESTRICTED' | 'RESTRICTED';
export type WorkloadState = 'UNSPECIFIED' | 'UNRESTRICTED' | 'LIMITED';

export type AvailabilityIssue = { path: string; message: string };

export function availabilityDays(value: UserAvailability | null | undefined): AvailabilityDays {
  if (value == null) return 'UNSPECIFIED';
  if (value.unavailableWeekdays.length === 0 && value.unavailableDates.length === 0) return 'UNRESTRICTED';
  return 'RESTRICTED';
}

export function workloadState(value: UserAvailability | null | undefined): WorkloadState {
  if (value == null) return 'UNSPECIFIED';
  return value.workload.status;
}

export function validateUserAvailability(value: UserAvailability | null | undefined): AvailabilityIssue[] {
  if (value == null) return [];
  const issues: AvailabilityIssue[] = [];
  if (!Array.isArray(value.unavailableWeekdays)) {
    issues.push({ path: 'unavailableWeekdays', message: 'Unavailable weekdays must be an array.' });
  } else {
    const seen = new Set<number>();
    value.unavailableWeekdays.forEach((day, index) => {
      if (typeof day !== 'number' || !Number.isInteger(day) || day < 0 || day > 6) {
        issues.push({ path: `unavailableWeekdays.${index}`, message: 'A weekday must be an integer from 0 through 6.' });
      } else if (seen.has(day)) {
        issues.push({ path: `unavailableWeekdays.${index}`, message: 'Each weekday can be blocked only once.' });
      } else seen.add(day);
    });
  }
  if (!Array.isArray(value.unavailableDates)) {
    issues.push({ path: 'unavailableDates', message: 'Unavailable dates must be an array.' });
  } else {
    const seen = new Set<string>();
    value.unavailableDates.forEach((date, index) => {
      if (!isCivilDate(date)) {
        issues.push({ path: `unavailableDates.${index}`, message: 'A blocked date must be a real civil date YYYY-MM-DD.' });
      } else if (seen.has(date)) {
        issues.push({ path: `unavailableDates.${index}`, message: 'Each date can be blocked only once.' });
      } else seen.add(date);
    });
  }
  const workload = value.workload;
  if (!workload || (workload.status !== 'UNSPECIFIED' && workload.status !== 'UNRESTRICTED' && workload.status !== 'LIMITED')) {
    issues.push({ path: 'workload', message: 'Workload must be UNSPECIFIED, UNRESTRICTED, or LIMITED.' });
  } else if (workload.status === 'LIMITED') {
    if (typeof workload.minutes !== 'number' || !Number.isInteger(workload.minutes) || workload.minutes < 0) {
      issues.push({ path: 'workload.minutes', message: 'A daily workload limit must be an integer of at least 0.' });
    }
  }
  return issues;
}

function isCivilDate(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12) return false;
  return day >= 1 && day <= new Date(Date.UTC(year, month, 0)).getUTCDate();
}
