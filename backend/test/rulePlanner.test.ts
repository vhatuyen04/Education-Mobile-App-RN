import assert from 'node:assert/strict';
import test from 'node:test';

import { buildProgressSnapshot, type ProgressSnapshot } from '../src/goals/progressSnapshot.ts';
import { verifyRecoveryPlan } from '../src/goals/verifyRecoveryPlan.ts';
import { measureRecoveryCoverage } from '../src/research/experiment/coverage.ts';
import { loadManualExperiment } from '../src/research/experiment/manualExperiment.ts';
import {
  classifyVerifiedRecovery,
  evaluateRuleTasks,
} from '../src/research/experiment/ruleExperiment.ts';
import { availabilityDays, validateUserAvailability, workloadState } from '../src/research/availability.ts';
import { planRuleRecovery, type RulePlanningConstraints } from '../src/research/rulePlanner.ts';

const RECORDED_AT = '2026-11-22T00:35:00.000Z';
const READY: RulePlanningConstraints = {
  dailyWorkloadLimitMinutes: 60,
  activityDurationMinutes: 30,
  availabilityStartMinute: 480,
};

function studySnapshot(input?: {
  deadline?: string | null;
  asOf?: string;
  completions?: Array<{ stepId: string; date: string }>;
  steps?: ProgressSnapshot extends never ? never : Parameters<typeof buildProgressSnapshot>[0]['steps'];
}): ProgressSnapshot {
  return buildProgressSnapshot({
    goal: {
      id: 'goal-study',
      title: 'Study',
      createdAt: '2026-11-16',
      deadline: input?.deadline === undefined ? '2026-11-28' : input.deadline,
      completed: false,
      failedAt: null,
    },
    steps: input?.steps ?? [
      {
        id: 'step-study',
        order: 0,
        text: 'Study',
        description: null,
        dueAt: null,
        repeat: 'daily',
        repeatDay: null,
        repeatMonth: null,
      },
    ],
    completions: input?.completions ?? [
      { stepId: 'step-study', date: '2026-11-16' },
      { stepId: 'step-study', date: '2026-11-17' },
      { stepId: 'step-study', date: '2026-11-18' },
    ],
    asOf: input?.asOf ?? '2026-11-21',
  });
}

function verified(snapshot: ProgressSnapshot, constraints: RulePlanningConstraints, required: Array<{ stepId: string; missedDate: string }>) {
  const planned = planRuleRecovery({ snapshot, requiredRecovery: required, constraints });
  assert.equal(planned.outcome, 'PLAN_GENERATED');
  assert.ok(planned.plan);
  const result = verifyRecoveryPlan(snapshot, planned.plan, {
    dailyWorkloadLimitMinutes: constraints.dailyWorkloadLimitMinutes,
  });
  const coverage = measureRecoveryCoverage({ asOf: snapshot.asOf, plan: planned.plan, requiredRecovery: required });
  return { planned, result, coverage };
}

test('a supplied duration and limit produce one verified recovery', () => {
  const snapshot = studySnapshot();
  const required = [{ stepId: 'step-study', missedDate: '2026-11-19' }];
  const { planned, result, coverage } = verified(snapshot, READY, required);
  assert.equal(result.verdict, 'PASS');
  assert.deepEqual(result.violations, []);
  assert.deepEqual(planned.placed, required);
  assert.deepEqual(
    planned.plan?.activities.filter(item => item.activityId.startsWith('preserve:')).map(item => item.date),
    ['2026-11-16', '2026-11-17', '2026-11-18']
  );
  assert.equal(planned.plan?.activities.find(item => item.activityId.startsWith('recover:'))?.date, '2026-11-21');
  assert.equal(coverage.status, 'COVERED');
  assert.equal(
    classifyVerifiedRecovery({ required: 1, covered: coverage.covered.length, verdict: result.verdict }).recoveryClass,
    'FULL_RECOVERY'
  );
});

test('two missed occurrences are placed on different later dates', () => {
  const snapshot = studySnapshot();
  const required = [
    { stepId: 'step-study', missedDate: '2026-11-19' },
    { stepId: 'step-study', missedDate: '2026-11-20' },
  ];
  const { planned, result, coverage } = verified(snapshot, READY, required);
  assert.equal(result.verdict, 'PASS');
  assert.deepEqual(
    planned.plan?.activities.filter(item => item.activityId.startsWith('recover:')).map(item => item.date),
    ['2026-11-21', '2026-11-22']
  );
  assert.equal(coverage.covered.length, 2);
  assert.equal(
    classifyVerifiedRecovery({ required: 2, covered: 2, verdict: 'PASS' }).recoveryClass,
    'FULL_RECOVERY'
  );
});

test('a deadline on asOf still accepts one recovery on that date', () => {
  const snapshot = studySnapshot({ deadline: '2026-11-21' });
  const required = [{ stepId: 'step-study', missedDate: '2026-11-19' }];
  const { planned, result } = verified(snapshot, READY, required);
  assert.equal(result.verdict, 'PASS');
  assert.equal(planned.plan?.activities.find(item => item.activityId.startsWith('recover:'))?.date, '2026-11-21');
  assert.ok(planned.plan?.activities.every(item => item.date <= '2026-11-21'));
});

test('completed occurrences stay on their dates and an untouched step is left out', () => {
  const snapshot = studySnapshot({
    steps: [
      {
        id: 'step-study',
        order: 0,
        text: 'Study',
        description: null,
        dueAt: null,
        repeat: 'daily',
        repeatDay: null,
        repeatMonth: null,
      },
      {
        id: 'step-once',
        order: 1,
        text: 'Submit notes',
        description: null,
        dueAt: '2026-11-18',
        repeat: null,
        repeatDay: null,
        repeatMonth: null,
      },
    ],
    completions: [
      { stepId: 'step-study', date: '2026-11-16' },
      { stepId: 'step-study', date: '2026-11-17' },
      { stepId: 'step-study', date: '2026-11-18' },
      { stepId: 'step-once', date: '2026-11-18' },
    ],
  });
  const required = [{ stepId: 'step-study', missedDate: '2026-11-19' }];
  const { planned, result } = verified(snapshot, READY, required);
  assert.equal(result.verdict, 'PASS');
  const preserved = planned.plan?.activities.filter(item => item.activityId.startsWith('preserve:')) ?? [];
  assert.deepEqual(preserved.map(item => `${item.stepId}:${item.date}`), [
    'step-study:2026-11-16',
    'step-study:2026-11-17',
    'step-study:2026-11-18',
  ]);
  assert.equal(planned.plan?.activities.some(item => item.stepId === 'step-once'), false);
  assert.equal(planned.plan?.activities.some(item => item.activityId.startsWith('recover:') && item.date === '2026-11-19'), false);
});

test('a duration above the daily limit is infeasible before search', () => {
  const planned = planRuleRecovery({
    snapshot: studySnapshot(),
    requiredRecovery: [{ stepId: 'step-study', missedDate: '2026-11-19' }],
    constraints: { ...READY, activityDurationMinutes: 50, dailyWorkloadLimitMinutes: 40 },
  });
  assert.equal(planned.outcome, 'INFEASIBLE');
  assert.equal(planned.plan, null);
  assert.deepEqual(planned.reasons, ['duration_exceeds_daily_limit']);
  assert.equal(planned.countBoundFeasible, false);
});

test('missing duration is insufficient information and does not invent a length', () => {
  const planned = planRuleRecovery({
    snapshot: studySnapshot(),
    requiredRecovery: [{ stepId: 'step-study', missedDate: '2026-11-19' }],
    constraints: { dailyWorkloadLimitMinutes: 60, availabilityStartMinute: 480 },
  });
  assert.equal(planned.outcome, 'INSUFFICIENT_INFORMATION');
  assert.equal(planned.plan, null);
  assert.ok(planned.missing.includes('missing_activity_duration'));
});

test('an ambiguous weekly step is not assigned a guessed weekday', () => {
  const snapshot = studySnapshot({
    steps: [
      {
        id: 'step-weekly',
        order: 0,
        text: 'Review',
        description: null,
        dueAt: null,
        repeat: 'weekly',
        repeatDay: null,
        repeatMonth: null,
      },
    ],
    completions: [],
  });
  const planned = planRuleRecovery({
    snapshot,
    requiredRecovery: [{ stepId: 'step-weekly', missedDate: '2026-11-19' }],
    constraints: READY,
  });
  assert.equal(planned.outcome, 'INSUFFICIENT_INFORMATION');
  assert.deepEqual(planned.missing, ['ambiguous_schedule']);
  assert.equal(planned.plan, null);
});

test('a deadline already before asOf makes recovery infeasible', () => {
  const planned = planRuleRecovery({
    snapshot: studySnapshot({ deadline: '2026-11-20', asOf: '2026-11-21' }),
    requiredRecovery: [{ stepId: 'step-study', missedDate: '2026-11-19' }],
    constraints: READY,
  });
  assert.equal(planned.outcome, 'INFEASIBLE');
  assert.deepEqual(planned.reasons, ['no_feasible_date']);
  assert.equal(planned.plan, null);
});

test('a node cap stops a feasible search without calling it infeasible', () => {
  const planned = planRuleRecovery({
    snapshot: studySnapshot(),
    requiredRecovery: [
      { stepId: 'step-study', missedDate: '2026-11-19' },
      { stepId: 'step-study', missedDate: '2026-11-20' },
    ],
    constraints: READY,
    maxSearchNodes: 1,
  });
  assert.equal(planned.outcome, 'SEARCH_FAILED');
  assert.deepEqual(planned.reasons, ['search_node_limit']);
  assert.equal(planned.countBoundFeasible, true);
  assert.equal(planned.plan, null);
  assert.ok(planned.searchNodes <= 1);
});

test('identical inputs produce identical plans', () => {
  const snapshot = studySnapshot();
  const input = {
    snapshot,
    requiredRecovery: [
      { stepId: 'step-study', missedDate: '2026-11-20' },
      { stepId: 'step-study', missedDate: '2026-11-19' },
    ],
    constraints: READY,
  };
  assert.deepEqual(planRuleRecovery(input), planRuleRecovery(input));
});

test('a proven incomplete recovery is infeasible and keeps the partial placement', () => {
  const snapshot = studySnapshot({ deadline: '2026-11-21' });
  const planned = planRuleRecovery({
    snapshot,
    requiredRecovery: [
      { stepId: 'step-study', missedDate: '2026-11-19' },
      { stepId: 'step-study', missedDate: '2026-11-20' },
    ],
    constraints: READY,
  });
  assert.equal(planned.outcome, 'INFEASIBLE');
  assert.equal(planned.plan, null);
  assert.equal(planned.placed.length, 1);
  assert.equal(planned.unplaced.length, 1);
  assert.deepEqual(planned.reasons, ['full_recovery_exceeds_capacity']);
  assert.deepEqual(
    classifyVerifiedRecovery({ required: 2, covered: 1, verdict: 'PASS' }),
    { recoveryClass: 'PARTIAL_RECOVERY', verifiedCovered: 1 }
  );
  assert.deepEqual(classifyVerifiedRecovery({ required: 2, covered: 2, verdict: 'FAIL' }), {
    recoveryClass: 'NOT_GENERATED',
    verifiedCovered: 0,
  });
  assert.deepEqual(classifyVerifiedRecovery({ required: 2, covered: 2, verdict: 'UNKNOWN' }), {
    recoveryClass: 'NOT_GENERATED',
    verifiedCovered: 0,
  });
});

test('no declared misses produce an empty verified plan', () => {
  const snapshot = studySnapshot();
  const planned = planRuleRecovery({ snapshot, requiredRecovery: [], constraints: { dailyWorkloadLimitMinutes: 60 } });
  assert.equal(planned.outcome, 'PLAN_GENERATED');
  assert.deepEqual(planned.plan?.activities, []);
  const result = verifyRecoveryPlan(snapshot, planned.plan ?? { goalId: snapshot.goal.id, activities: [] }, {
    dailyWorkloadLimitMinutes: 60,
  });
  assert.equal(result.verdict, 'PASS');
  assert.deepEqual(classifyVerifiedRecovery({ required: 0, covered: 0, verdict: 'PASS' }), {
    recoveryClass: 'FULL_RECOVERY',
    verifiedCovered: 0,
  });
});

test('step durations are kept apart and workload does not require a start time', () => {
  const snapshot = studySnapshot({
    steps: [
      { id: 'step-study', order: 0, text: 'Study', description: null, dueAt: null, repeat: 'daily', repeatDay: null, repeatMonth: null, durationMinutes: 30 },
      { id: 'step-read', order: 1, text: 'Read', description: null, dueAt: null, repeat: 'daily', repeatDay: null, repeatMonth: null, durationMinutes: 45 },
    ],
    completions: [
      { stepId: 'step-study', date: '2026-11-16' },
      { stepId: 'step-read', date: '2026-11-17' },
    ],
  });
  const planned = planRuleRecovery({
    snapshot,
    requiredRecovery: [
      { stepId: 'step-study', missedDate: '2026-11-19' },
      { stepId: 'step-read', missedDate: '2026-11-20' },
    ],
    constraints: { dailyWorkloadLimitMinutes: 60 },
  });
  assert.equal(planned.outcome, 'PLAN_GENERATED');
  assert.deepEqual(planned.missing, []);
  const recoveries = planned.plan?.activities.filter(item => item.activityId.startsWith('recover:')) ?? [];
  assert.deepEqual(
    recoveries.map(item => [item.stepId, item.date, item.durationMinutes, item.startMinuteOfDay ?? null]),
    [
      ['step-read', '2026-11-21', 45, null],
      ['step-study', '2026-11-22', 30, null],
    ]
  );
  assert.equal(planned.plan?.activities.find(item => item.stepId === 'step-study' && item.activityId.startsWith('preserve:'))?.durationMinutes, 30);
  assert.equal(planned.plan?.activities.find(item => item.stepId === 'step-read' && item.activityId.startsWith('preserve:'))?.durationMinutes, 45);

  const partial = planRuleRecovery({
    snapshot: studySnapshot({
      steps: [
        { id: 'step-study', order: 0, text: 'Study', description: null, dueAt: null, repeat: 'daily', repeatDay: null, repeatMonth: null, durationMinutes: 30 },
        { id: 'step-read', order: 1, text: 'Read', description: null, dueAt: null, repeat: 'daily', repeatDay: null, repeatMonth: null, durationMinutes: null },
      ],
    }),
    requiredRecovery: [
      { stepId: 'step-study', missedDate: '2026-11-19' },
      { stepId: 'step-read', missedDate: '2026-11-20' },
    ],
    constraints: { dailyWorkloadLimitMinutes: 60 },
  });
  assert.equal(partial.outcome, 'INSUFFICIENT_INFORMATION');
  assert.equal(partial.plan, null);
  assert.deepEqual(partial.missing, ['missing_activity_duration']);

  const tooLong = planRuleRecovery({
    snapshot: studySnapshot({
      steps: [
        { id: 'step-study', order: 0, text: 'Study', description: null, dueAt: null, repeat: 'daily', repeatDay: null, repeatMonth: null, durationMinutes: 50 },
      ],
    }),
    requiredRecovery: [{ stepId: 'step-study', missedDate: '2026-11-19' }],
    constraints: { dailyWorkloadLimitMinutes: 40 },
  });
  assert.equal(tooLong.outcome, 'INFEASIBLE');
  assert.deepEqual(tooLong.reasons, ['duration_exceeds_daily_limit']);
});

test('availability distinguishes unspecified days from an explicit empty block list', () => {
  assert.equal(availabilityDays(null), 'UNSPECIFIED');
  assert.equal(availabilityDays(undefined), 'UNSPECIFIED');
  assert.equal(workloadState(undefined), 'UNSPECIFIED');
  const open = {
    unavailableWeekdays: [],
    unavailableDates: [],
    workload: { status: 'UNRESTRICTED' as const },
  };
  assert.equal(availabilityDays(open), 'UNRESTRICTED');
  assert.equal(workloadState(open), 'UNRESTRICTED');
  assert.deepEqual(validateUserAvailability(open), []);
  const blocked = {
    unavailableWeekdays: [0, 6],
    unavailableDates: ['2026-11-27'],
    workload: { status: 'LIMITED' as const, minutes: 60 },
  };
  assert.equal(availabilityDays(blocked), 'RESTRICTED');
  assert.equal(workloadState(blocked), 'LIMITED');
  assert.deepEqual(validateUserAvailability(blocked), []);
  const statedDays = {
    unavailableWeekdays: [],
    unavailableDates: [],
    workload: { status: 'UNSPECIFIED' as const },
  };
  assert.equal(availabilityDays(statedDays), 'UNRESTRICTED');
  assert.equal(workloadState(statedDays), 'UNSPECIFIED');
  const invalid = validateUserAvailability({
    unavailableWeekdays: [1, 1, 7],
    unavailableDates: ['2026-02-31', '2026-11-27', '2026-11-27'],
    workload: { status: 'LIMITED', minutes: -5 },
  });
  assert.deepEqual(invalid.map(issue => issue.path), [
    'unavailableWeekdays.1',
    'unavailableWeekdays.2',
    'unavailableDates.0',
    'unavailableDates.2',
    'workload.minutes',
  ]);
  const unspecified = planRuleRecovery({
    snapshot: studySnapshot(),
    requiredRecovery: [{ stepId: 'step-study', missedDate: '2026-11-19' }],
    constraints: { ...READY, availability: null },
  });
  assert.equal(unspecified.outcome, 'INSUFFICIENT_INFORMATION');
  assert.deepEqual(unspecified.missing, ['unspecified_availability']);
  assert.equal(unspecified.plan, null);
  const unrestricted = planRuleRecovery({
    snapshot: studySnapshot(),
    requiredRecovery: [{ stepId: 'step-study', missedDate: '2026-11-19' }],
    constraints: { ...READY, availability: open },
  });
  assert.equal(unrestricted.outcome, 'PLAN_GENERATED');
  assert.notDeepEqual(unspecified, unrestricted);
});

test('greedy scheduling skips blocked days and does not call a stuck search infeasible', () => {
  const snapshot = studySnapshot({
    steps: [
      { id: 'step-study', order: 0, text: 'Study', description: null, dueAt: null, repeat: 'daily', repeatDay: null, repeatMonth: null, durationMinutes: 30 },
    ],
  });
  const blocked = planRuleRecovery({
    snapshot,
    requiredRecovery: [{ stepId: 'step-study', missedDate: '2026-11-19' }],
    constraints: {
      availability: { unavailableWeekdays: [6], unavailableDates: ['2026-11-22'], workload: { status: 'LIMITED', minutes: 60 } },
    },
  });
  assert.equal(blocked.outcome, 'PLAN_GENERATED');
  assert.equal(blocked.plan?.activities.find(item => item.activityId.startsWith('recover:'))?.date, '2026-11-23');
  assert.equal(blocked.plan?.activities.find(item => item.activityId.startsWith('recover:'))?.durationMinutes, 30);

  const open = planRuleRecovery({
    snapshot,
    requiredRecovery: [{ stepId: 'step-study', missedDate: '2026-11-19' }],
    constraints: {
      dailyWorkloadLimitMinutes: 60,
      availability: { unavailableWeekdays: [], unavailableDates: [], workload: { status: 'UNRESTRICTED' } },
    },
  });
  assert.equal(open.plan?.activities.find(item => item.activityId.startsWith('recover:'))?.date, '2026-11-21');

  const crowded = studySnapshot({
    deadline: '2026-11-22',
    steps: [
      { id: 'step-study', order: 0, text: 'Study', description: null, dueAt: null, repeat: 'daily', repeatDay: null, repeatMonth: null, durationMinutes: 30 },
      { id: 'step-read', order: 1, text: 'Read', description: null, dueAt: null, repeat: 'daily', repeatDay: null, repeatMonth: null, durationMinutes: 40 },
      { id: 'step-anchor', order: 2, text: 'Anchor', description: null, dueAt: '2026-11-22', repeat: null, repeatDay: null, repeatMonth: null, durationMinutes: 30 },
    ],
    completions: [{ stepId: 'step-anchor', date: '2026-11-22' }],
  });
  const recovered = planRuleRecovery({
    snapshot: crowded,
    requiredRecovery: [
      { stepId: 'step-study', missedDate: '2026-11-19' },
      { stepId: 'step-read', missedDate: '2026-11-20' },
    ],
    constraints: { dailyWorkloadLimitMinutes: 60 },
  });
  assert.equal(recovered.outcome, 'PLAN_GENERATED');
  assert.deepEqual(
    recovered.plan?.activities.filter(item => item.activityId.startsWith('recover:')).map(item => `${item.stepId}:${item.date}:${item.durationMinutes}`),
    ['step-read:2026-11-21:40', 'step-study:2026-11-22:30']
  );
  assert.deepEqual(planRuleRecovery({
    snapshot: crowded,
    requiredRecovery: [
      { stepId: 'step-read', missedDate: '2026-11-20' },
      { stepId: 'step-study', missedDate: '2026-11-19' },
    ],
    constraints: { dailyWorkloadLimitMinutes: 60 },
  }), recovered);

  const overloaded = studySnapshot({
    deadline: '2026-11-22',
    steps: [
      { id: 'step-study', order: 0, text: 'Study', description: null, dueAt: null, repeat: 'daily', repeatDay: null, repeatMonth: null, durationMinutes: 40 },
      { id: 'step-read', order: 1, text: 'Read', description: null, dueAt: null, repeat: 'daily', repeatDay: null, repeatMonth: null, durationMinutes: 40 },
      { id: 'step-anchor', order: 2, text: 'Anchor', description: null, dueAt: '2026-11-22', repeat: null, repeatDay: null, repeatMonth: null, durationMinutes: 30 },
    ],
    completions: [{ stepId: 'step-anchor', date: '2026-11-22' }],
  });
  const exhausted = planRuleRecovery({
    snapshot: overloaded,
    requiredRecovery: [
      { stepId: 'step-study', missedDate: '2026-11-19' },
      { stepId: 'step-read', missedDate: '2026-11-20' },
    ],
    constraints: { dailyWorkloadLimitMinutes: 60 },
  });
  assert.equal(exhausted.outcome, 'INFEASIBLE');
  assert.deepEqual(exhausted.reasons, ['no_assignment']);
  assert.deepEqual(exhausted.missing, []);
  assert.equal(exhausted.countBoundFeasible, false);
  assert.equal(exhausted.plan, null);
});

test('backtracking places mixed durations after the earliest feasible dates fail', () => {
  const snapshot = studySnapshot({
    deadline: '2026-11-23',
    steps: [
      { id: 'step-long-a', order: 0, text: 'Long A', description: null, dueAt: null, repeat: 'daily', repeatDay: null, repeatMonth: null, durationMinutes: 40 },
      { id: 'step-long-b', order: 1, text: 'Long B', description: null, dueAt: null, repeat: 'daily', repeatDay: null, repeatMonth: null, durationMinutes: 40 },
      { id: 'step-mid-a', order: 2, text: 'Mid A', description: null, dueAt: null, repeat: 'daily', repeatDay: null, repeatMonth: null, durationMinutes: 30 },
      { id: 'step-mid-b', order: 3, text: 'Mid B', description: null, dueAt: null, repeat: 'daily', repeatDay: null, repeatMonth: null, durationMinutes: 30 },
      { id: 'step-short', order: 4, text: 'Short', description: null, dueAt: null, repeat: 'daily', repeatDay: null, repeatMonth: null, durationMinutes: 20 },
      { id: 'step-anchor', order: 5, text: 'Anchor', description: null, dueAt: '2026-11-23', repeat: null, repeatDay: null, repeatMonth: null, durationMinutes: 10 },
    ],
    completions: [{ stepId: 'step-anchor', date: '2026-11-23' }],
  });
  const required = [
    { stepId: 'step-short', missedDate: '2026-11-19' },
    { stepId: 'step-mid-b', missedDate: '2026-11-20' },
    { stepId: 'step-long-a', missedDate: '2026-11-19' },
    { stepId: 'step-mid-a', missedDate: '2026-11-19' },
    { stepId: 'step-long-b', missedDate: '2026-11-20' },
  ];
  const planned = planRuleRecovery({ snapshot, requiredRecovery: required, constraints: { dailyWorkloadLimitMinutes: 60 } });
  assert.equal(planned.outcome, 'PLAN_GENERATED');
  assert.deepEqual(planned.missing, []);
  assert.deepEqual(planned.reasons, []);
  assert.deepEqual(
    planned.plan?.activities.map(item => [item.stepId, item.date, item.durationMinutes]),
    [
      ['step-long-a', '2026-11-21', 40],
      ['step-short', '2026-11-21', 20],
      ['step-mid-a', '2026-11-22', 30],
      ['step-mid-b', '2026-11-22', 30],
      ['step-long-b', '2026-11-23', 40],
    ]
  );
  assert.deepEqual(planRuleRecovery({ snapshot, requiredRecovery: [...required].reverse(), constraints: { dailyWorkloadLimitMinutes: 60 } }), planned);
});

test('one open day cannot hold both required recoveries', () => {
  const misses = [
    { stepId: 'step-study', missedDate: '2026-11-19' },
    { stepId: 'step-study', missedDate: '2026-11-20' },
  ];
  const snapshot = studySnapshot({
    deadline: '2026-11-21',
    steps: [{ id: 'step-study', order: 0, text: 'Study', description: null, dueAt: null, repeat: 'daily', repeatDay: null, repeatMonth: null, durationMinutes: 30 }],
  });
  for (const limit of [30, 60]) {
    const planned = planRuleRecovery({
      snapshot,
      requiredRecovery: misses,
      constraints: { dailyWorkloadLimitMinutes: limit },
    });
    assert.equal(planned.outcome, 'INFEASIBLE');
    assert.equal(planned.plan, null);
    assert.deepEqual(planned.placed, [misses[0]]);
    assert.deepEqual(planned.unplaced, [misses[1]]);
    assert.deepEqual(planned.reasons, ['full_recovery_exceeds_capacity']);
  }
});

test('ambiguous schedules and untouched workload stay unresolved or infeasible', () => {
  const open = { unavailableWeekdays: [] as number[], unavailableDates: [] as string[], workload: { status: 'UNRESTRICTED' as const } };
  const ambiguous = planRuleRecovery({
    snapshot: studySnapshot({
      steps: [{ id: 'loose', order: 0, text: 'Notes', description: null, dueAt: null, repeat: 'weekly', repeatDay: null, repeatMonth: null }],
      completions: [],
    }),
    requiredRecovery: [],
    constraints: { dailyWorkloadLimitMinutes: 60, availability: open },
  });
  assert.equal(ambiguous.outcome, 'INSUFFICIENT_INFORMATION');
  assert.deepEqual(ambiguous.missing, ['ambiguous_schedule']);
  const conflict = planRuleRecovery({
    snapshot: studySnapshot({
      steps: [{ id: 'both', order: 0, text: 'Both', description: null, dueAt: '2026-11-23', repeat: 'daily', repeatDay: null, repeatMonth: null, durationMinutes: 30 }],
      completions: [],
    }),
    requiredRecovery: [],
    constraints: { dailyWorkloadLimitMinutes: 60, availability: open },
  });
  assert.equal(conflict.outcome, 'INSUFFICIENT_INFORMATION');
  assert.ok(conflict.missing.includes('ambiguous_schedule'));
  const crowded = studySnapshot({
    deadline: '2026-11-23',
    steps: [
      { id: 'step-study', order: 0, text: 'Study', description: null, dueAt: null, repeat: 'daily', repeatDay: null, repeatMonth: null, durationMinutes: 30 },
      { id: 'step-anchor', order: 1, text: 'Anchor', description: null, dueAt: '2026-11-22', repeat: null, repeatDay: null, repeatMonth: null, durationMinutes: 70 },
    ],
  });
  const overload = planRuleRecovery({
    snapshot: crowded,
    requiredRecovery: [{ stepId: 'step-study', missedDate: '2026-11-19' }],
    constraints: { dailyWorkloadLimitMinutes: 60, availability: open },
  });
  assert.equal(overload.outcome, 'INFEASIBLE');
  assert.deepEqual(overload.reasons, ['existing_workload']);
  assert.equal(overload.plan, null);
  const onlyDay = planRuleRecovery({
    snapshot: studySnapshot({
      deadline: '2026-11-21',
      steps: [
        { id: 'step-study', order: 0, text: 'Study', description: null, dueAt: null, repeat: 'daily', repeatDay: null, repeatMonth: null, durationMinutes: 30 },
        { id: 'step-anchor', order: 1, text: 'Anchor', description: null, dueAt: '2026-11-21', repeat: null, repeatDay: null, repeatMonth: null, durationMinutes: 40 },
      ],
    }),
    requiredRecovery: [{ stepId: 'step-study', missedDate: '2026-11-19' }],
    constraints: { dailyWorkloadLimitMinutes: 60, availability: open },
  });
  assert.equal(onlyDay.outcome, 'INFEASIBLE');
  assert.equal(onlyDay.plan, null);
});

test('frozen tasks keep missing durations and are not scored with the manual plans', () => {
  const tasks = loadManualExperiment().tasks.map(task => ({
    ...task,
    expectedVerdict: null,
    constraints: { dailyWorkloadLimitMinutes: task.constraints.dailyWorkloadLimitMinutes ?? null },
  }));
  const run = evaluateRuleTasks(tasks, { recordedAt: RECORDED_AT });
  assert.equal(run.summary.scenarios, 13);
  assert.deepEqual(run.summary.planner, {
    PLAN_GENERATED: 0,
    INSUFFICIENT_INFORMATION: 13,
    INFEASIBLE: 0,
    SEARCH_FAILED: 0,
  });
  assert.deepEqual(run.summary.verifier, { PASS: 0, FAIL: 0, UNKNOWN: 0, notRun: 13 });
  assert.equal(run.summary.unknownCountedAsPass, false);
  assert.deepEqual(run.summary.rawCoverage, { covered: 0, required: 19, percentage: 0 });
  assert.deepEqual(run.summary.verifiedCoverage, { covered: 0, required: 19, percentage: 0 });
  assert.ok(run.results.filter(result => result.required > 0).every(result => result.missing.includes('missing_activity_duration')));
  assert.ok(run.results.filter(result => result.required === 0).every(result => result.missing.includes('ambiguous_schedule')));
});

test('rule recovery prefers known dates and separates unknown capacity, proof, and search exhaustion', () => {
  const requiredRecovery = [{ stepId: 'recovery', missedDate: '2026-11-20' }];
  const common = { description: null, repeat: null, repeatDay: null, repeatMonth: null };
  const makeSnapshot = (deadline: string, durationMinutes: number | null, existingMinutes: number | null = null) =>
    studySnapshot({
      deadline, completions: [],
      steps: [
        { ...common, id: 'recovery', order: 0, text: 'Recovery', dueAt: '2026-11-20', durationMinutes },
        { ...common, id: 'existing', order: 1, text: 'Existing work', dueAt: '2026-11-21', durationMinutes: existingMinutes },
      ],
    });
  const constraints = { dailyWorkloadLimitMinutes: 45 };
  const snapshot = makeSnapshot('2026-11-22', 45);
  const preferred = planRuleRecovery({ snapshot, requiredRecovery, constraints });
  assert.equal(preferred.outcome, 'PLAN_GENERATED');
  assert.ok(preferred.plan);
  assert.deepEqual(preferred.placed, requiredRecovery);
  assert.equal(preferred.plan.activities[0].date, '2026-11-22');
  assert.equal(preferred.plan.activities[0].durationMinutes, 45);
  assert.equal(verifyRecoveryPlan(snapshot, preferred.plan, { ...constraints, requiredRecovery }).dateVerdict, 'PASS');

  for (const [duration, expected] of [[44, 'INSUFFICIENT_INFORMATION'], [45, 'INFEASIBLE']] as const) {
    const result = planRuleRecovery({ snapshot: makeSnapshot('2026-11-21', duration), requiredRecovery, constraints });
    assert.equal(result.outcome, expected);
    assert.equal(result.plan, null);
  }

  const exhausted = planRuleRecovery({ snapshot, requiredRecovery, constraints, maxSearchNodes: 1 });
  assert.equal(exhausted.outcome, 'SEARCH_FAILED');
  assert.equal(exhausted.searchNodes, 1);

  const unrelatedOverload = makeSnapshot('2026-11-22', 45, 46);
  const invalid = verifyRecoveryPlan(unrelatedOverload, preferred.plan, { ...constraints, requiredRecovery });
  assert.equal(invalid.dateVerdict, 'FAIL');
  assert.ok(invalid.violations.some(violation => violation.code === 'WORKLOAD_EXCEEDED'));
  assert.equal(planRuleRecovery({ snapshot: unrelatedOverload, requiredRecovery, constraints }).outcome, 'INFEASIBLE');

  const unrestricted = { availability: { unavailableDates: [], unavailableWeekdays: [], workload: { status: 'UNRESTRICTED' as const } } };
  const withoutDuration = planRuleRecovery({ snapshot: makeSnapshot('2026-11-21', null), requiredRecovery, constraints: unrestricted });
  assert.equal(withoutDuration.outcome, 'PLAN_GENERATED');
  assert.equal(withoutDuration.plan?.activities[0].durationMinutes, null);
});
