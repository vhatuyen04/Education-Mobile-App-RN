import type { RecoveryCandidate, RecoveryContext, RecoveryLimits, RecoveryMove, RecoveryPlans, RecoveryWorkload } from '../api/auth';
import { realCivilDate } from './recurrence';
import { formatStepDate, schedulePhrase } from './stepLifecycle';

export type AvailabilityMode = 'UNRESTRICTED' | 'RESTRICTED';
export type WorkloadMode = 'UNRESTRICTED' | 'LIMITED';

export function recoveryDateRange(context: RecoveryContext) {
  const { asOf: start, goal, window } = context.snapshot;
  const horizonEnd = window?.horizonEnd ?? new Date(
    Date.parse(start + 'T00:00:00Z') + ((context.scope.planningHorizonDays ?? 366) - 1) * 86_400_000,
  ).toISOString().slice(0, 10);
  return { start, deadline: goal.deadline && goal.deadline < horizonEnd ? goal.deadline : horizonEnd };
}

export function recoveryLimits(mode: AvailabilityMode, weekdays: number[], dates: string[], status: WorkloadMode, minutes: string): RecoveryLimits {
  const count = Number(minutes);
  if (status === 'LIMITED' && (!/^\d+$/.test(minutes.trim()) || count > 1440)) {
    throw new Error('Enter a daily limit from 0 to 1440 minutes.');
  }
  const workload: RecoveryWorkload = status === 'LIMITED' ? { status, minutes: count } : { status };
  const unavailableDates = mode === 'RESTRICTED' ? [...new Set(dates)].sort() : [];
  if (unavailableDates.some(date => realCivilDate(date) !== date) || unavailableDates.length > 366) {
    throw new Error('Choose up to 366 valid unavailable dates.');
  }
  if (mode === 'RESTRICTED' && !weekdays.length && !unavailableDates.length) {
    throw new Error('Choose an unavailable weekday or date, or select All dates available.');
  }
  return {
    availability: {
      unavailableWeekdays: mode === 'RESTRICTED' ? weekdays : [],
      unavailableDates,
      workload,
    },
  };
}

export function recoveryChoices(result: RecoveryPlans) {
  const selected = result.selected ?? result.eligible;
  const key = ({ stepId, missedDate }: RecoveryContext['eligible'][number]) => JSON.stringify([stepId, missedDate]);
  const required = new Set(selected.map(key));
  const validScope = (candidate: RecoveryCandidate) => candidate.moves.length > 0 &&
    new Set(candidate.moves.map(key)).size === candidate.moves.length &&
    candidate.moves.every(move => required.has(key(move))) && candidate.verification.violationCodes.length === 0;
  const partial = result.outcome === 'VERIFIED_PARTIAL_WINDOW_RECOVERY' && result.fullRecoveryInfeasible;
  return {
    verified: result.candidates.filter(candidate => validScope(candidate) && candidate.verification.dateVerdict === 'PASS' &&
      (partial ? candidate.moves.length < selected.length : candidate.moves.length === selected.length) &&
      candidate.verification.verifiedCoverage.required === candidate.moves.length &&
      candidate.verification.verifiedCoverage.covered === candidate.moves.length),
    provisional: result.provisional.filter(candidate => validScope(candidate) && candidate.moves.length === selected.length &&
      candidate.verification.dateVerdict === 'UNKNOWN' &&
      candidate.verification.rawCoverage.covered === selected.length),
  };
}

export function recoveryPlanSteps(result: RecoveryPlans, candidate: RecoveryCandidate) {
  const moved = new Map(candidate.moves.map(move => [JSON.stringify([move.stepId, move.missedDate]), move]));
  const excluded = new Map(result.partialSearch?.excluded.map(item => [JSON.stringify([item.stepId, item.missedDate]), item.reasons]));
  const shortfalls = new Map(result.dateShortfalls?.map(row => [row.stepId, row.availableDates]));
  const groups = new Map<string, {
    stepId: string;
    moves: RecoveryMove[];
    remaining: Array<{ date: string; reasons: string[] }>;
    availableDates?: number;
  }>();
  const requested = [...(result.selected ?? result.eligible)].sort((a, b) => a.missedDate.localeCompare(b.missedDate));
  for (const { stepId, missedDate } of requested) {
    const key = JSON.stringify([stepId, missedDate]);
    const group = groups.get(stepId) ?? { stepId, moves: [], remaining: [], availableDates: shortfalls.get(stepId) };
    const assignment = moved.get(key);
    if (assignment) group.moves.push(assignment);
    else group.remaining.push({ date: missedDate, reasons: diagnosticMessages(excluded.get(key) ?? [], missedDateReasons) });
    groups.set(stepId, group);
  }
  return [...groups.values()].map(group => ({
    ...group, moves: group.moves.sort((a, b) => a.recoveryDate.localeCompare(b.recoveryDate) || a.missedDate.localeCompare(b.missedDate)),
  }));
}

export function recoveryStepGroups(context: RecoveryContext) {
  const steps = new Map(context.snapshot.steps.map(step => [step.id, step]));
  const missesByStep = new Map<string, number>();
  for (const { stepId } of context.eligible) missesByStep.set(stepId, (missesByStep.get(stepId) ?? 0) + 1);
  return [...missesByStep].map(([stepId, count]) => {
    const step = steps.get(stepId);
    const schedule = step?.schedule;
    const recurrence = schedule?.type === 'repeat' ? schedulePhrase(schedule)
      : schedule?.type === 'custom' ? schedulePhrase({ repeat: 'custom', customDates: schedule.dates })
      : schedule?.type === 'once' ? schedulePhrase({ dueAt: schedule.due }) : 'Schedule unknown';
    return { stepId, count, text: step?.text ?? 'Step', recurrence, duration: step?.taskDurationMinutes ?? null };
  });
}

export function recoverySelection(groups: ReturnType<typeof recoveryStepGroups>, checked: ReadonlySet<string>, max: number) {
  const steps = groups.filter(step => checked.has(step.stepId));
  const count = steps.reduce((total, step) => total + step.count, 0);
  const duration = count && steps.every(step => step.duration != null)
    ? steps.reduce((total, step) => total + step.count * (step.duration ?? 0), 0)
    : null;
  const error = count === 0 ? 'Select at least one step to generate a plan.'
    : count > max ? `A plan can include up to ${max} activities. Uncheck some steps to continue.`
    : null;
  return { count, duration, error };
}

function recoveryOutcomeMessage(result: RecoveryPlans) {
  switch (result.outcome) {
    case 'SEARCH_FAILED':
      return result.ruleReasons?.includes('date_span_exceeds_supported_bound')
        ? 'The deadline is beyond the supported planning window.'
        : 'The search reached its limit before finding a verified plan. Try fewer steps or adjust the constraints.';
    case 'NO_ELIGIBLE_MISSES':
      return 'There are no steps available for recovery.';
    default:
      return 'No plan could be verified for this selection. Generate again to try another schedule.';
  }
}

type StepFailure = {
  stepId: string;
  name: string;
  requiredDates?: number;
  availableDates?: number;
  details: string[];
};

const infeasibleDetails: Record<string, string> = {
  step_exceeds_available_days: 'At least one selected step has too few free dates through the deadline. Deselect a step or review availability.',
  existing_workload: 'Existing activities already exceed the daily time limit. Review the limit or the existing schedule.',
  preserved_workload: 'Activities that must stay on their original dates exceed the daily time limit. Review the limit or existing schedule.',
  duration_exceeds_daily_limit: 'A selected activity takes longer than the daily time limit. Review the limit or deselect that step.',
  duration_exceeds_day: 'A selected activity is too long to fit within a single day. Deselect that step to continue.',
  no_feasible_date: 'There are no recovery dates before or on the deadline. Review the goal deadline.',
  workload_capacity: 'The selected activities and existing schedule together exceed the available time. Review the daily time limit, open more dates, or reduce the selection.',
  full_recovery_exceeds_capacity: 'The selected activities cannot all fit together under these constraints. Review availability and the daily time limit, or reduce the selection.',
  no_assignment: 'No arrangement of the selected activities satisfies the date and workload constraints. Review the schedule and limits, or reduce the selection.',
};
const missedDateReasons: Record<string, string> = {
  step_exceeds_available_days: 'This step has no free recovery dates.',
  duration_exceeds_daily_limit: 'This activity exceeds the daily time limit.',
  duration_exceeds_day: 'This activity cannot fit within one day.',
  existing_workload: 'Existing activities exceed the daily time limit.',
  no_feasible_date: 'There are no recovery dates through the deadline.',
  workload_capacity: 'This activity does not fit within the available time.',
  no_assignment: 'This activity could not be placed within the verified constraints.',
};
const scheduleDetails: Record<string, string> = {
  conflicting_due_and_repeat: 'The step has both a one-time due date and a repeat schedule. Review its schedule.',
  custom_dates_invalid: 'The custom schedule needs valid dates.',
  invalid_due_date: 'The step’s due date is invalid.',
  monthly_missing_day: 'The monthly schedule needs a day of the month.',
  once_missing_due_date: 'The one-time step needs a due date.',
  unknown_repeat: 'The repeat schedule could not be recognized.',
  weekly_missing_weekday: 'The weekly schedule needs a weekday.',
  yearly_impossible_date: 'The yearly schedule needs a valid date.',
  yearly_missing_month_or_day: 'The yearly schedule needs a month and day.',
};

function dailyTimeLimit(result: RecoveryPlans) {
  const workload = result.limits?.availability?.workload;
  return Math.min(result.limits?.dailyWorkloadLimitMinutes ?? Infinity,
    workload?.status === 'LIMITED' ? workload.minutes : Infinity);
}

function recoveryStepFailures(result: RecoveryPlans, checks: string[], limit: number) {
  const steps = new Map(result.snapshot.steps.map(step => [step.id, step]));
  const requiredByStep = new Map<string, number>();
  for (const { stepId } of result.selected ?? result.eligible) {
    requiredByStep.set(stepId, (requiredByStep.get(stepId) ?? 0) + 1);
  }
  const failures = new Map<string, StepFailure>();
  function add(stepId: string, detail: string) {
    let failure = failures.get(stepId);
    if (!failure) {
      failure = { stepId, name: steps.get(stepId)?.text || 'Step', requiredDates: requiredByStep.get(stepId), details: [] };
      failures.set(stepId, failure);
    }
    failure.details.push(detail);
    return failure;
  }

  if (result.outcome === 'INFEASIBLE' || result.fullRecoveryInfeasible) {
    const deadline = result.snapshot.goal.deadline;
    const deadlineLabel = deadline ? formatStepDate(deadline) : 'the deadline';
    for (const { stepId, requiredDates, availableDates } of result.dateShortfalls ?? []) {
      const failure = add(stepId, `Too few dates are available through ${deadlineLabel}. Each step can occur once per day. Review availability or deselect this step.`);
      failure.requiredDates = requiredDates;
      failure.availableDates = availableDates;
    }
    if (checks.includes('duration_exceeds_daily_limit')) {
      for (const stepId of requiredByStep.keys()) {
        const minutes = steps.get(stepId)?.taskDurationMinutes;
        if (minutes != null && minutes > limit) {
          add(stepId, `Each activity takes ${minutes} minutes. The daily limit is ${limit} minutes. Review the limit or deselect this step.`);
        }
      }
    }
  } else {
    if (checks.includes('ambiguous_schedule') || checks.includes('SCHEDULE_KNOWN')) {
      for (const step of steps.values()) {
        if (step.occurrenceStatus === 'ambiguous') {
          add(step.id, (step.ambiguity && scheduleDetails[step.ambiguity]) || 'The schedule is unclear. Review its recurrence or dates.');
        }
        if (step.occurrenceStatus === 'unscheduled') {
          add(step.id, step.lifecycle === 'archived'
            ? 'This archived step has no schedule to verify.'
            : 'This step has no schedule to verify. Review its recurrence or dates.');
        }
      }
    }
    const proposalsWithUnknownWorkload = Number.isFinite(limit)
      ? result.provisional.filter(candidate => candidate.verification.notEvaluated.includes('WORKLOAD')) : [];
    const missingSelected = new Set(checks.includes('missing_activity_duration') ? requiredByStep.keys() : []);
    const proposalDates = new Set<string>();
    for (const candidate of proposalsWithUnknownWorkload) {
      for (const move of candidate.moves) {
        missingSelected.add(move.stepId);
        proposalDates.add(move.recoveryDate);
      }
    }
    const missingScheduled = new Set<string>();
    const availability = result.limits?.availability;
    const deadline = result.snapshot.goal.deadline;
    for (const { stepId, date, status } of result.snapshot.occurrences ?? []) {
      if (status === 'MISSED' || steps.get(stepId)?.taskDurationMinutes !== null) continue;
      const inOpenWindow = checks.includes('unknown_existing_workload') && deadline != null &&
        date >= result.snapshot.asOf && date <= deadline &&
        !availability?.unavailableDates.includes(date) &&
        !availability?.unavailableWeekdays.includes(new Date(date + 'T00:00:00Z').getUTCDay());
      if (proposalDates.has(date) || inOpenWindow) missingScheduled.add(stepId);
    }
    for (const stepId of missingSelected) {
      if (steps.get(stepId)?.taskDurationMinutes === null) add(stepId, 'The selected activity has an unknown duration.');
    }
    for (const stepId of missingScheduled) {
      add(stepId, 'An existing activity within the recovery window has an unknown duration.');
    }
  }
  return [...failures.values()];
}

const missingDeadline = 'The goal needs a deadline.';
const missingAvailability = 'The available dates could not be verified. Review the availability settings.';
const missingSchedule = 'Some steps have no definite schedule.';
const unknownDurationGuidance = 'A daily time limit cannot be verified when relevant activity durations are unknown. If a daily limit is optional, select "No limit" and generate again. The remaining constraints still apply.';
const verificationDetails: Record<string, string> = {
  missing_deadline: missingDeadline, DEADLINE: missingDeadline, GOAL_DEADLINE: missingDeadline,
  unspecified_availability: missingAvailability, invalid_availability: missingAvailability, AVAILABILITY: missingAvailability,
  ambiguous_schedule: missingSchedule, SCHEDULE_KNOWN: missingSchedule,
  missing_daily_workload_limit: 'Choose a daily time limit or select No limit.',
  WORKLOAD: 'Daily workload could not be verified.',
};
const executionDetails: Record<string, string> = {
  provider_error: 'A recovery service request failed. Try again.',
  invalid_response: 'The recovery service returned an invalid response. Try again.',
  tool_error: 'A recovery check could not be completed. Try again.',
};
const rejectionDetails: Record<string, string> = {
  SAME_STEP_DATE_OCCUPIED: 'A generated schedule was invalid because it would place the same step twice on one date.',
  DUPLICATE_OCCURRENCE: 'A generated schedule was invalid because it would place the same step twice on one date.',
  UNAVAILABLE_DATE: 'A proposal used an unavailable date or weekday.',
  AFTER_DEADLINE: 'A proposal placed activities after the goal deadline.',
  NO_FEASIBLE_DATE: 'A proposal had no date within the allowed recovery window.',
  OUTSIDE_PLANNING_HORIZON: 'A proposal used a date beyond the supported planning window.',
  PAST_DATE: 'A proposal used a date that has already passed.',
  WORKLOAD_EXCEEDED: 'A proposal exceeded the daily time limit after existing activities were counted.',
};

function diagnosticMessages(codes: string[], details: Record<string, string>) {
  return [...new Set(codes.flatMap(code => details[code] ? [details[code]] : []))];
}

export function recoveryResultSummary(result: RecoveryPlans, hasVerifiedPlan: boolean): {
  label: 'FULL RECOVERY' | 'PARTIAL RECOVERY' | 'INFEASIBLE' | 'SEARCH FAILED';
  messages: string[];
  stepFailures?: StepFailure[];
  rejectedProposalDetails?: string[];
} {
  if (hasVerifiedPlan && !result.fullRecoveryInfeasible && result.outcome !== 'INFEASIBLE') {
    return { label: 'FULL RECOVERY', messages: [] };
  }

  const checks = [
    ...(result.ruleReasons ?? []),
    ...(result.diagnostics?.flatMap(row => row.notEvaluated) ?? []),
    ...result.provisional.flatMap(candidate => candidate.verification.notEvaluated),
  ];
  const limit = dailyTimeLimit(result);
  const stepFailures = recoveryStepFailures(result, checks, limit);
  const affectedSteps = stepFailures.length ? { stepFailures } : {};
  if (result.outcome === 'INFEASIBLE' || result.fullRecoveryInfeasible) {
    const reasons = (result.ruleReasons ?? []).filter(reason =>
      reason !== 'step_exceeds_available_days' || !result.dateShortfalls?.length);
    const messages = diagnosticMessages(reasons, infeasibleDetails);
    if (!messages.length && !stepFailures.length) messages.push('The selected activities cannot all fit within the schedule. Review the selection and constraints.');
    if (result.fullRecoveryInfeasible) {
      messages.unshift('Full recovery is infeasible under the current constraints.');
      if (hasVerifiedPlan) {
        messages.push('Plans are ranked by the best verified coverage found within the search budget.');
        return { label: 'PARTIAL RECOVERY', messages, ...affectedSteps };
      }
      if (result.outcome !== 'INFEASIBLE') {
        messages.push('The search ended without a verified partial plan. Try adjusting the selection or constraints.');
        return { label: 'SEARCH FAILED', messages, ...affectedSteps };
      }
      messages.push('No selected occurrence can be recovered under these constraints.');
    }
    return { label: 'INFEASIBLE', messages, ...affectedSteps };
  }

  const hasUnknownDuration = checks.includes('missing_activity_duration') || checks.includes('unknown_existing_workload') ||
    (Number.isFinite(limit) && checks.includes('WORKLOAD'));
  const messages = diagnosticMessages(hasUnknownDuration ? checks.filter(code => code !== 'WORKLOAD') : checks, verificationDetails);
  if (hasUnknownDuration) messages.push(unknownDurationGuidance);
  if (result.outcome === 'INSUFFICIENT_INFORMATION' && !messages.length && !stepFailures.length) {
    messages.push('More information is needed to verify a recovery plan. Check the deadline, schedule, and activity durations.');
  }
  for (const { status } of result.diagnostics ?? []) {
    const detail = executionDetails[status];
    if (detail && !messages.includes(detail)) messages.push(detail);
  }
  if (result.outcome === 'SEARCH_FAILED' || result.outcome === 'NO_ELIGIBLE_MISSES' || (!messages.length && !stepFailures.length)) {
    messages.unshift(recoveryOutcomeMessage(result));
  }
  const rejectedCodes = result.diagnostics?.flatMap(row => row.verdict === 'FAIL' ? row.violationCodes ?? [] : []) ?? [];
  const rejectedProposalDetails = diagnosticMessages(rejectedCodes, rejectionDetails);
  return { label: 'SEARCH FAILED', messages, ...affectedSteps,
    ...(rejectedProposalDetails.length ? { rejectedProposalDetails } : {}) };
}

export function recoveryDays(moves: RecoveryMove[]) {
  const byDay = new Map<string, RecoveryMove[]>();
  for (const move of moves) {
    const day = byDay.get(move.recoveryDate) ?? [];
    day.push(move);
    byDay.set(move.recoveryDate, day);
  }
  return [...byDay].sort(([a], [b]) => a.localeCompare(b));
}

export function recoveryWasApplied(expected: RecoveryMove[], current: RecoveryMove[]) {
  return expected.length > 0 && expected.every(move => current.some(row => row.stepId === move.stepId &&
    row.missedDate === move.missedDate && row.recoveryDate === move.recoveryDate));
}
