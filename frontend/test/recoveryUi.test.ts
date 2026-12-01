import assert from 'node:assert/strict';
import test from 'node:test';
import type { RecoveryPlans, VerifiedRecoveryCandidate } from '../src/api/auth';
import { recoveryChoices, recoveryDays, recoveryLimits, recoveryWasApplied } from '../src/utils/recoveryPlans';
import { classifyDate, monthDays, pageOccurrences, type ScheduleStep } from '../src/utils/stepOccurrences';

test('availability and workload preserve independent unknown, unrestricted and limited settings', () => {
  assert.deepEqual(recoveryLimits('UNSPECIFIED', [], '', 'UNSPECIFIED', ''), { availability: null });
  assert.deepEqual(recoveryLimits('UNSPECIFIED', [], '', 'UNRESTRICTED', ''), { availability: null, unrestrictedWorkload: true });
  assert.deepEqual(recoveryLimits('UNSPECIFIED', [], '', 'LIMITED', '30'), { availability: null, dailyWorkloadLimitMinutes: 30 });
  assert.deepEqual(recoveryLimits('UNRESTRICTED', [], '', 'UNSPECIFIED', ''), {
    availability: { unavailableWeekdays: [], unavailableDates: [], workload: { status: 'UNSPECIFIED' } },
  });
  assert.deepEqual(recoveryLimits('UNRESTRICTED', [], '', 'UNRESTRICTED', ''), {
    availability: { unavailableWeekdays: [], unavailableDates: [], workload: { status: 'UNRESTRICTED' } },
  });
  assert.deepEqual(recoveryLimits('RESTRICTED', [0], '2026-12-03, 2026-12-03', 'LIMITED', '0'), {
    availability: { unavailableWeekdays: [0], unavailableDates: ['2026-12-03'], workload: { status: 'LIMITED', minutes: 0 } },
  });
  assert.throws(() => recoveryLimits('RESTRICTED', [], '2026-02-31', 'LIMITED', '30'));
  assert.throws(() => recoveryLimits('UNRESTRICTED', [], '', 'LIMITED', ''));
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
