/**
 * Deterministic check of a proposed recovery plan against one progress snapshot.
 *
 * DONE means a self-reported completion row, not a verified achievement.
 * Date checks do not need a start time. dateVerdict ignores TIME_CONFLICT.
 * timeVerdict is that overlap check alone and stays UNKNOWN when a start or
 * duration is missing. The combined verdict still fails on any violation and
 * becomes UNKNOWN when any check, including overlap, is NOT_EVALUATED.
 */

import type { ProgressSnapshot } from './progressSnapshot.js';
import { validateUserAvailability, type UserAvailability } from '../research/availability.js';

export type RecoveryActivity = {
  activityId: string;
  stepId: string;
  date: string;
  durationMinutes?: number | null;
  startMinuteOfDay?: number | null;
};

export type RecoveryPlan = {
  goalId: string;
  activities: RecoveryActivity[];
};

export type RecoveryWorkloadScope = 'all_dates' | 'recovery_dates';

export type RecoveryConstraints = {
  /** Explicit cap supplied by the experiment. Null or omitted cannot be evaluated. */
  dailyWorkloadLimitMinutes?: number | null;
  /** Historical callers default to all dates. Product recovery checks assignment dates. */
  workloadScope?: RecoveryWorkloadScope;
  /** Omitted: this call does not judge availability. Null: the user did not specify it. */
  availability?: UserAvailability | null;
  /** Omitted: completeness is not judged. An empty list is a real empty recovery request. */
  requiredRecovery?: Array<{ stepId: string; missedDate: string }> | null;
};

export type CheckStatus = 'PASS' | 'FAIL' | 'NOT_EVALUATED';

export type VerificationCheck = {
  code:
    | 'PLAN_SHAPE'
    | 'STEP_IDS'
    | 'PRESERVE_DONE'
    | 'NOT_IN_PAST'
    | 'DEADLINE'
    | 'TIME_CONFLICT'
    | 'WORKLOAD'
    | 'SCHEDULE_KNOWN'
    | 'STEP_DURATION'
    | 'AVAILABILITY'
    | 'REQUIRED_RECOVERY';
  status: CheckStatus;
  message: string;
};

export type VerificationViolation = {
  code:
    | 'GOAL_MISMATCH'
    | 'MALFORMED_ACTIVITY'
    | 'MALFORMED_DATE'
    | 'DUPLICATE_ACTIVITY'
    | 'DUPLICATE_OCCURRENCE'
    | 'UNKNOWN_STEP'
    | 'ARCHIVED_STEP'
    | 'DONE_DROPPED'
    | 'PAST_DATE'
    | 'AFTER_DEADLINE'
    | 'NO_FEASIBLE_DATE'
    | 'TIME_CONFLICT'
    | 'TIME_SLOT_OUT_OF_DAY'
    | 'WORKLOAD_EXCEEDED'
    | 'DURATION_MISMATCH'
    | 'UNAVAILABLE_DATE'
    | 'REQUIRED_MISSING'
    | 'REQUIRED_DUPLICATE';
  path: string;
  message: string;
};

export type VerificationResult = {
  verdict: 'PASS' | 'FAIL' | 'UNKNOWN';
  dateVerdict: 'PASS' | 'FAIL' | 'UNKNOWN';
  timeVerdict: 'PASS' | 'FAIL' | 'UNKNOWN';
  progressMeaning: 'self_report_not_verified_achievement';
  checks: VerificationCheck[];
  violations: VerificationViolation[];
  notEvaluated: VerificationCheck[];
};

type WellFormedActivity = {
  index: number;
  activityId: string;
  stepId: string;
  date: string;
  durationMinutes: number | null;
  startMinuteOfDay: number | null;
};

export function verifyRecoveryPlan(
  snapshot: ProgressSnapshot,
  proposedPlan: RecoveryPlan,
  constraints: RecoveryConstraints = {}
): VerificationResult {
  const violations: VerificationViolation[] = [];
  const activities = proposedPlan.activities ?? [];
  const seenIds = new Set<string>();
  const seenOccurrence = new Set<string>();
  const wellFormed: WellFormedActivity[] = [];

  if (proposedPlan.goalId !== snapshot.goal.id) {
    violations.push({
      code: 'GOAL_MISMATCH',
      path: 'goalId',
      message: `Plan goal ${proposedPlan.goalId || '(empty)'} does not match snapshot goal ${snapshot.goal.id}.`,
    });
  }

  activities.forEach((activity, index) => {
    const path = `activities[${index}]`;
    const activityId = typeof activity?.activityId === 'string' ? activity.activityId.trim() : '';
    const stepId = typeof activity?.stepId === 'string' ? activity.stepId.trim() : '';
    const date = typeof activity?.date === 'string' ? activity.date : '';
    if (!activityId || !stepId) {
      violations.push({
        code: 'MALFORMED_ACTIVITY',
        path,
        message: 'Each activity needs a non-empty activityId and stepId.',
      });
      return;
    }
    if (seenIds.has(activityId)) {
      violations.push({
        code: 'DUPLICATE_ACTIVITY',
        path: `${path}.activityId`,
        message: `Activity id ${activityId} is used more than once.`,
      });
      return;
    }
    seenIds.add(activityId);
    if (!isCivilDate(date)) {
      violations.push({
        code: 'MALFORMED_DATE',
        path: `${path}.date`,
        message: `Date ${date || '(empty)'} is not a real YYYY-MM-DD civil date.`,
      });
      return;
    }
    const occurrenceKey = `${stepId}|${date}`;
    if (seenOccurrence.has(occurrenceKey)) {
      violations.push({
        code: 'DUPLICATE_OCCURRENCE',
        path,
        message: `Step ${stepId} is proposed twice on ${date}.`,
      });
      return;
    }
    seenOccurrence.add(occurrenceKey);

    const duration = readOptionalMinutes(activity.durationMinutes);
    const start = readOptionalMinuteOfDay(activity.startMinuteOfDay);
    if (duration === 'invalid' || start === 'invalid') {
      violations.push({
        code: 'MALFORMED_ACTIVITY',
        path,
        message: 'durationMinutes must be a positive integer and startMinuteOfDay must be an integer from 0 through 1439 when provided.',
      });
      return;
    }
    wellFormed.push({
      index,
      activityId,
      stepId,
      date,
      durationMinutes: duration,
      startMinuteOfDay: start,
    });
  });

  const stepById = new Map(snapshot.steps.map(step => [step.id, step]));
  for (const activity of wellFormed) {
    if (!stepById.has(activity.stepId)) {
      violations.push({
        code: 'UNKNOWN_STEP',
        path: `activities[${activity.index}].stepId`,
        message: `Step ${activity.stepId} is not on this goal.`,
      });
      continue;
    }
    if (stepById.get(activity.stepId)?.lifecycle === 'archived' && !isPreservedDone(snapshot, activity.stepId, activity.date)) {
      violations.push({
        code: 'ARCHIVED_STEP',
        path: `activities[${activity.index}].stepId`,
        message: `Step ${activity.stepId} is archived. A new recovery activity cannot use it.`,
      });
    }
  }

  const doneByStep = new Map<string, string[]>();
  for (const occurrence of snapshot.occurrences) {
    if (occurrence.status !== 'DONE') continue;
    const dates = doneByStep.get(occurrence.stepId) ?? [];
    dates.push(occurrence.date);
    doneByStep.set(occurrence.stepId, dates);
  }
  const plannedByStep = new Map<string, Set<string>>();
  for (const activity of wellFormed) {
    if (!stepById.has(activity.stepId)) continue;
    const dates = plannedByStep.get(activity.stepId) ?? new Set<string>();
    dates.add(activity.date);
    plannedByStep.set(activity.stepId, dates);
  }
  for (const [stepId, doneDates] of doneByStep) {
    const planned = plannedByStep.get(stepId);
    if (!planned) continue;
    for (const date of doneDates) {
      if (!planned.has(date)) {
        violations.push({
          code: 'DONE_DROPPED',
          path: `steps/${stepId}/dates/${date}`,
          message: `The self-reported completion on ${date} for step ${stepId} is missing from the plan.`,
        });
      }
    }
  }

  for (const activity of wellFormed) {
    if (activity.date < snapshot.asOf && !isPreservedDone(snapshot, activity.stepId, activity.date)) {
      violations.push({
        code: 'PAST_DATE',
        path: `activities[${activity.index}].date`,
        message: `${activity.date} is before ${snapshot.asOf}. Only an already reported DONE occurrence may stay on a past date.`,
      });
    }
  }

  const deadline = snapshot.goal.deadline;
  const deadlineKnown = deadline != null && isCivilDate(deadline);
  if (deadlineKnown && deadline != null && deadline < snapshot.asOf) {
    const addsWork = wellFormed.some(activity => !isPreservedDone(snapshot, activity.stepId, activity.date));
    if (addsWork) {
      violations.push({
        code: 'NO_FEASIBLE_DATE',
        path: 'goal.deadline',
        message: `Deadline ${deadline} is already before ${snapshot.asOf}, so no new activity can be both today-or-later and on or before the deadline.`,
      });
    }
  }
  if (deadlineKnown && deadline != null) {
    for (const activity of wellFormed) {
      if (activity.date > deadline) {
        violations.push({
          code: 'AFTER_DEADLINE',
          path: `activities[${activity.index}].date`,
          message: `${activity.date} is after the goal deadline ${deadline}.`,
        });
      }
    }
  }

  for (const activity of wellFormed) {
    const expected = stepMinutes(stepById.get(activity.stepId)?.taskDurationMinutes);
    if (expected == null || activity.durationMinutes == null || activity.durationMinutes === expected) continue;
    violations.push({
      code: 'DURATION_MISMATCH',
      path: `activities[${activity.index}].durationMinutes`,
      message: `Step ${activity.stepId} is ${expected} minutes. The plan says ${activity.durationMinutes}.`,
    });
  }

  const availability = constraints.availability;
  const availabilityIssues = availability == null ? [] : validateUserAvailability(availability);
  if (availability != null && availabilityIssues.length === 0) {
    for (const activity of wellFormed) {
      if (isPreservedDone(snapshot, activity.stepId, activity.date)) continue;
      if (!dateBlocked(activity.date, availability)) continue;
      violations.push({
        code: 'UNAVAILABLE_DATE',
        path: `activities[${activity.index}].date`,
        message: `${activity.date} is an unavailable weekday or date.`,
      });
    }
  }

  const required = constraints.requiredRecovery;
  const recoveryDates = new Set<string>();
  if (required == null) {
    for (const activity of wellFormed) {
      if (activity.date >= snapshot.asOf && !isPreservedDone(snapshot, activity.stepId, activity.date)) {
        recoveryDates.add(activity.date);
      }
    }
  }
  if (required != null) {
    const seenRequired = new Set<string>();
    const uniqueRequired: Array<{ stepId: string; missedDate: string }> = [];
    required.forEach((item, index) => {
      const stepId = typeof item?.stepId === 'string' ? item.stepId.trim() : '';
      const missedDate = typeof item?.missedDate === 'string' ? item.missedDate : '';
      if (!stepId || !isCivilDate(missedDate)) {
        violations.push({
          code: 'REQUIRED_MISSING',
          path: `requiredRecovery[${index}]`,
          message: 'A required recovery item needs a step id and a real missed date.',
        });
        return;
      }
      const key = `${stepId}|${missedDate}`;
      if (seenRequired.has(key)) {
        violations.push({
          code: 'REQUIRED_DUPLICATE',
          path: `requiredRecovery[${index}]`,
          message: `Required recovery for ${stepId} on ${missedDate} is listed more than once.`,
        });
        return;
      }
      seenRequired.add(key);
      uniqueRequired.push({ stepId, missedDate });
    });
    const candidates = wellFormed
      .filter(activity => activity.date >= snapshot.asOf && !isPreservedDone(snapshot, activity.stepId, activity.date))
      .map(activity => ({ ...activity, used: false }));
    for (const item of uniqueRequired) {
      const match = candidates.find(candidate => !candidate.used && candidate.stepId === item.stepId && candidate.date !== item.missedDate);
      if (!match) {
        violations.push({
          code: 'REQUIRED_MISSING',
          path: `requiredRecovery/${item.stepId}/${item.missedDate}`,
          message: `No recovery activity covers missed ${item.stepId} on ${item.missedDate}.`,
        });
      } else {
        match.used = true;
        recoveryDates.add(match.date);
      }
    }
    for (const candidate of candidates) {
      if (candidate.used || !uniqueRequired.some(item => item.stepId === candidate.stepId)) continue;
      violations.push({
        code: 'REQUIRED_DUPLICATE',
        path: `activities[${candidate.index}]`,
        message: `Extra recovery activity for ${candidate.stepId} on ${candidate.date} does not match a required miss.`,
      });
    }
  }

  const slotsKnown = wellFormed.every(
    activity => activity.durationMinutes != null && activity.startMinuteOfDay != null
  );
  if (slotsKnown) {
    const byDate = new Map<string, WellFormedActivity[]>();
    for (const activity of wellFormed) {
      const group = byDate.get(activity.date) ?? [];
      group.push(activity);
      byDate.set(activity.date, group);
    }
    for (const group of byDate.values()) {
      const ordered = [...group].sort(
        (a, b) => (a.startMinuteOfDay as number) - (b.startMinuteOfDay as number) || a.index - b.index
      );
      for (const activity of ordered) {
        const end = (activity.startMinuteOfDay as number) + (activity.durationMinutes as number);
        if (end > 1440) {
          violations.push({
            code: 'TIME_SLOT_OUT_OF_DAY',
            path: `activities[${activity.index}]`,
            message: `The slot starting at minute ${activity.startMinuteOfDay} runs past the end of ${activity.date}.`,
          });
        }
      }
      for (let i = 1; i < ordered.length; i += 1) {
        const previous = ordered[i - 1];
        const current = ordered[i];
        const previousEnd = (previous.startMinuteOfDay as number) + (previous.durationMinutes as number);
        if ((current.startMinuteOfDay as number) < previousEnd) {
          violations.push({
            code: 'TIME_CONFLICT',
            path: `activities[${current.index}]`,
            message: `${current.stepId} on ${current.date} overlaps ${previous.stepId}.`,
          });
        }
      }
    }
  }

  const limit = resolvedDailyLimit(constraints);
  const unrestricted = limit == null && availabilityIssues.length === 0 && availability?.workload.status === 'UNRESTRICTED';
  let unknownRecoveryLoad = false;
  let overload = false;
  if (limit != null) {
    const loads = new Map<string, { knownMinutes: number; unknownActivities: number }>();
    for (const activity of wellFormed) {
      if (!stepById.has(activity.stepId)) continue;
      addLoad(activity.date, activityMinutes(activity, stepById));
    }
    for (const occurrence of snapshot.occurrences) {
      if (!occupiesWorkload(occurrence.stepId, occurrence.date, occurrence.status, plannedByStep)) continue;
      addLoad(occurrence.date, stepMinutes(stepById.get(occurrence.stepId)?.taskDurationMinutes));
    }
    for (const [date, load] of [...loads].sort(([left], [right]) => left.localeCompare(right))) {
      if (constraints.workloadScope === 'recovery_dates' && !recoveryDates.has(date)) continue;
      // A scheduled or assigned activity requires at least one minute.
      const lowerBound = load.knownMinutes + load.unknownActivities;
      if (lowerBound > limit) {
        overload = true;
        violations.push({
          code: 'WORKLOAD_EXCEEDED',
          path: `dates/${date}`,
          message: `${date} requires at least ${lowerBound} minutes, above the explicit daily limit of ${limit}.`,
        });
      }
      if (load.unknownActivities > 0 && recoveryDates.has(date)) unknownRecoveryLoad = true;
    }

    function addLoad(date: string, minutes: number | null) {
      const load = loads.get(date) ?? { knownMinutes: 0, unknownActivities: 0 };
      if (minutes == null) load.unknownActivities += 1;
      else load.knownMinutes += minutes;
      loads.set(date, load);
    }
  }

  const referenced = new Set(wellFormed.map(activity => activity.stepId));
  const scheduleSteps = required === undefined ? snapshot.steps.filter(step => referenced.has(step.id)) : snapshot.steps;
  const ambiguous = scheduleSteps.filter(step => step.occurrenceStatus !== 'scheduled').map(step => step.id);
  const durationMismatch = violations.some(item => item.code === 'DURATION_MISMATCH');
  const stepDurationCheck: VerificationCheck | null = durationMismatch
    ? { code: 'STEP_DURATION', status: 'FAIL', message: 'An activity duration does not match the step duration.' }
    : wellFormed.some(activity => stepMinutes(stepById.get(activity.stepId)?.taskDurationMinutes) != null)
      ? { code: 'STEP_DURATION', status: 'PASS', message: 'Activities with confirmed step durations use those durations.' }
      : null;
  const availabilityCheck: VerificationCheck | null =
    availability === undefined
      ? null
      : availability === null
        ? { code: 'AVAILABILITY', status: 'NOT_EVALUATED', message: 'Availability was not specified.' }
        : availabilityIssues.length > 0
          ? { code: 'AVAILABILITY', status: 'NOT_EVALUATED', message: 'Availability is not a valid explicit statement.' }
          : {
              code: 'AVAILABILITY',
              status: violations.some(item => item.code === 'UNAVAILABLE_DATE') ? 'FAIL' : 'PASS',
              message: violations.some(item => item.code === 'UNAVAILABLE_DATE')
                ? 'A new activity falls on an unavailable weekday or date.'
                : availability.unavailableWeekdays.length === 0 && availability.unavailableDates.length === 0
                  ? 'Availability explicitly blocks no weekday or date.'
                  : 'New activities avoid the unavailable weekdays and dates.',
            };
  const requiredCheck: VerificationCheck | null =
    required === undefined
      ? null
      : required === null
        ? { code: 'REQUIRED_RECOVERY', status: 'NOT_EVALUATED', message: 'Required recovery was not specified.' }
        : {
            code: 'REQUIRED_RECOVERY',
            status: violations.some(item => item.code === 'REQUIRED_MISSING' || item.code === 'REQUIRED_DUPLICATE') ? 'FAIL' : 'PASS',
            message: violations.some(item => item.code === 'REQUIRED_MISSING')
              ? 'A required missed occurrence has no recovery activity.'
              : violations.some(item => item.code === 'REQUIRED_DUPLICATE')
                ? 'Required recovery contains a duplicate or an extra activity.'
                : required.length === 0
                  ? 'No recovery activity is required.'
                  : 'Each required miss has one recovery activity.',
          };

  const shapeFailed = violations.some(item =>
    item.code === 'GOAL_MISMATCH' ||
    item.code === 'MALFORMED_ACTIVITY' ||
    item.code === 'MALFORMED_DATE' ||
    item.code === 'DUPLICATE_ACTIVITY' ||
    item.code === 'DUPLICATE_OCCURRENCE'
  );
  const checks: VerificationCheck[] = [
    {
      code: 'PLAN_SHAPE',
      status: shapeFailed ? 'FAIL' : 'PASS',
      message: shapeFailed ? 'The plan has a malformed, duplicate, or mismatched entry.' : 'Activity ids, dates, and the goal id are well formed.',
    },
    {
      code: 'STEP_IDS',
      status: violations.some(item => item.code === 'UNKNOWN_STEP' || item.code === 'ARCHIVED_STEP') ? 'FAIL' : 'PASS',
      message: violations.some(item => item.code === 'ARCHIVED_STEP')
        ? 'The plan schedules a new activity on an archived step.'
        : violations.some(item => item.code === 'UNKNOWN_STEP')
          ? 'The plan names a step that is not on this goal.'
          : 'Every proposed step id belongs to this goal.',
    },
    {
      code: 'PRESERVE_DONE',
      status: violations.some(item => item.code === 'DONE_DROPPED') ? 'FAIL' : 'PASS',
      message: violations.some(item => item.code === 'DONE_DROPPED')
        ? 'A step the plan edits is missing a previously reported DONE date.'
        : 'Reported DONE dates for edited steps are still present. Untouched steps are left as recorded.',
    },
    {
      code: 'NOT_IN_PAST',
      status: violations.some(item => item.code === 'PAST_DATE') ? 'FAIL' : 'PASS',
      message: violations.some(item => item.code === 'PAST_DATE')
        ? 'A new activity is dated before asOf.'
        : 'New activities are on asOf or later. Past dates appear only as preserved DONE reports.',
    },
    deadlineKnown
      ? {
          code: 'DEADLINE',
          status: violations.some(item => item.code === 'AFTER_DEADLINE' || item.code === 'NO_FEASIBLE_DATE') ? 'FAIL' : 'PASS',
          message: violations.some(item => item.code === 'AFTER_DEADLINE' || item.code === 'NO_FEASIBLE_DATE')
            ? 'An activity falls outside the goal deadline, or the deadline leaves no feasible date.'
            : `Every activity is on or before ${deadline}.`,
        }
      : {
          code: 'DEADLINE',
          status: 'NOT_EVALUATED',
          message: 'This goal has no deadline, so the deadline check cannot be completed.',
        },
    wellFormed.length === 0
      ? {
          code: 'TIME_CONFLICT',
          status: 'PASS',
          message: 'The plan has no activities, so there is no time overlap.',
        }
      : slotsKnown
        ? {
            code: 'TIME_CONFLICT',
            status: violations.some(item => item.code === 'TIME_CONFLICT' || item.code === 'TIME_SLOT_OUT_OF_DAY') ? 'FAIL' : 'PASS',
            message: violations.some(item => item.code === 'TIME_CONFLICT' || item.code === 'TIME_SLOT_OUT_OF_DAY')
              ? 'Two activities overlap, or a slot runs past the end of the day.'
              : 'Explicit time slots do not overlap.',
          }
        : {
            code: 'TIME_CONFLICT',
            status: 'NOT_EVALUATED',
            message: 'A startMinuteOfDay or durationMinutes is missing, so overlap is not judged. Date checks stay separate.',
          },
    {
      code: 'WORKLOAD',
      status: overload ? 'FAIL' : unknownRecoveryLoad || (limit == null && !unrestricted) ? 'NOT_EVALUATED' : 'PASS',
      message: overload
        ? 'A date exceeds the explicit daily minute limit.'
        : unknownRecoveryLoad
          ? 'An activity on a recovery date has no durationMinutes to verify.'
          : unrestricted
            ? 'The user explicitly specified unrestricted workload.'
            : limit == null
              ? 'No explicit non-negative integer dailyWorkloadLimitMinutes was supplied.'
              : `Recovery dates are within ${limit} minutes, with no proven overload elsewhere.`,
    },
    ambiguous.length > 0
      ? {
          code: 'SCHEDULE_KNOWN',
          status: 'NOT_EVALUATED',
          message: `These steps have no definite schedule: ${ambiguous.join(', ')}.`,
        }
      : {
          code: 'SCHEDULE_KNOWN',
          status: 'PASS',
          message: required === undefined
            ? 'Every referenced step has a definite schedule, or the plan references none.'
            : 'Every step on the goal has a definite schedule.',
        },
    ...[stepDurationCheck, availabilityCheck, requiredCheck].filter((check): check is VerificationCheck => check != null),
  ];

  const notEvaluated = checks.filter(check => check.status === 'NOT_EVALUATED');
  const failed = checks.some(check => check.status === 'FAIL') || violations.length > 0;
  const verdict = failed ? 'FAIL' : notEvaluated.length > 0 ? 'UNKNOWN' : 'PASS';
  const dateViolations = violations.filter(item => item.code !== 'TIME_CONFLICT' && item.code !== 'TIME_SLOT_OUT_OF_DAY');
  const timeViolations = violations.filter(item => item.code === 'TIME_CONFLICT' || item.code === 'TIME_SLOT_OUT_OF_DAY');
  const dateVerdict = rollup(checks.filter(check => check.code !== 'TIME_CONFLICT'), dateViolations);
  const timeVerdict = rollup(checks.filter(check => check.code === 'TIME_CONFLICT'), timeViolations);

  return {
    verdict,
    dateVerdict,
    timeVerdict,
    progressMeaning: 'self_report_not_verified_achievement',
    checks,
    violations,
    notEvaluated,
  };
}

function rollup(checks: VerificationCheck[], violations: VerificationViolation[]): 'PASS' | 'FAIL' | 'UNKNOWN' {
  if (checks.some(check => check.status === 'FAIL') || violations.length > 0) return 'FAIL';
  if (checks.some(check => check.status === 'NOT_EVALUATED')) return 'UNKNOWN';
  return 'PASS';
}

function resolvedDailyLimit(constraints: RecoveryConstraints): number | null {
  const stated = nonNegativeInt(constraints.dailyWorkloadLimitMinutes);
  const workload = constraints.availability?.workload;
  if (workload?.status !== 'LIMITED') return stated;
  const cap = nonNegativeInt(workload.minutes);
  if (stated == null) return cap;
  if (cap == null) return stated;
  return Math.min(stated, cap);
}

function nonNegativeInt(value: number | null | undefined): number | null {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0) return null;
  return value;
}

function stepMinutes(value: number | null | undefined): number | null {
  if (typeof value !== 'number' || !Number.isInteger(value) || value <= 0) return null;
  return value;
}

function activityMinutes(
  activity: WellFormedActivity,
  stepById: Map<string, ProgressSnapshot['steps'][number]>
): number | null {
  return stepMinutes(stepById.get(activity.stepId)?.taskDurationMinutes) ?? activity.durationMinutes;
}

function occupiesWorkload(
  stepId: string,
  date: string,
  status: string,
  plannedByStep: Map<string, Set<string>>
): boolean {
  if (status !== 'DONE' && status !== 'TODO' && status !== 'FUTURE') return false;
  if (plannedByStep.get(stepId)?.has(date)) return false;
  return status === 'DONE' || !plannedByStep.has(stepId);
}

function dateBlocked(date: string, availability: UserAvailability): boolean {
  if (availability.unavailableDates.includes(date)) return true;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!match) return false;
  const weekday = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]))).getUTCDay();
  return availability.unavailableWeekdays.includes(weekday);
}

function isPreservedDone(snapshot: ProgressSnapshot, stepId: string, date: string): boolean {
  return snapshot.occurrences.some(
    occurrence => occurrence.stepId === stepId && occurrence.date === date && occurrence.status === 'DONE'
  );
}

function readOptionalMinutes(value: number | null | undefined): number | null | 'invalid' {
  if (value == null) return null;
  if (typeof value !== 'number' || !Number.isInteger(value) || value <= 0) return 'invalid';
  return value;
}

function readOptionalMinuteOfDay(value: number | null | undefined): number | null | 'invalid' {
  if (value == null) return null;
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0 || value > 1439) return 'invalid';
  return value;
}

function isCivilDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12) return false;
  return day >= 1 && day <= new Date(Date.UTC(year, month, 0)).getUTCDate();
}
