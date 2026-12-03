import assert from 'node:assert/strict';
import test from 'node:test';
import type { RecoveryContext, RecoveryPlans, VerifiedRecoveryCandidate } from '../src/api/auth';
import {
  recoveryChoices, recoveryDateRange, recoveryDays, recoveryLimits, recoveryPlanSteps, recoveryResultSummary, recoverySelection, recoveryStepGroups, recoveryWasApplied,
} from '../src/utils/recoveryPlans';
import { dateEligible } from '../src/utils/schedulePicker';
import { classifyDate, monthDays, pageOccurrences, type ScheduleStep } from '../src/utils/stepOccurrences';

test('the recovery form sends explicit availability and daily limits', () => {
  assert.deepEqual(recoveryLimits('UNRESTRICTED', [0], ['2026-12-03'], 'UNRESTRICTED', '90'), {
    availability: { unavailableWeekdays: [], unavailableDates: [], workload: { status: 'UNRESTRICTED' } },
  });
  assert.deepEqual(recoveryLimits('UNRESTRICTED', [], [], 'LIMITED', '30'), {
    availability: { unavailableWeekdays: [], unavailableDates: [], workload: { status: 'LIMITED', minutes: 30 } },
  });
  assert.deepEqual(recoveryLimits('RESTRICTED', [2], [], 'UNRESTRICTED', ''), {
    availability: { unavailableWeekdays: [2], unavailableDates: [], workload: { status: 'UNRESTRICTED' } },
  });
  assert.deepEqual(recoveryLimits('RESTRICTED', [0], ['2026-12-05', '2026-12-03', '2026-12-03'], 'LIMITED', '0'), {
    availability: { unavailableWeekdays: [0], unavailableDates: ['2026-12-03', '2026-12-05'], workload: { status: 'LIMITED', minutes: 0 } },
  });
  assert.throws(() => recoveryLimits('RESTRICTED', [], ['2026-02-31'], 'LIMITED', '30'));
  assert.throws(() => recoveryLimits('RESTRICTED', [], [], 'UNRESTRICTED', ''));
  assert.throws(() => recoveryLimits('UNRESTRICTED', [], [], 'LIMITED', ''));
});

test('calendar selection uses the inclusive server day, goal deadline and planning horizon', () => {
  const context: RecoveryContext = {
    canPlan: true, snapshot: { asOf: '2026-12-29', goal: { deadline: '2027-01-05' }, steps: [],
      window: { horizonEnd: '2027-12-29' } },
    eligible: [], moves: [], scope: { missedWindowDays: 14, olderMissesNotAssessed: false },
  };
  const range = recoveryDateRange(context);
  assert.deepEqual(range, { start: '2026-12-29', deadline: '2027-01-05' });
  assert.equal(dateEligible('2026-12-28', range), false);
  assert.equal(dateEligible('2026-12-29', range), true);
  assert.equal(dateEligible('2027-01-05', range), true);
  assert.equal(dateEligible('2027-01-06', range), false);
  assert.equal(recoveryDateRange({ ...context, snapshot: {
    ...context.snapshot, goal: { deadline: '2028-01-01' },
  } }).deadline, '2027-12-29');
  assert.equal(recoveryDateRange({ ...context, snapshot: {
    ...context.snapshot, window: undefined, goal: { deadline: null },
  } }).deadline, '2027-12-29');
});

const moves = [
  { stepId: 's1', missedDate: '2026-11-16', recoveryDate: '2026-12-02' },
  { stepId: 's1', missedDate: '2026-11-23', recoveryDate: '2026-12-04' },
];
const verified: VerifiedRecoveryCandidate = {
  source: 'A', id: 'a', moves, quality: { minRemainingMinutes: 10, deadlineBufferDays: 2 },
  expiresAt: 123, applyToken: 'a.token',
  verification: {
    dateVerdict: 'PASS', violationCodes: [], notEvaluated: [],
    rawCoverage: { covered: 2, required: 2 }, verifiedCoverage: { covered: 2, required: 2 },
  },
};

test('scope controls remain useful for large goals and show each recurrence, duration and miss count', () => {
  const steps: RecoveryContext['snapshot']['steps'] = [
    { id: 's1', text: 'Weekly review', taskDurationMinutes: 25, schedule: { type: 'repeat', repeat: 'weekly', repeatDay: 1, repeatDays: [1, 3] } },
    { id: 's2', text: 'Daily routine', taskDurationMinutes: 15, schedule: { type: 'repeat', repeat: 'daily' } },
    { id: 's3', text: 'Monthly check', taskDurationMinutes: null, schedule: { type: 'repeat', repeat: 'monthly', repeatDay: 25 } },
    { id: 's4', text: 'Custom practice', taskDurationMinutes: 30, schedule: { type: 'custom', dates: ['2026-11-25'] } },
    ...Array.from({ length: 97 }, (_, index) => ({ id: 'more-' + index, text: 'Activity', taskDurationMinutes: 2, schedule: { type: 'once', due: '2026-11-25' } as const })),
  ];
  const context: RecoveryContext = {
    canPlan: true,
    snapshot: { asOf: '2026-12-01', goal: { deadline: '2026-12-06' }, steps },
    eligible: [...moves, ...steps.slice(1).map(({ id }) => ({ stepId: id, missedDate: '2026-11-25' }))],
    moves: [], scope: { missedWindowDays: 14, maxOccurrences: 100, olderMissesNotAssessed: true },
  };
  const groups = recoveryStepGroups(context);
  const [weekly, daily, monthly, custom] = groups;
  assert.deepEqual(weekly, { stepId: 's1', count: 2, text: 'Weekly review', recurrence: 'Every Monday, Wednesday', duration: 25 });
  assert.deepEqual(daily, { stepId: 's2', count: 1, text: 'Daily routine', recurrence: 'Every day', duration: 15 });
  assert.deepEqual(monthly, { stepId: 's3', count: 1, text: 'Monthly check', recurrence: 'Day 25 of each month', duration: null });
  assert.match(custom.recurrence, /Custom schedule.*1 date/);
  assert.equal(custom.duration, 30);
  const all = recoverySelection(groups, new Set(steps.map(step => step.id)), 100);
  assert.equal(all.count, 102);
  assert.equal(all.duration, null);
  assert.match(all.error!, /up to 100 activities/);
  const none = recoverySelection(groups, new Set(), 100);
  assert.equal(none.count, 0);
  assert.equal(none.duration, null);
  assert.match(none.error!, /at least one/);
  assert.deepEqual(recoverySelection(groups, new Set(['s1', 's4']), 100), { count: 3, duration: 80, error: null });
  assert.deepEqual(recoverySelection(groups, new Set(['s1', 's3', 's4']), 100), { count: 4, duration: null, error: null });
});

test('recovery chooser retains every full PASS, displays complete UNKNOWN separately and reconciles exact moves', () => {
  const b: VerifiedRecoveryCandidate = { ...verified, source: 'B', id: 'b', moves: moves.map((row, index) => ({ ...row, recoveryDate: '2026-12-0' + (3 + index) })) };
  const unknown = {
    source: 'C' as const, id: 'c', moves: b.moves, quality: null,
    verification: { ...verified.verification, dateVerdict: 'UNKNOWN' as const,
      notEvaluated: ['WORKLOAD'], verifiedCoverage: { covered: 0, required: 2 } },
  };
  const result: RecoveryPlans = {
    canPlan: true,
    snapshot: { asOf: '2026-12-01', goal: { deadline: '2026-12-06' }, steps: [] },
    eligible: moves, moves: [], scope: { missedWindowDays: 14, olderMissesNotAssessed: true },
    outcome: 'VERIFIED_WINDOW_RECOVERY', recommendedCandidateId: 'a',
    candidates: [verified, b, { ...b, id: 'partial', moves: [moves[0]] }],
    provisional: [unknown, { ...unknown, id: 'failed', verification: { ...unknown.verification, dateVerdict: 'FAIL' } }],
  };
  assert.deepEqual(recoveryChoices(result), { verified: [verified, b], provisional: [unknown] });
  const sameDay = [b.moves[0], { ...b.moves[1], stepId: 's2', recoveryDate: b.moves[0].recoveryDate }];
  assert.deepEqual(recoveryDays(sameDay).map(([date, rows]) => [date, rows.length]), [['2026-12-03', 2]]);
  assert.equal(recoveryWasApplied(b.moves, moves), false);
  assert.equal(recoveryWasApplied(moves, [moves[0]]), false);
  assert.equal(recoveryWasApplied(moves, [...moves].reverse()), true);
  const scoped = {
    ...result,
    eligible: [...result.eligible, { stepId: 'daily', missedDate: '2026-11-25' }],
    selected: moves,
    candidates: [...result.candidates, { ...b, moves: [b.moves[0], b.moves[0]] },
      { ...b, moves: [b.moves[0], { ...b.moves[1], stepId: 'daily' }] }],
  };
  assert.deepEqual(recoveryChoices(scoped), { verified: [verified, b], provisional: [unknown] });
  assert.deepEqual(recoveryResultSummary(scoped, true), { label: 'FULL RECOVERY', messages: [] });
  assert.match(recoveryResultSummary({ ...scoped, outcome: 'INFEASIBLE', ruleReasons: ['step_exceeds_available_days'] }, false).messages[0], /too few free dates/);
});

test('proven date shortages name each affected step and explain the date counts', () => {
  const result: RecoveryPlans = {
    canPlan: true, eligible: [], moves: [],
    scope: { missedWindowDays: 14, olderMissesNotAssessed: false },
    snapshot: { asOf: '2026-12-02', goal: { deadline: '2027-01-05' }, steps: [
      { id: 'squat', text: 'Perform daily squats', taskDurationMinutes: 30, schedule: { type: 'repeat', repeat: 'daily' } },
      { id: 'weekly', text: 'Weekly review', taskDurationMinutes: 15, schedule: { type: 'repeat', repeat: 'weekly', repeatDay: 1 } },
    ] },
    outcome: 'INFEASIBLE', ruleReasons: ['step_exceeds_available_days'],
    candidates: [], provisional: [], recommendedCandidateId: null,
    dateShortfalls: [
      { stepId: 'squat', requiredDates: 4, availableDates: 0 },
      { stepId: 'weekly', requiredDates: 2, availableDates: 1 },
    ],
  };
  const summary = recoveryResultSummary(result, false);
  assert.equal(summary.label, 'INFEASIBLE');
  assert.deepEqual(summary.stepFailures?.map(({ name, requiredDates, availableDates }) => [name, requiredDates, availableDates]),
    [['Perform daily squats', 4, 0], ['Weekly review', 2, 1]]);
  for (const step of summary.stepFailures ?? []) {
    assert.match(step.details[0], /Jan 5, 2027.*once per day.*deselect this step/);
  }
});

test('missing information, search exhaustion, and execution failures receive distinct explanations under SEARCH FAILED', () => {
  const base: RecoveryPlans = {
    canPlan: true, snapshot: { asOf: '2026-12-02', goal: { deadline: null }, steps: [] },
    eligible: moves, moves: [], scope: { missedWindowDays: 14, olderMissesNotAssessed: false },
    outcome: 'NO_VERIFIED_PLAN', candidates: [], provisional: [], recommendedCandidateId: null,
  };
  assert.deepEqual(recoveryResultSummary({
    ...base, outcome: 'INSUFFICIENT_INFORMATION', ruleReasons: ['missing_deadline', 'ambiguous_schedule'],
    diagnostics: [{ status: 'candidate', notEvaluated: ['DEADLINE', 'SCHEDULE_KNOWN'] }],
  }, false), { label: 'SEARCH FAILED', messages: ['The goal needs a deadline.', 'Some steps have no definite schedule.'] });
  const search = recoveryResultSummary({
    ...base, outcome: 'SEARCH_FAILED', ruleReasons: ['search_node_limit'],
    diagnostics: [{ status: 'provider_error', notEvaluated: [] }],
  }, false);
  assert.equal(search.label, 'SEARCH FAILED');
  assert.match(search.messages[0], /reached its limit/);
  assert.match(search.messages[1], /service request failed/);
  assert.deepEqual(recoveryResultSummary({
    ...base, diagnostics: [{ status: 'invalid_response', notEvaluated: [] }],
  }, false), { label: 'SEARCH FAILED', messages: ['The recovery service returned an invalid response. Try again.'] });
  assert.match(recoveryResultSummary({ ...base, outcome: 'INSUFFICIENT_INFORMATION' }, false).messages[0], /More information is needed/);
  assert.match(recoveryResultSummary({ ...base, outcome: 'INFEASIBLE', ruleReasons: ['duration_exceeds_daily_limit'] }, false).messages[0], /takes longer than the daily time limit/);
  assert.deepEqual(recoveryResultSummary({
    ...base, outcome: 'VERIFIED_WINDOW_RECOVERY', candidates: [verified],
    diagnostics: [{ status: 'provider_error', notEvaluated: [] }],
  }, true), { label: 'FULL RECOVERY', messages: [] });
});

test('partial results validate the verified subset and group the exact remaining misses by step', () => {
  const remaining = [{ stepId: 's1', missedDate: '2026-11-25' }, { stepId: 's2', missedDate: '2026-11-25' }];
  const selected = [...moves, ...remaining];
  const result: RecoveryPlans = {
    canPlan: true, snapshot: { asOf: '2026-12-01', goal: { deadline: '2026-12-06' }, steps: [] },
    eligible: selected, selected, moves: [], scope: { missedWindowDays: 14, olderMissesNotAssessed: false },
    outcome: 'VERIFIED_PARTIAL_WINDOW_RECOVERY', fullRecoveryInfeasible: true, ruleReasons: ['step_exceeds_available_days'],
    candidates: [verified, { ...verified, id: 'foreign', moves: [moves[0], { ...moves[1], stepId: 'foreign' }] }],
    provisional: [], recommendedCandidateId: 'a', dateShortfalls: [{ stepId: 's2', requiredDates: 1, availableDates: 0 }],
    partialSearch: { probes: 1, searchNodes: 3, budgetReached: false,
      excluded: [{ ...remaining[1], reasons: ['step_exceeds_available_days'] }] },
  };
  assert.deepEqual(recoveryChoices(result).verified, [verified]);
  assert.deepEqual(recoveryChoices({ ...result, fullRecoveryInfeasible: false }).verified, []);
  const groups = recoveryPlanSteps(result, verified);
  assert.deepEqual(groups.map(group => [group.stepId, group.moves.length, group.remaining.length]), [['s1', 2, 1], ['s2', 0, 1]]);
  assert.deepEqual(groups[0].remaining, [{ date: '2026-11-25', reasons: [] }]);
  assert.match(groups[1].remaining[0].reasons[0], /no free recovery dates/);
  assert.equal(recoveryResultSummary(result, true).label, 'PARTIAL RECOVERY');
  const unresolved = recoveryResultSummary({ ...result, outcome: 'SEARCH_FAILED', candidates: [] }, false);
  assert.equal(unresolved.label, 'SEARCH FAILED');
  assert.match(unresolved.messages[0], /Full recovery is infeasible/);
  assert.match(unresolved.messages.join(' '), /without a verified partial plan/);
});

test('individual duration failures name only affected steps and combined workload has no per-step attribution', () => {
  const result: RecoveryPlans = {
    canPlan: true,
    snapshot: { asOf: '2026-12-02', goal: { deadline: '2027-01-05' }, steps: [
      { id: 's1', text: 'Weekly review', taskDurationMinutes: 45, schedule: { type: 'repeat', repeat: 'weekly' } },
      { id: 's2', text: 'Daily practice', taskDurationMinutes: 10, schedule: { type: 'repeat', repeat: 'daily' } },
      { id: 's3', text: 'Unselected activity', taskDurationMinutes: 60, schedule: { type: 'once', due: '2026-12-04' } },
    ] },
    eligible: [...moves, { ...moves[0], stepId: 's2' }], moves: [],
    scope: { missedWindowDays: 14, olderMissesNotAssessed: false },
    outcome: 'INFEASIBLE', ruleReasons: ['duration_exceeds_daily_limit'],
    candidates: [], provisional: [], recommendedCandidateId: null,
    limits: { dailyWorkloadLimitMinutes: 35, availability: {
      unavailableDates: [], unavailableWeekdays: [], workload: { status: 'LIMITED', minutes: 50 },
    } },
  };
  const individual = recoveryResultSummary(result, false);
  assert.deepEqual(individual.stepFailures?.map(({ name, requiredDates, availableDates }) => [name, requiredDates, availableDates]),
    [['Weekly review', 2, undefined]]);
  assert.match(individual.stepFailures![0].details[0], /45 minutes.*35 minutes.*deselect this step/);
  const combined = recoveryResultSummary({ ...result, ruleReasons: ['workload_capacity'] }, false);
  assert.equal(combined.stepFailures, undefined);
  assert.match(combined.messages[0], /selected activities and existing schedule together.*daily time limit/);
});

test('unverified proposals explain conflicts without attributing them to individual steps', () => {
  const result: RecoveryPlans = {
    canPlan: true, snapshot: { asOf: '2026-12-02', goal: { deadline: '2027-01-05' }, steps: [
      { id: 's1', text: 'Weekly review', taskDurationMinutes: null, schedule: { type: 'repeat', repeat: 'weekly' } },
      { id: 's2', text: 'Background class', taskDurationMinutes: 30, schedule: { type: 'none' },
        occurrenceStatus: 'ambiguous', ambiguity: 'weekly_missing_weekday' },
    ] },
    eligible: moves, moves: [], scope: { missedWindowDays: 14, olderMissesNotAssessed: false },
    outcome: 'INSUFFICIENT_INFORMATION', ruleReasons: ['ambiguous_schedule', 'missing_activity_duration'],
    candidates: [], provisional: [], recommendedCandidateId: null,
    diagnostics: [
      { status: 'candidate', verdict: 'FAIL', notEvaluated: ['SCHEDULE_KNOWN'],
        violationCodes: ['SAME_STEP_DATE_OCCUPIED', 'UNAVAILABLE_DATE', 'WORKLOAD_EXCEEDED', 'AFTER_DEADLINE'] },
      { status: 'candidate', verdict: 'FAIL', notEvaluated: [], violationCodes: ['UNAVAILABLE_DATE', 'DUPLICATE_OCCURRENCE', 'TIME_CONFLICT'] },
      { status: 'candidate', verdict: 'UNKNOWN', notEvaluated: [], violationCodes: ['PAST_DATE'] },
    ],
  };
  const summary = recoveryResultSummary(result, false);
  assert.equal(summary.label, 'SEARCH FAILED');
  assert.deepEqual(summary.stepFailures?.map(({ name, requiredDates }) => [name, requiredDates]),
    [['Background class', undefined], ['Weekly review', 2]]);
  assert.match(summary.stepFailures![0].details[0], /needs a weekday/);
  assert.match(summary.stepFailures![1].details[0], /unknown duration/);
  assert.match(summary.messages.join(' '), /cannot be verified.*"No limit".*remaining constraints still apply/);
  assert.doesNotMatch(summary.stepFailures!.flatMap(step => step.details).join(' '), /set a duration|edit/i);
  assert.equal(summary.rejectedProposalDetails?.length, 4);
  assert.match(summary.rejectedProposalDetails![0], /same step twice on one date/);
  assert.match(summary.rejectedProposalDetails![1], /unavailable date/);
  assert.match(summary.rejectedProposalDetails![2], /exceeded the daily time limit/);
  assert.match(summary.rejectedProposalDetails![3], /after the goal deadline/);
  assert.doesNotMatch(summary.rejectedProposalDetails!.join(' '), /review|fewer|edit/i);
});

test('workload guidance connects unknown durations to relevant existing activities', () => {
  const result: RecoveryPlans = {
    canPlan: true,
    snapshot: { asOf: '2026-12-02', goal: { deadline: '2026-12-06' }, steps: [
      { id: 's1', text: 'Weekly review', taskDurationMinutes: 30, schedule: { type: 'repeat', repeat: 'weekly' } },
      { id: 'existing', text: 'Background class', taskDurationMinutes: null, schedule: { type: 'repeat', repeat: 'daily' } },
      { id: 'blocked', text: 'Unavailable activity', taskDurationMinutes: null, schedule: { type: 'once', due: '2026-12-05' } },
      { id: 'past', text: 'Past activity', taskDurationMinutes: null, schedule: { type: 'once', due: '2026-12-01' } },
    ], occurrences: [
      { stepId: 'existing', date: '2026-12-04', status: 'FUTURE' },
      { stepId: 'blocked', date: '2026-12-05', status: 'FUTURE' },
      { stepId: 'past', date: '2026-12-01', status: 'DONE' },
    ] },
    eligible: moves, moves: [], scope: { missedWindowDays: 14, olderMissesNotAssessed: false },
    outcome: 'INSUFFICIENT_INFORMATION', ruleReasons: ['unknown_existing_workload'],
    candidates: [], provisional: [], recommendedCandidateId: null,
    limits: { availability: { unavailableDates: ['2026-12-05'], unavailableWeekdays: [], workload: { status: 'LIMITED', minutes: 45 } } },
  };
  const summary = recoveryResultSummary(result, false);
  assert.deepEqual(summary.stepFailures?.map(step => step.name), ['Background class']);
  assert.match(summary.messages[0], /daily time limit cannot be verified.*"No limit"/);

  const provisional = { ...verified, verification: {
    ...verified.verification, dateVerdict: 'UNKNOWN' as const, notEvaluated: ['WORKLOAD'],
  } };
  const proposalSummary = recoveryResultSummary({ ...result, ruleReasons: [], provisional: [provisional] }, false);
  assert.deepEqual(proposalSummary.stepFailures?.map(step => step.name), ['Background class']);
  const noKnownLimit = recoveryResultSummary({
    ...result, ruleReasons: [], limits: undefined, diagnostics: [{ status: 'candidate', notEvaluated: ['WORKLOAD'] }],
  }, false);
  assert.deepEqual(noKnownLimit.messages, ['Daily workload could not be verified.']);
  assert.equal(noKnownLimit.stepFailures, undefined);
});

test('step month and pagination preserve moved misses, actual recovery dates and unaffected weekly dates', () => {
  const step: ScheduleStep = { repeat: 'weekly', repeatDay: 1, recoveryMoves: moves.map(row => ({
    ...row, missedDate: row.missedDate + 'T00:00:00.000Z', recoveryDate: row.recoveryDate + 'T00:00:00.000Z',
  })) };
  const window = { start: '2026-11-16', end: '2026-12-14', today: '2026-12-02', archived: false, done: new Set(['2026-12-02']) };
  assert.equal(classifyDate(step, window, '2026-11-23'), 'MISSED');
  assert.equal(classifyDate(step, window, '2026-12-02'), 'DONE');
  assert.equal(monthDays(step, window, 2026, 12)[3].status, 'FUTURE');
  assert.deepEqual(pageOccurrences({ step, window, direction: 'history', limit: 3 }).items, [
    { date: '2026-12-02', status: 'DONE', recovery: 'target' },
    { date: '2026-11-30', status: 'MISSED' },
    { date: '2026-11-23', status: 'MISSED', recovery: 'source' },
  ]);
  assert.deepEqual(pageOccurrences({ step, window, direction: 'upcoming', limit: 2 }).items, [
    { date: '2026-12-04', status: 'FUTURE', recovery: 'target' },
    { date: '2026-12-07', status: 'FUTURE' },
  ]);
});
