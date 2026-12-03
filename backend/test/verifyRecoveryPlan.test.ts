import assert from 'node:assert/strict';
import test from 'node:test';

import { buildProgressSnapshot, type ProgressSnapshot } from '../src/goals/progressSnapshot.ts';
import {
  verifyRecoveryPlan,
  type RecoveryActivity,
  type RecoveryConstraints,
  type RecoveryPlan,
} from '../src/goals/verifyRecoveryPlan.ts';

function guitarSnapshot(partial?: { deadline?: string | null; asOf?: string; extraSteps?: ProgressSnapshot['steps'] }): ProgressSnapshot {
  const built = buildProgressSnapshot({
    goal: {
      id: 'goal-1',
      title: 'Practice guitar',
      createdAt: '2026-11-17',
      deadline: partial?.deadline === undefined ? '2026-11-28' : partial.deadline,
      completed: false,
      failedAt: null,
    },
    asOf: partial?.asOf ?? '2026-11-21',
    steps: [
      {
        id: 'scales',
        order: 0,
        text: 'Play scales',
        description: null,
        dueAt: null,
        repeat: 'daily',
        repeatDay: null,
        repeatMonth: null,
      },
      {
        id: 'song',
        order: 1,
        text: 'Record one song',
        description: null,
        dueAt: '2026-11-27',
        repeat: null,
        repeatDay: null,
        repeatMonth: null,
      },
    ],
    completions: [{ stepId: 'scales', date: '2026-11-19' }],
  });
  if (!partial?.extraSteps) return built;
  return { ...built, steps: [...built.steps, ...partial.extraSteps] };
}

function activity(partial: RecoveryActivity): RecoveryActivity {
  return partial;
}

function timed(partial: RecoveryActivity): RecoveryActivity {
  return { durationMinutes: 20, startMinuteOfDay: 8 * 60, ...partial };
}

const limits: RecoveryConstraints = { dailyWorkloadLimitMinutes: 60 };

function codes(result: { violations: { code: string }[] }) {
  return result.violations.map(item => item.code);
}

test('a missed day can be recovered later without dropping the reported completion', () => {
  const result = verifyRecoveryPlan(
    guitarSnapshot(),
    {
      goalId: 'goal-1',
      activities: [
        timed({ activityId: 'done', stepId: 'scales', date: '2026-11-19' }),
        timed({ activityId: 'recover', stepId: 'scales', date: '2026-11-22', startMinuteOfDay: 9 * 60 }),
        timed({ activityId: 'song', stepId: 'song', date: '2026-11-27', startMinuteOfDay: 18 * 60 }),
      ],
    },
    limits
  );

  assert.equal(result.verdict, 'PASS');
  assert.deepEqual(result.violations, []);
  assert.deepEqual(result.notEvaluated, []);
  assert.equal(result.progressMeaning, 'self_report_not_verified_achievement');
  assert.equal(result.checks.every(check => check.status === 'PASS'), true);
});

test('leaving an unedited step out of the plan keeps its DONE occurrence', () => {
  const snapshot = guitarSnapshot();
  snapshot.steps[0].taskDurationMinutes = 20;
  const result = verifyRecoveryPlan(
    snapshot,
    {
      goalId: 'goal-1',
      activities: [timed({ activityId: 'song', stepId: 'song', date: '2026-11-27', startMinuteOfDay: 18 * 60 })],
    },
    limits
  );
  assert.equal(result.verdict, 'PASS');
  assert.equal(codes(result).includes('DONE_DROPPED'), false);
});

test('moving work past the deadline fails', () => {
  const result = verifyRecoveryPlan(
    guitarSnapshot(),
    {
      goalId: 'goal-1',
      activities: [
        timed({ activityId: 'done', stepId: 'scales', date: '2026-11-19' }),
        timed({ activityId: 'late', stepId: 'scales', date: '2026-11-29' }),
      ],
    },
    limits
  );
  assert.equal(result.verdict, 'FAIL');
  assert.ok(codes(result).includes('AFTER_DEADLINE'));
});

test('a plan that edits a step must keep every DONE date', () => {
  const result = verifyRecoveryPlan(
    guitarSnapshot(),
    {
      goalId: 'goal-1',
      activities: [timed({ activityId: 'recover', stepId: 'scales', date: '2026-11-22' })],
    },
    limits
  );
  assert.equal(result.verdict, 'FAIL');
  assert.deepEqual(codes(result), ['DONE_DROPPED']);
});

test('unknown, duplicate, and malformed activities fail', () => {
  const plan: RecoveryPlan = {
    goalId: 'other-goal',
    activities: [
      timed({ activityId: 'a', stepId: 'missing', date: '2026-11-22' }),
      timed({ activityId: 'a', stepId: 'scales', date: '2026-11-22' }),
      timed({ activityId: 'b', stepId: 'scales', date: '2026-11-22' }),
      timed({ activityId: 'e', stepId: 'scales', date: '2026-11-22' }),
      timed({ activityId: 'c', stepId: 'scales', date: '2026-02-31' }),
      timed({ activityId: 'd', stepId: 'scales', date: '2026-11-23', durationMinutes: 0 }),
    ],
  };
  const result = verifyRecoveryPlan(guitarSnapshot(), plan, limits);
  assert.equal(result.verdict, 'FAIL');
  for (const code of ['GOAL_MISMATCH', 'UNKNOWN_STEP', 'DUPLICATE_ACTIVITY', 'DUPLICATE_OCCURRENCE', 'MALFORMED_DATE', 'MALFORMED_ACTIVITY']) {
    assert.ok(codes(result).includes(code), code);
  }
});

test('a new activity on a missed past date fails, while the DONE date may stay', () => {
  const result = verifyRecoveryPlan(
    guitarSnapshot(),
    {
      goalId: 'goal-1',
      activities: [
        timed({ activityId: 'done', stepId: 'scales', date: '2026-11-19' }),
        timed({ activityId: 'missed', stepId: 'scales', date: '2026-11-20' }),
      ],
    },
    limits
  );
  assert.equal(result.verdict, 'FAIL');
  assert.deepEqual(codes(result), ['PAST_DATE']);
});

test('workload overload fails only from explicit durations and a daily limit', () => {
  const result = verifyRecoveryPlan(
    guitarSnapshot(),
    {
      goalId: 'goal-1',
      activities: [
        timed({ activityId: 'done', stepId: 'scales', date: '2026-11-19', durationMinutes: 20 }),
        timed({ activityId: 'scales-day', stepId: 'scales', date: '2026-11-22', durationMinutes: 40, startMinuteOfDay: 8 * 60 }),
        timed({ activityId: 'song-day', stepId: 'song', date: '2026-11-22', durationMinutes: 30, startMinuteOfDay: 18 * 60 }),
        timed({ activityId: 'song', stepId: 'song', date: '2026-11-27', durationMinutes: 20, startMinuteOfDay: 18 * 60 }),
      ],
    },
    { dailyWorkloadLimitMinutes: 60 }
  );
  assert.equal(result.verdict, 'FAIL');
  assert.deepEqual(codes(result), ['WORKLOAD_EXCEEDED']);
});

test('overlapping explicit time slots fail', () => {
  const result = verifyRecoveryPlan(
    guitarSnapshot(),
    {
      goalId: 'goal-1',
      activities: [
        timed({ activityId: 'done', stepId: 'scales', date: '2026-11-19' }),
        timed({ activityId: 'scales-day', stepId: 'scales', date: '2026-11-22', durationMinutes: 60, startMinuteOfDay: 8 * 60 }),
        timed({ activityId: 'song-day', stepId: 'song', date: '2026-11-22', durationMinutes: 60, startMinuteOfDay: 8 * 60 + 30 }),
        timed({ activityId: 'song', stepId: 'song', date: '2026-11-27', startMinuteOfDay: 18 * 60 }),
      ],
    },
    { dailyWorkloadLimitMinutes: 180 }
  );
  assert.equal(result.verdict, 'FAIL');
  assert.deepEqual(codes(result), ['TIME_CONFLICT']);
});

test('missing duration and workload data are UNKNOWN, not PASS', () => {
  const result = verifyRecoveryPlan(guitarSnapshot(), {
    goalId: 'goal-1',
    activities: [
      activity({ activityId: 'done', stepId: 'scales', date: '2026-11-19' }),
      activity({ activityId: 'recover', stepId: 'scales', date: '2026-11-22' }),
    ],
  });
  assert.equal(result.verdict, 'UNKNOWN');
  assert.deepEqual(result.violations, []);
  assert.ok(result.notEvaluated.some(check => check.code === 'TIME_CONFLICT'));
  assert.ok(result.notEvaluated.some(check => check.code === 'WORKLOAD'));
  assert.equal(result.checks.some(check => check.status === 'PASS' && check.code === 'DEADLINE'), true);
});

test('an ambiguous step cannot be treated as a feasible schedule', () => {
  const snapshot = guitarSnapshot();
  snapshot.steps.push({
    id: 'loose',
    order: 2,
    text: 'Sometime',
    description: null,
    schedule: { type: 'none' },
    occurrenceStatus: 'ambiguous',
    ambiguity: 'weekly_missing_weekday',
  });
  const unknown = verifyRecoveryPlan(
    snapshot,
    {
      goalId: 'goal-1',
      activities: [timed({ activityId: 'loose', stepId: 'loose', date: '2026-11-23', startMinuteOfDay: 10 * 60 })],
    },
    limits
  );
  assert.equal(unknown.verdict, 'UNKNOWN');
  assert.deepEqual(unknown.violations, []);
  assert.ok(unknown.notEvaluated.some(check => check.code === 'SCHEDULE_KNOWN'));

  const failed = verifyRecoveryPlan(
    snapshot,
    {
      goalId: 'goal-1',
      activities: [timed({ activityId: 'loose', stepId: 'loose', date: '2026-11-18', startMinuteOfDay: 10 * 60 })],
    },
    limits
  );
  assert.equal(failed.verdict, 'FAIL');
  assert.ok(codes(failed).includes('PAST_DATE'));
  assert.ok(failed.notEvaluated.some(check => check.code === 'SCHEDULE_KNOWN'));
});

test('no date is both today-or-later and on or before an already passed deadline', () => {
  const result = verifyRecoveryPlan(
    guitarSnapshot({ deadline: '2026-11-20', asOf: '2026-11-21' }),
    {
      goalId: 'goal-1',
      activities: [
        timed({ activityId: 'done', stepId: 'scales', date: '2026-11-19' }),
        timed({ activityId: 'today', stepId: 'scales', date: '2026-11-21' }),
      ],
    },
    limits
  );
  assert.equal(result.verdict, 'FAIL');
  assert.ok(codes(result).includes('NO_FEASIBLE_DATE'));
  assert.ok(codes(result).includes('AFTER_DEADLINE'));
});

const openAvailability = {
  unavailableWeekdays: [] as number[],
  unavailableDates: [] as string[],
  workload: { status: 'UNRESTRICTED' as const },
};

test('date verdict ignores overlap and still rejects an open date constraint', () => {
  const dated = verifyRecoveryPlan(
    guitarSnapshot(),
    {
      goalId: 'goal-1',
      activities: [
        activity({ activityId: 'done', stepId: 'scales', date: '2026-11-19', durationMinutes: 20 }),
        activity({ activityId: 'recover', stepId: 'scales', date: '2026-11-22', durationMinutes: 20 }),
      ],
    },
    limits
  );
  assert.equal(dated.dateVerdict, 'PASS');
  assert.equal(dated.timeVerdict, 'UNKNOWN');
  assert.equal(dated.verdict, 'UNKNOWN');

  const overlap = verifyRecoveryPlan(
    guitarSnapshot(),
    {
      goalId: 'goal-1',
      activities: [
        timed({ activityId: 'done', stepId: 'scales', date: '2026-11-19' }),
        timed({ activityId: 'scales-day', stepId: 'scales', date: '2026-11-22', durationMinutes: 20, startMinuteOfDay: 8 * 60 }),
        timed({ activityId: 'song-day', stepId: 'song', date: '2026-11-22', durationMinutes: 20, startMinuteOfDay: 8 * 60 }),
        timed({ activityId: 'song', stepId: 'song', date: '2026-11-27' }),
      ],
    },
    limits
  );
  assert.equal(overlap.dateVerdict, 'PASS');
  assert.equal(overlap.timeVerdict, 'FAIL');
  assert.equal(overlap.verdict, 'FAIL');

  const openLimit = verifyRecoveryPlan(
    guitarSnapshot(),
    {
      goalId: 'goal-1',
      activities: [
        timed({ activityId: 'done', stepId: 'scales', date: '2026-11-19' }),
        timed({ activityId: 'recover', stepId: 'scales', date: '2026-11-22' }),
      ],
    },
    {}
  );
  assert.equal(openLimit.dateVerdict, 'UNKNOWN');
  assert.equal(openLimit.timeVerdict, 'PASS');
  assert.equal(openLimit.checks.find(check => check.code === 'WORKLOAD')?.status, 'NOT_EVALUATED');
});

test('date checks pass while a missing start time leaves overlap unverified', () => {
  const result = verifyRecoveryPlan(
    guitarSnapshot(),
    {
      goalId: 'goal-1',
      activities: [
        activity({ activityId: 'done', stepId: 'scales', date: '2026-11-19', durationMinutes: 20 }),
        activity({ activityId: 'recover', stepId: 'scales', date: '2026-11-22', durationMinutes: 20 }),
      ],
    },
    limits
  );
  assert.equal(result.verdict, 'UNKNOWN');
  assert.deepEqual(result.violations, []);
  assert.equal(result.checks.find(check => check.code === 'DEADLINE')?.status, 'PASS');
  assert.equal(result.checks.find(check => check.code === 'WORKLOAD')?.status, 'PASS');
  assert.equal(result.checks.find(check => check.code === 'TIME_CONFLICT')?.status, 'NOT_EVALUATED');
});

test('step duration, existing workload, availability, and required recovery are judged', () => {
  const snapshot = buildProgressSnapshot({
    goal: { id: 'goal-1', title: 'Practice guitar', createdAt: '2026-11-17', deadline: '2026-11-28', completed: false, failedAt: null },
    asOf: '2026-11-21',
    steps: [
      { id: 'scales', order: 0, text: 'Play scales', description: null, dueAt: null, repeat: 'daily', repeatDay: null, repeatMonth: null, durationMinutes: 40 },
      { id: 'anchor', order: 1, text: 'Anchor', description: null, dueAt: '2026-11-22', repeat: null, repeatDay: null, repeatMonth: null, durationMinutes: 30 },
    ],
    completions: [{ stepId: 'scales', date: '2026-11-19' }],
  });
  const kept = activity({ activityId: 'done', stepId: 'scales', date: '2026-11-19', durationMinutes: 40, startMinuteOfDay: 8 * 60 });
  const mismatch = verifyRecoveryPlan(snapshot, {
    goalId: 'goal-1',
    activities: [kept, activity({ activityId: 'recover', stepId: 'scales', date: '2026-11-24', durationMinutes: 15, startMinuteOfDay: 10 * 60 })],
  }, { ...limits, requiredRecovery: [{ stepId: 'scales', missedDate: '2026-11-20' }] });
  assert.equal(mismatch.verdict, 'FAIL');
  assert.deepEqual(codes(mismatch), ['DURATION_MISMATCH']);

  const crowded = verifyRecoveryPlan(snapshot, {
    goalId: 'goal-1',
    activities: [kept, activity({ activityId: 'recover', stepId: 'scales', date: '2026-11-22', durationMinutes: 40, startMinuteOfDay: 10 * 60 })],
  }, { ...limits, requiredRecovery: [{ stepId: 'scales', missedDate: '2026-11-20' }] });
  assert.equal(crowded.verdict, 'FAIL');
  assert.deepEqual(codes(crowded), ['WORKLOAD_EXCEEDED']);

  const blocked = verifyRecoveryPlan(snapshot, {
    goalId: 'goal-1',
    activities: [kept, activity({ activityId: 'recover', stepId: 'scales', date: '2026-11-21', durationMinutes: 40, startMinuteOfDay: 10 * 60 })],
  }, {
    ...limits,
    requiredRecovery: [{ stepId: 'scales', missedDate: '2026-11-20' }],
    availability: { unavailableWeekdays: [6], unavailableDates: ['2026-11-23'], workload: { status: 'LIMITED', minutes: 60 } },
  });
  assert.equal(blocked.verdict, 'FAIL');
  assert.deepEqual(codes(blocked), ['UNAVAILABLE_DATE']);

  const missing = verifyRecoveryPlan(snapshot, {
    goalId: 'goal-1',
    activities: [kept],
  }, { ...limits, requiredRecovery: [{ stepId: 'scales', missedDate: '2026-11-20' }] });
  assert.deepEqual(codes(missing), ['REQUIRED_MISSING']);
  const duplicated = verifyRecoveryPlan(snapshot, {
    goalId: 'goal-1',
    activities: [
      kept,
      activity({ activityId: 'one', stepId: 'scales', date: '2026-11-24', durationMinutes: 40, startMinuteOfDay: 8 * 60 }),
      activity({ activityId: 'two', stepId: 'scales', date: '2026-11-25', durationMinutes: 40, startMinuteOfDay: 8 * 60 }),
    ],
  }, { ...limits, requiredRecovery: [{ stepId: 'scales', missedDate: '2026-11-20' }, { stepId: 'scales', missedDate: '2026-11-20' }] });
  assert.ok(codes(duplicated).includes('REQUIRED_DUPLICATE'));
});

test('an explicit empty recovery passes and incomplete availability does not', () => {
  const snapshot = buildProgressSnapshot({
    goal: { id: 'goal-1', title: 'Practice guitar', createdAt: '2026-11-17', deadline: '2026-11-28', completed: false, failedAt: null },
    asOf: '2026-11-21',
    steps: [
      { id: 'scales', order: 0, text: 'Play scales', description: null, dueAt: null, repeat: 'daily', repeatDay: null, repeatMonth: null, durationMinutes: 20 },
    ],
    completions: [],
  });
  const empty = verifyRecoveryPlan(snapshot, { goalId: 'goal-1', activities: [] }, {
    dailyWorkloadLimitMinutes: 60,
    availability: openAvailability,
    requiredRecovery: [],
  });
  assert.equal(empty.verdict, 'PASS');
  assert.deepEqual(empty.violations, []);
  assert.deepEqual(empty.notEvaluated, []);

  const ambiguous = guitarSnapshot();
  ambiguous.steps.push({
    id: 'loose',
    order: 2,
    text: 'Sometime',
    description: null,
    schedule: { type: 'none' },
    occurrenceStatus: 'ambiguous',
    ambiguity: 'weekly_missing_weekday',
  });
  const unclear = verifyRecoveryPlan(ambiguous, { goalId: 'goal-1', activities: [] }, {
    ...limits,
    availability: openAvailability,
    requiredRecovery: [],
  });
  assert.equal(unclear.verdict, 'UNKNOWN');
  assert.equal(unclear.checks.find(check => check.code === 'SCHEDULE_KNOWN')?.status, 'NOT_EVALUATED');
  assert.equal(unclear.checks.some(check => check.code === 'SCHEDULE_KNOWN' && check.status === 'PASS'), false);

  const unspecified = verifyRecoveryPlan(snapshot, { goalId: 'goal-1', activities: [] }, {
    dailyWorkloadLimitMinutes: 60,
    availability: null,
    requiredRecovery: null,
  });
  assert.equal(unspecified.verdict, 'UNKNOWN');
  assert.equal(unspecified.checks.find(check => check.code === 'AVAILABILITY')?.status, 'NOT_EVALUATED');
  assert.equal(unspecified.checks.find(check => check.code === 'REQUIRED_RECOVERY')?.status, 'NOT_EVALUATED');
});

test('a goal with no deadline does not pass the deadline check', () => {
  const result = verifyRecoveryPlan(
    guitarSnapshot({ deadline: null }),
    {
      goalId: 'goal-1',
      activities: [
        timed({ activityId: 'done', stepId: 'scales', date: '2026-11-19' }),
        timed({ activityId: 'recover', stepId: 'scales', date: '2026-11-22' }),
      ],
    },
    limits
  );
  assert.equal(result.verdict, 'UNKNOWN');
  assert.deepEqual(result.violations, []);
  assert.deepEqual(result.notEvaluated.map(check => check.code), ['DEADLINE']);
});

const workloadDate = '2026-11-22';
const openWorkload = { unavailableDates: [], unavailableWeekdays: [], workload: { status: 'UNRESTRICTED' as const } };

for (const { recovered, existing, limit, expected } of [
  { recovered: 45, existing: [null], limit: 45, expected: 'FAIL' },
  { recovered: 44, existing: [null], limit: 45, expected: 'NOT_EVALUATED' },
  { recovered: 46, existing: [], limit: 45, expected: 'FAIL' },
  { recovered: 45, existing: [null], limit: null, expected: 'PASS' },
  { recovered: 44, existing: [1], limit: 45, expected: 'PASS' },
  { recovered: 44, existing: [null, null], limit: 45, expected: 'FAIL' },
  { recovered: 43, existing: [null, null], limit: 45, expected: 'NOT_EVALUATED' },
  { recovered: null, existing: [45], limit: 45, expected: 'FAIL' },
  { recovered: null, existing: [null], limit: null, expected: 'PASS' },
] as const) {
  test(`workload ${expected}: recovery ${recovered}, existing [${existing.map(String)}], cap ${limit}`, () => {
    const common = { description: null, repeat: null, repeatDay: null, repeatMonth: null };
    const requiredRecovery = [{ stepId: 'recovery', missedDate: '2026-11-20' }];
    const snapshot = buildProgressSnapshot({
      goal: { id: 'workload', title: 'Workload', createdAt: '2026-11-17', deadline: workloadDate, completed: false, failedAt: null },
      asOf: '2026-11-21',
      steps: [
        { ...common, id: 'recovery', order: 0, text: 'Recovery', dueAt: requiredRecovery[0].missedDate, durationMinutes: recovered },
        ...existing.map((durationMinutes, index) => ({
          ...common, id: `existing-${index}`, order: index + 1, text: 'Existing task', dueAt: workloadDate, durationMinutes,
        })),
      ],
      completions: [],
    });
    const plan = {
      goalId: snapshot.goal.id,
      activities: [{ activityId: 'recovery', stepId: 'recovery', date: workloadDate, durationMinutes: recovered }],
    };
    for (const workloadScope of [undefined, 'recovery_dates'] as const) {
      const result = verifyRecoveryPlan(snapshot, plan, {
        dailyWorkloadLimitMinutes: limit, availability: openWorkload, requiredRecovery, workloadScope,
      });
      assert.equal(result.checks.find(check => check.code === 'WORKLOAD')?.status, expected);
      assert.equal(result.dateVerdict, expected === 'NOT_EVALUATED' ? 'UNKNOWN' : expected);
    }
  });
}

test('the product workload scope ignores existing overload on a completed date that receives no recovery', () => {
  const common = { description: null, repeat: null, repeatDay: null, repeatMonth: null };
  const snapshot = buildProgressSnapshot({
    goal: { id: 'workload', title: 'Workload', createdAt: '2026-11-17', deadline: workloadDate, completed: false, failedAt: null },
    asOf: '2026-11-21',
    steps: [
      { ...common, id: 'recovery', order: 0, text: 'Recovery', dueAt: '2026-11-20', durationMinutes: 20 },
      { ...common, id: 'background', order: 1, text: 'Background', dueAt: '2026-11-21', durationMinutes: 35 },
    ],
    completions: [{ stepId: 'background', date: '2026-11-21' }],
  });
  const plan = {
    goalId: snapshot.goal.id, activities: [
      { activityId: 'recovery', stepId: 'recovery', date: workloadDate },
    ],
  };
  const constraints = { dailyWorkloadLimitMinutes: 20, requiredRecovery: [{ stepId: 'recovery', missedDate: '2026-11-20' }] };
  assert.ok(codes(verifyRecoveryPlan(snapshot, plan, constraints)).includes('WORKLOAD_EXCEEDED'));
  assert.equal(verifyRecoveryPlan(snapshot, plan, { ...constraints, workloadScope: 'recovery_dates' }).dateVerdict, 'PASS');
});
