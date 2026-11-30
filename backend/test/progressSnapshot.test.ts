import assert from 'node:assert/strict';
import test from 'node:test';

import {
  RECURRENCE_POLICY_VERSION,
  buildProgressSnapshot,
  type ProgressSnapshotCompletion,
  type ProgressSnapshotGoal,
  type ProgressSnapshotStep,
} from '../src/goals/progressSnapshot.ts';
import { countRepeatOccurrencesBetween, isStepScheduledOnCivilDay, isStepScheduledOnDay } from '../src/goals/recurrenceSchedule.ts';

function goal(partial: Partial<ProgressSnapshotGoal> = {}): ProgressSnapshotGoal {
  return {
    id: 'goal-1',
    title: 'Practice guitar',
    createdAt: '2026-11-17',
    deadline: '2026-11-28',
    completed: false,
    failedAt: null,
    ...partial,
  };
}

function step(partial: Partial<ProgressSnapshotStep> & Pick<ProgressSnapshotStep, 'id'>): ProgressSnapshotStep {
  return {
    order: 0,
    text: partial.id,
    description: null,
    dueAt: null,
    repeat: null,
    repeatDay: null,
    repeatMonth: null,
    ...partial,
  };
}

function snapshot(args: {
  goal?: ProgressSnapshotGoal;
  steps?: ProgressSnapshotStep[];
  completions?: ProgressSnapshotCompletion[];
  asOf?: string;
  futureHorizonDays?: number;
  pastHorizonDays?: number;
}) {
  return buildProgressSnapshot({
    goal: args.goal ?? goal(),
    steps: args.steps ?? [],
    completions: args.completions ?? [],
    asOf: args.asOf ?? '2026-11-21',
    futureHorizonDays: args.futureHorizonDays,
    pastHorizonDays: args.pastHorizonDays,
  });
}

function civilRange(from: string, to: string): string[] {
  const dates: string[] = [];
  const cursor = new Date(`${from}T00:00:00.000Z`);
  const end = new Date(`${to}T00:00:00.000Z`);
  while (cursor.getTime() <= end.getTime()) {
    dates.push(cursor.toISOString().slice(0, 10));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return dates;
}

function assertMatchesStepCalendar(step: ProgressSnapshotStep, from: string, to: string, rows: { stepId: string; date: string }[]) {
  const emitted = rows.filter(row => row.stepId === step.id).map(row => row.date);
  const expected = civilRange(from, to).filter(date => isStepScheduledOnCivilDay(step, date));
  assert.deepEqual(emitted, expected);
}

function statusOn(stepId: string, date: string, rows: { stepId: string; date: string; status: string }[]) {
  return rows.find(row => row.stepId === stepId && row.date === date)?.status;
}

test('one-time step is missed, todo, or future relative to asOf', () => {
  const result = snapshot({
    goal: goal({ createdAt: '2026-11-01', deadline: '2026-11-30' }),
    steps: [
      step({ id: 'before', order: 0, text: 'Before', dueAt: '2026-11-20' }),
      step({ id: 'today', order: 1, text: 'Today', dueAt: '2026-11-21' }),
      step({ id: 'after', order: 2, text: 'After', dueAt: '2026-11-22' }),
    ],
  });

  assert.equal(statusOn('before', '2026-11-20', result.occurrences), 'MISSED');
  assert.equal(statusOn('today', '2026-11-21', result.occurrences), 'TODO');
  assert.equal(statusOn('after', '2026-11-22', result.occurrences), 'FUTURE');
  assert.equal(result.occurrences.filter(row => row.stepId === 'before').length, 1);
});

test('daily step keeps done, missed, and todo on different dates', () => {
  const result = snapshot({
    steps: [step({ id: 'scales', text: 'Play scales', repeat: 'daily' })],
    completions: [{ stepId: 'scales', date: '2026-11-19' }],
  });

  assert.equal(statusOn('scales', '2026-11-19', result.occurrences), 'DONE');
  assert.equal(statusOn('scales', '2026-11-20', result.occurrences), 'MISSED');
  assert.equal(statusOn('scales', '2026-11-21', result.occurrences), 'TODO');
  assert.equal(result.occurrences.find(row => row.date === '2026-11-19')?.evidence, 'self_report');
});

test('completing one recurring date leaves the other dates open', () => {
  const result = snapshot({
    steps: [step({ id: 'scales', text: 'Play scales', repeat: 'daily' })],
    completions: [{ stepId: 'scales', date: '2026-11-19' }],
  });
  const scales = result.occurrences.filter(row => row.stepId === 'scales');
  assert.equal(scales.filter(row => row.status === 'DONE').length, 1);
  assert.ok(scales.some(row => row.status !== 'DONE'));
});

test('weekly schedule uses Sunday-zero weekday from the schema', () => {
  const result = snapshot({
    goal: goal({ createdAt: '2026-11-16', deadline: '2026-11-30' }),
    steps: [step({ id: 'monday', text: 'Monday practice', repeat: 'weekly', repeatDay: 1 })],
  });

  assert.deepEqual(
    result.occurrences.map(row => row.date),
    ['2026-11-16', '2026-11-23', '2026-11-30']
  );
  assert.equal(result.occurrences[0]?.status, 'MISSED');
  assert.equal(result.occurrences[1]?.status, 'FUTURE');
  assert.deepEqual(result.steps[0]?.schedule, { type: 'repeat', repeat: 'weekly', repeatDay: 1 });
});

test('weekly schedule without a weekday is ambiguous and generates nothing', () => {
  const result = snapshot({
    steps: [step({ id: 'loose', text: 'Sometime', repeat: 'weekly', repeatDay: null })],
    completions: [{ stepId: 'loose', date: '2026-11-18' }],
  });

  assert.equal(result.occurrences.length, 0);
  assert.deepEqual(result.ambiguousSteps, [{ stepId: 'loose', reason: 'weekly_missing_weekday' }]);
  assert.equal(result.unscheduledCompletions[0]?.reason, 'ambiguous_schedule');
  assert.equal(result.summary.done, 0);
});

test('monthly and yearly short dates clamp to the last valid day', () => {
  const result = snapshot({
    goal: goal({ createdAt: '2024-01-01', deadline: '2028-12-31' }),
    asOf: '2026-06-01',
    pastHorizonDays: 1000,
    futureHorizonDays: 1000,
    steps: [
      step({ id: 'month-end', order: 0, text: 'Month end', repeat: 'monthly', repeatDay: 31 }),
      step({ id: 'leap', order: 1, text: 'Leap day', repeat: 'yearly', repeatMonth: 2, repeatDay: 29 }),
      step({ id: 'year-end', order: 2, text: 'Year end', repeat: 'yearly', repeatMonth: 12, repeatDay: 31 }),
    ],
    completions: [{ stepId: 'month-end', date: '2026-04-30' }],
  });

  assert.equal(result.recurrencePolicy, RECURRENCE_POLICY_VERSION);
  assert.equal(result.limitations.includes('short_months_clamp_to_last_valid_day'), true);
  assert.equal(result.limitations.includes('nonexistent_monthly_and_yearly_dates_are_omitted'), false);

  const monthEnd = result.occurrences.filter(row => row.stepId === 'month-end').map(row => row.date);
  assert.ok(monthEnd.includes('2026-01-31'));
  assert.ok(monthEnd.includes('2026-02-28'));
  assert.equal(monthEnd.includes('2026-02-31'), false);
  assert.ok(monthEnd.includes('2026-04-30'));
  assert.equal(monthEnd.includes('2026-04-29'), false);
  assert.ok(monthEnd.includes('2026-03-31'));
  assert.equal(statusOn('month-end', '2026-04-30', result.occurrences), 'DONE');
  assert.equal(
    monthEnd.length,
    countRepeatOccurrencesBetween(
      { repeat: 'monthly', repeatDay: 31 },
      new Date(2024, 0, 1),
      new Date(2028, 11, 31)
    )
  );

  const leap = result.occurrences.filter(row => row.stepId === 'leap').map(row => row.date);
  assert.deepEqual(leap, ['2024-02-29', '2025-02-28', '2026-02-28', '2027-02-28', '2028-02-29']);
  assert.equal(isStepScheduledOnDay({ repeat: 'yearly', repeatMonth: 2, repeatDay: 29 }, new Date(2027, 1, 28)), true);
  assert.equal(isStepScheduledOnDay({ repeat: 'yearly', repeatMonth: 2, repeatDay: 29 }, new Date(2028, 1, 29)), true);
  assert.equal(isStepScheduledOnDay({ repeat: 'yearly', repeatMonth: 2, repeatDay: 29 }, new Date(2028, 1, 28)), false);

  const yearEnd = result.occurrences.filter(row => row.stepId === 'year-end').map(row => row.date);
  assert.deepEqual(yearEnd, ['2024-12-31', '2025-12-31', '2026-12-31', '2027-12-31', '2028-12-31']);
  assert.equal(statusOn('year-end', '2025-12-31', result.occurrences), 'MISSED');
  assert.equal(statusOn('year-end', '2026-12-31', result.occurrences), 'FUTURE');
});

test('a repeating step added after the goal does not count earlier days', () => {
  const result = snapshot({
    goal: goal({ createdAt: '2026-11-01', deadline: '2026-11-30' }),
    asOf: '2026-11-21',
    pastHorizonDays: 40,
    futureHorizonDays: 20,
    steps: [step({ id: 'daily', repeat: 'daily', createdAt: '2026-11-20' })],
  });
  assert.equal(result.recurrenceStartPolicy, 'later-of-goal-and-step-created-at-v1');
  assert.equal(result.occurrences[0]?.date, '2026-11-20');
  assert.equal(result.occurrences.some(row => row.date < '2026-11-20'), false);
  assert.equal(result.occurrences.length, 11);
});

test('an impossible yearly date stays ambiguous and a missing weekday is unchanged', () => {
  const impossible = snapshot({
    steps: [step({ id: 'bad-year', text: 'Bad year', repeat: 'yearly', repeatMonth: 2, repeatDay: 30 })],
  });
  assert.equal(impossible.occurrences.length, 0);
  assert.deepEqual(impossible.ambiguousSteps, [{ stepId: 'bad-year', reason: 'yearly_impossible_date' }]);
});

test('daily dates cross a month boundary', () => {
  const result = snapshot({
    goal: goal({ createdAt: '2026-01-30', deadline: '2026-02-02' }),
    asOf: '2026-01-31',
    steps: [step({ id: 'daily', repeat: 'daily' })],
  });

  assert.deepEqual(
    result.occurrences.map(row => `${row.date}:${row.status}`),
    ['2026-01-30:MISSED', '2026-01-31:TODO', '2026-02-01:FUTURE', '2026-02-02:FUTURE']
  );
});

test('a completion on a non-scheduled date stays unscheduled', () => {
  const result = snapshot({
    goal: goal({ createdAt: '2026-11-16', deadline: '2026-11-30' }),
    steps: [step({ id: 'monday', repeat: 'weekly', repeatDay: 1 })],
    completions: [{ stepId: 'monday', date: '2026-11-17' }],
  });

  assert.equal(result.occurrences.some(row => row.date === '2026-11-17'), false);
  assert.deepEqual(result.unscheduledCompletions, [
    { stepId: 'monday', date: '2026-11-17', evidence: 'self_report', reason: 'not_a_scheduled_date' },
  ]);
  assert.equal(result.summary.done, 0);
});

test('a scheduled completion outside the horizon is preserved and not called unscheduled', () => {
  const result = snapshot({
    goal: goal({ createdAt: '2026-01-01', deadline: '2026-12-31' }),
    steps: [step({ id: 'scales', repeat: 'daily' })],
    completions: [
      { stepId: 'scales', date: '2026-11-01' },
      { stepId: 'scales', date: '2026-12-20' },
    ],
  });

  assert.equal(result.window.truncatedPast, true);
  assert.equal(result.window.truncatedFuture, true);
  assert.deepEqual(result.unscheduledCompletions, []);
  assert.deepEqual(result.completionsOutsideWindow, [
    { stepId: 'scales', date: '2026-11-01', evidence: 'self_report', scheduled: true },
    { stepId: 'scales', date: '2026-12-20', evidence: 'self_report', scheduled: true },
  ]);
  assert.equal(result.occurrences.some(row => row.date === '2026-11-01' || row.date === '2026-12-20'), false);
});

test('deadline stops expansion before the horizon, and the horizon stops expansion before a later deadline', () => {
  const atDeadline = snapshot({
    goal: goal({ createdAt: '2026-11-21', deadline: '2026-11-24' }),
    futureHorizonDays: 14,
    steps: [step({ id: 'daily', repeat: 'daily' })],
  });
  assert.equal(atDeadline.window.to, '2026-11-24');
  assert.equal(atDeadline.window.truncatedFuture, false);
  assert.deepEqual(atDeadline.occurrences.map(row => row.date), [
    '2026-11-21',
    '2026-11-22',
    '2026-11-23',
    '2026-11-24',
  ]);

  const atHorizon = snapshot({
    futureHorizonDays: 5,
    steps: [
      step({ id: 'scales', order: 0, text: 'Play scales', repeat: 'daily' }),
      step({ id: 'song', order: 1, text: 'Record one song', dueAt: '2026-11-27' }),
    ],
  });
  assert.equal(atHorizon.window.to, '2026-11-26');
  assert.equal(atHorizon.window.truncatedFuture, true);
  assert.equal(atHorizon.occurrences.some(row => row.stepId === 'song'), false);
  assert.equal(atHorizon.limitations.includes('future_truncated_by_study_horizon'), true);
});

test('the same input returns the same snapshot', () => {
  const input = {
    goal: goal(),
    steps: [
      step({ id: 'scales', order: 1, text: 'Play scales', repeat: 'daily' }),
      step({ id: 'song', order: 0, text: 'Record one song', dueAt: '2026-11-27' }),
    ],
    completions: [
      { stepId: 'scales', date: '2026-11-19' },
      { stepId: 'scales', date: '2026-11-19' },
    ],
    asOf: '2026-11-21',
  };
  assert.deepEqual(buildProgressSnapshot(input), buildProgressSnapshot(input));
});

test('summary counts are the occurrence array', () => {
  const result = snapshot({
    steps: [step({ id: 'scales', repeat: 'daily' })],
    completions: [{ stepId: 'scales', date: '2026-11-19' }],
  });
  assert.equal(result.summary.done, result.occurrences.filter(row => row.status === 'DONE').length);
  assert.equal(result.summary.missed, result.occurrences.filter(row => row.status === 'MISSED').length);
  assert.equal(result.summary.todo, result.occurrences.filter(row => row.status === 'TODO').length);
  assert.equal(result.summary.future, result.occurrences.filter(row => row.status === 'FUTURE').length);
  assert.equal(result.summary.total, result.occurrences.length);
});

test('empty steps, missing constraints, and malformed schedules stay explicit', () => {
  const empty = snapshot({ steps: [] });
  assert.deepEqual(empty.occurrences, []);
  assert.equal(empty.summary.total, 0);
  assert.equal(empty.constraints.workloadLimit, null);
  assert.equal(empty.constraints.taskDurationMinutes, null);
  assert.equal(empty.constraints.userPreferences, null);
  assert.equal(empty.constraints.verifiedAchievement, null);
  assert.deepEqual(empty.missing, [
    'workloadLimit',
    'taskDurationMinutes',
    'timeOfDay',
    'userPreferences',
    'verifiedAchievement',
  ]);

  const malformed = snapshot({
    steps: [
      step({ id: 'blank', text: 'No schedule' }),
      step({ id: 'hourly', order: 1, text: 'Hourly', repeat: 'hourly' }),
      step({ id: 'bad-due', order: 2, text: 'Bad due', dueAt: '2026-02-31' }),
      step({ id: 'both', order: 3, text: 'Both', dueAt: '2026-11-22', repeat: 'daily' }),
    ],
    completions: [{ stepId: 'missing-step', date: 'not-a-date' }],
  });
  assert.equal(malformed.steps.find(row => row.id === 'blank')?.occurrenceStatus, 'unscheduled');
  assert.deepEqual(malformed.ambiguousSteps, [
    { stepId: 'bad-due', reason: 'invalid_due_date' },
    { stepId: 'both', reason: 'conflicting_due_and_repeat' },
    { stepId: 'hourly', reason: 'unknown_repeat' },
  ]);
  assert.equal(malformed.occurrences.length, 0);
  assert.equal(malformed.unscheduledCompletions[0]?.reason, 'unparseable_date');
});

test('several weekdays use the stored list and ignore a stale repeatDay', () => {
  const week = step({ id: 'bands', repeat: 'weekly', repeatDay: 0, repeatDays: [5, 1, 3] });
  const result = snapshot({
    goal: goal({ createdAt: '2026-11-16', deadline: '2026-11-22' }),
    asOf: '2026-11-18',
    steps: [week],
    completions: [{ stepId: 'bands', date: '2026-11-16' }, { stepId: 'bands', date: '2026-11-17' }],
  });
  assert.deepEqual(result.steps[0]?.schedule, { type: 'repeat', repeat: 'weekly', repeatDay: 1, repeatDays: [1, 3, 5] });
  assert.deepEqual(
    result.occurrences.map(row => `${row.date}:${row.status}`),
    ['2026-11-16:DONE', '2026-11-18:TODO', '2026-11-20:FUTURE']
  );
  assert.deepEqual(result.unscheduledCompletions, [
    { stepId: 'bands', date: '2026-11-17', evidence: 'self_report', reason: 'not_a_scheduled_date' },
  ]);
  assertMatchesStepCalendar(week, '2026-11-16', '2026-11-22', result.occurrences);
});

test('several monthly days skip a short month instead of clamping onto one date', () => {
  const month = step({ id: 'bills', repeat: 'monthly', repeatDay: 1, repeatDays: [31, 30] });
  const result = snapshot({
    goal: goal({ createdAt: '2026-01-01', deadline: '2026-04-30' }),
    asOf: '2026-02-15',
    pastHorizonDays: 60,
    futureHorizonDays: 90,
    steps: [month],
  });
  assert.deepEqual(result.steps[0]?.schedule, { type: 'repeat', repeat: 'monthly', repeatDay: 30, repeatDays: [30, 31] });
  assert.deepEqual(
    result.occurrences.map(row => row.date),
    ['2026-01-30', '2026-01-31', '2026-03-30', '2026-03-31', '2026-04-30']
  );
  assertMatchesStepCalendar(month, '2026-01-01', '2026-04-30', result.occurrences);
});

test('custom dates occur only on stored dates inside the step window', () => {
  const picked = step({
    id: 'picked',
    repeat: 'custom',
    createdAt: '2026-11-20',
    customDates: ['2026-11-24', '2026-11-10', '2026-11-18', '2026-12-01'],
  });
  const result = snapshot({
    goal: goal({ createdAt: '2026-11-01', deadline: '2026-11-30' }),
    asOf: '2026-11-21',
    pastHorizonDays: 40,
    futureHorizonDays: 40,
    steps: [picked],
    completions: [{ stepId: 'picked', date: '2026-11-18' }],
  });
  assert.deepEqual(result.steps[0]?.schedule, {
    type: 'custom',
    dates: ['2026-11-10', '2026-11-18', '2026-11-24', '2026-12-01'],
  });
  assert.deepEqual(result.occurrences.map(row => `${row.date}:${row.status}`), ['2026-11-24:FUTURE']);
  assert.deepEqual(result.unscheduledCompletions, [
    { stepId: 'picked', date: '2026-11-18', evidence: 'self_report', reason: 'not_a_scheduled_date' },
  ]);
  assert.equal(isStepScheduledOnCivilDay(picked, '2026-11-24'), true);
  assert.equal(isStepScheduledOnCivilDay(picked, '2026-11-19'), false);

  const invalid = snapshot({
    steps: [step({ id: 'bad-dates', repeat: 'custom', customDates: ['2026-11-18', '2026-02-31'] })],
  });
  assert.equal(invalid.occurrences.length, 0);
  assert.deepEqual(invalid.ambiguousSteps, [{ stepId: 'bad-dates', reason: 'custom_dates_invalid' }]);
});

test('duration limitations match complete, partial, and missing step durations', () => {
  const complete = snapshot({
    steps: [
      step({ id: 'a', repeat: 'daily', durationMinutes: 30 }),
      step({ id: 'b', order: 1, repeat: 'daily', durationMinutes: 45 }),
    ],
  });
  assert.equal(complete.limitations.includes('no_duration_workload_or_preferences_in_source_data'), false);
  assert.equal(complete.limitations.includes('step_durations_missing'), false);
  assert.equal(complete.limitations.includes('some_step_durations_missing'), false);
  assert.equal(complete.limitations.includes('no_workload_limit_in_source_data'), true);
  assert.equal(complete.limitations.includes('no_user_preferences_in_source_data'), true);
  assert.equal(complete.missing.includes('taskDurationMinutes'), false);

  const partial = snapshot({
    steps: [
      step({ id: 'a', repeat: 'daily', durationMinutes: 30 }),
      step({ id: 'b', order: 1, repeat: 'daily', durationMinutes: null }),
    ],
  });
  assert.equal(partial.limitations.includes('some_step_durations_missing'), true);
  assert.equal(partial.limitations.includes('step_durations_missing'), false);
  assert.equal(partial.missing.includes('taskDurationMinutes'), true);

  const missing = snapshot({
    steps: [
      step({ id: 'a', repeat: 'daily' }),
      step({ id: 'b', order: 1, repeat: 'daily', durationMinutes: 0 }),
    ],
  });
  assert.equal(missing.limitations.includes('step_durations_missing'), true);
  assert.equal(missing.limitations.includes('some_step_durations_missing'), false);
  assert.equal(missing.steps.every(row => row.taskDurationMinutes == null), true);
});

test('a stored duration is kept and a missing duration stays null', () => {
  const result = snapshot({
    steps: [
      step({ id: 'known', repeat: 'daily', durationMinutes: 45 }),
      step({ id: 'blank', order: 1, repeat: 'daily', durationMinutes: null }),
      step({ id: 'invalid', order: 2, repeat: 'daily', durationMinutes: 0 }),
    ],
  });
  assert.equal(result.steps.find(row => row.id === 'known')?.taskDurationMinutes, 45);
  assert.equal(result.steps.find(row => row.id === 'blank')?.taskDurationMinutes, null);
  assert.equal(result.steps.find(row => row.id === 'invalid')?.taskDurationMinutes, null);
  assert.equal(result.constraints.taskDurationMinutes, null);
  assert.equal(result.missing.includes('taskDurationMinutes'), true);

  const complete = snapshot({ steps: [step({ id: 'known', repeat: 'daily', durationMinutes: 30 })] });
  assert.equal(complete.steps[0]?.taskDurationMinutes, 30);
  assert.equal(complete.missing.includes('taskDurationMinutes'), false);
  assert.equal(complete.constraints.taskDurationMinutes, null);
});

test('an open deadline still marks missed days and stops at the horizon', () => {
  const result = snapshot({
    goal: goal({ createdAt: '2026-11-18', deadline: null }),
    asOf: '2026-11-21',
    futureHorizonDays: 2,
    steps: [step({ id: 'daily', repeat: 'daily' })],
  });
  assert.equal(result.goal.deadline, null);
  assert.equal(result.window.from, '2026-11-18');
  assert.equal(result.window.to, '2026-11-23');
  assert.equal(result.window.truncatedFuture, true);
  assert.deepEqual(
    result.occurrences.map(row => `${row.date}:${row.status}`),
    ['2026-11-18:MISSED', '2026-11-19:MISSED', '2026-11-20:MISSED', '2026-11-21:TODO', '2026-11-22:FUTURE', '2026-11-23:FUTURE']
  );
});

test('after the deadline the remaining window is missed except recorded completions', () => {
  const result = snapshot({
    goal: goal({ createdAt: '2026-11-01', deadline: '2026-11-10', completed: true }),
    asOf: '2026-11-21',
    pastHorizonDays: 14,
    futureHorizonDays: 2,
    steps: [step({ id: 'daily', repeat: 'daily' })],
    completions: [
      { stepId: 'daily', date: '2026-11-09' },
      { stepId: 'daily', date: '2026-11-03' },
    ],
  });
  assert.equal(result.goal.completed, true);
  assert.deepEqual(
    result.occurrences.map(row => `${row.date}:${row.status}`),
    ['2026-11-07:MISSED', '2026-11-08:MISSED', '2026-11-09:DONE', '2026-11-10:MISSED']
  );
  assert.deepEqual(result.completionsOutsideWindow, [
    { stepId: 'daily', date: '2026-11-03', evidence: 'self_report', scheduled: true },
  ]);
});

test('a weekly schedule crosses the year boundary on the selected weekdays', () => {
  const result = snapshot({
    goal: goal({ createdAt: '2026-12-28', deadline: '2027-01-08' }),
    asOf: '2027-01-01',
    pastHorizonDays: 10,
    futureHorizonDays: 10,
    steps: [step({ id: 'review', repeat: 'weekly', repeatDay: 4, repeatDays: [4, 5] })],
  });
  assert.deepEqual(
    result.occurrences.map(row => `${row.date}:${row.status}`),
    ['2026-12-31:MISSED', '2027-01-01:TODO', '2027-01-07:FUTURE', '2027-01-08:FUTURE']
  );
});

test('completion history keeps each done day and the missed gap between them', () => {
  const result = snapshot({
    goal: goal({ createdAt: '2026-11-17', deadline: '2026-11-21' }),
    asOf: '2026-11-21',
    steps: [step({ id: 'daily', repeat: 'daily' })],
    completions: [
      { stepId: 'daily', date: '2026-11-19' },
      { stepId: 'daily', date: '2026-11-17' },
    ],
  });
  assert.deepEqual(
    result.occurrences.map(row => `${row.date}:${row.status}:${row.evidence}`),
    [
      '2026-11-17:DONE:self_report',
      '2026-11-18:MISSED:no_completion_row',
      '2026-11-19:DONE:self_report',
      '2026-11-20:MISSED:no_completion_row',
      '2026-11-21:TODO:no_completion_row',
    ]
  );
  assert.deepEqual(result.summary, { done: 2, missed: 2, todo: 1, future: 0, total: 5 });
});

test('replacing a step archives today as missed and starts the new step today', () => {
  const result = snapshot({
    goal: goal({ createdAt: '2026-11-16', deadline: '2026-11-25' }),
    asOf: '2026-11-21',
    pastHorizonDays: 20,
    futureHorizonDays: 10,
    steps: [
      step({
        id: 'old',
        order: 0,
        repeat: 'daily',
        createdAt: '2026-11-16',
        archivedOn: '2026-11-21',
        effectiveUntil: '2026-11-21',
        durationMinutes: 30,
      }),
      step({
        id: 'next',
        order: 1,
        repeat: 'daily',
        createdAt: '2026-11-21',
        effectiveFrom: '2026-11-21',
        durationMinutes: 20,
      }),
      step({ id: 'later', order: 2, repeat: 'daily', createdAt: '2026-11-22', durationMinutes: 10 }),
    ],
    completions: [{ stepId: 'old', date: '2026-11-18' }],
  });
  assert.equal(result.lifecyclePolicy, 'immutable-step-archive-v1');
  assert.equal(result.steps.find(row => row.id === 'old')?.lifecycle, 'archived');
  assert.equal(result.steps.find(row => row.id === 'next')?.lifecycle, 'active');
  assert.equal(result.steps.some(row => row.id === 'later'), false);
  assert.deepEqual(
    result.occurrences.map(row => `${row.stepId}:${row.date}:${row.status}`),
    [
      'old:2026-11-16:MISSED',
      'old:2026-11-17:MISSED',
      'old:2026-11-18:DONE',
      'old:2026-11-19:MISSED',
      'old:2026-11-20:MISSED',
      'old:2026-11-21:MISSED',
      'next:2026-11-21:TODO',
      'next:2026-11-22:FUTURE',
      'next:2026-11-23:FUTURE',
      'next:2026-11-24:FUTURE',
      'next:2026-11-25:FUTURE',
    ]
  );
});

test('a done completion on the archive day is kept and later dates are excluded', () => {
  const result = snapshot({
    goal: goal({ createdAt: '2026-11-16', deadline: '2026-11-25' }),
    asOf: '2026-11-21',
    pastHorizonDays: 20,
    futureHorizonDays: 10,
    steps: [
      step({
        id: 'old',
        repeat: 'daily',
        createdAt: '2026-11-16',
        archivedOn: '2026-11-21',
        effectiveUntil: '2026-11-21',
      }),
    ],
    completions: [
      { stepId: 'old', date: '2026-11-18' },
      { stepId: 'old', date: '2026-11-21' },
    ],
  });
  assert.equal(result.steps[0]?.lifecycle, 'archived');
  assert.deepEqual(
    result.occurrences.map(row => `${row.date}:${row.status}:${row.evidence}`),
    [
      '2026-11-16:MISSED:no_completion_row',
      '2026-11-17:MISSED:no_completion_row',
      '2026-11-18:DONE:self_report',
      '2026-11-19:MISSED:no_completion_row',
      '2026-11-20:MISSED:no_completion_row',
      '2026-11-21:DONE:self_report',
    ]
  );
  assert.deepEqual(result.unscheduledCompletions, []);
  assert.equal(result.occurrences.some(row => row.date > '2026-11-21'), false);
});

test('mixed schedules keep their own dates and durations', () => {
  const result = snapshot({
    goal: goal({ createdAt: '2026-11-20', deadline: '2026-11-24' }),
    asOf: '2026-11-21',
    steps: [
      step({ id: 'practice', order: 0, repeat: 'daily', durationMinutes: 40 }),
      step({ id: 'studio', order: 1, repeat: 'custom', customDates: ['2026-11-23', '2026-11-21'], durationMinutes: null }),
      step({ id: 'show', order: 2, dueAt: '2026-11-24', durationMinutes: 15 }),
    ],
  });
  assert.deepEqual(
    result.occurrences.map(row => `${row.stepId}:${row.date}:${row.status}`),
    [
      'practice:2026-11-20:MISSED',
      'practice:2026-11-21:TODO',
      'studio:2026-11-21:TODO',
      'practice:2026-11-22:FUTURE',
      'practice:2026-11-23:FUTURE',
      'studio:2026-11-23:FUTURE',
      'practice:2026-11-24:FUTURE',
      'show:2026-11-24:FUTURE',
    ]
  );
  assert.deepEqual(
    result.steps.map(row => [row.id, row.taskDurationMinutes]),
    [['practice', 40], ['studio', null], ['show', 15]]
  );
  assert.equal(result.missing.includes('taskDurationMinutes'), true);
});

test('invalid rows stay explicit and the same rows stay deterministic', () => {
  const duplicated = snapshot({
    steps: [
      step({ id: 'scales', order: 0, repeat: 'daily' }),
      step({ id: 'scales', order: 1, dueAt: '2026-11-27' }),
    ],
    completions: [
      { stepId: 'scales', date: '2026-11-19' },
      { stepId: 'scales', date: '2026-11-19' },
      { stepId: 'loose', date: '2026-11-19' },
    ],
  });
  assert.equal(duplicated.limitations.includes('duplicate_step_id'), true);
  assert.equal(duplicated.limitations.includes('duplicate_completions_collapsed'), true);
  assert.equal(duplicated.occurrences.filter(row => row.status === 'DONE').length, 1);
  assert.deepEqual(duplicated.unscheduledCompletions, [
    { stepId: 'loose', date: '2026-11-19', evidence: 'self_report', reason: 'unknown_step' },
  ]);

  const inverted = snapshot({
    goal: goal({ createdAt: '2026-11-21', deadline: '2026-11-10' }),
    steps: [step({ id: 'daily', repeat: 'daily' })],
  });
  assert.equal(inverted.window.from, null);
  assert.equal(inverted.window.to, null);
  assert.deepEqual(inverted.occurrences, []);
  assert.equal(inverted.limitations.includes('deadline_before_created'), true);
  assert.throws(() => snapshot({ asOf: '2026-02-31' }), /asOf/);

  const goalRow = goal({ createdAt: '2026-11-17', deadline: '2026-11-22' });
  const steps = [
    step({ id: 'song', order: 1, dueAt: '2026-11-22', durationMinutes: 15 }),
    step({ id: 'scales', order: 0, repeat: 'daily', durationMinutes: 30 }),
  ];
  const completions = [
    { stepId: 'scales', date: '2026-11-18' },
    { stepId: 'scales', date: '2026-11-20' },
  ];
  assert.deepEqual(
    buildProgressSnapshot({ goal: goalRow, steps, completions, asOf: '2026-11-21' }),
    buildProgressSnapshot({
      goal: goalRow,
      steps: [steps[1], steps[0]],
      completions: [completions[1], completions[0]],
      asOf: '2026-11-21',
    })
  );
});

test('regression fixture: scales done on 19 Nov and a song on 27 Nov', () => {
  const result = snapshot({
    steps: [
      step({ id: 'step-scales', order: 0, text: 'Play scales', repeat: 'daily' }),
      step({ id: 'step-song', order: 1, text: 'Record one song', dueAt: '2026-11-27' }),
    ],
    completions: [{ stepId: 'step-scales', date: '2026-11-19' }],
  });

  assert.equal(result.summary.done, 1);
  assert.equal(result.summary.missed, 3);
  assert.equal(result.summary.todo, 1);
  assert.equal(result.summary.future, 8);
  assert.equal(result.summary.total, 13);
  assert.equal(result.occurrences.length, 13);
  assert.equal(statusOn('step-scales', '2026-11-17', result.occurrences), 'MISSED');
  assert.equal(statusOn('step-scales', '2026-11-18', result.occurrences), 'MISSED');
  assert.equal(statusOn('step-scales', '2026-11-19', result.occurrences), 'DONE');
  assert.equal(statusOn('step-scales', '2026-11-20', result.occurrences), 'MISSED');
  assert.equal(statusOn('step-scales', '2026-11-21', result.occurrences), 'TODO');
  assert.equal(statusOn('step-song', '2026-11-27', result.occurrences), 'FUTURE');
  assert.deepEqual(result.unscheduledCompletions, []);
  assert.deepEqual(result.ambiguousSteps, []);
  assert.equal(result.window.truncatedPast, false);
  assert.equal(result.window.truncatedFuture, false);
});
