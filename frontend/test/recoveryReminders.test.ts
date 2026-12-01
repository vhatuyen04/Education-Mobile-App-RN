import assert from 'node:assert/strict';
import test from 'node:test';
import { reminderInboxKey } from '../src/notifications/inboxIdentity';
import type { GoalItem, RecoveryOccurrence } from '../src/api/auth';
import { isMovedReminderDate, recoveryReminderDates, selectPendingReminders } from '../src/notifications/recoveryReminders';

const hour = 3600_000;
const now = new Date(2026, 11, 1, 12).getTime();
const recovery: RecoveryOccurrence = {
  stepId: 'step', text: 'Write', missedDate: '2026-11-30', recoveryDate: '2026-12-02', archived: false, done: false,
};
const goal: GoalItem = { id: 'goal', title: 'Goal', dueAt: null, completed: false, progressPct: 0 };

test('only live unfinished recovery targets inside the reminder window are scheduled, including multiple misses of a step', () => {
  const inputs = [
    recovery,
    { ...recovery, missedDate: '2026-11-23', recoveryDate: '2026-12-04' },
    { ...recovery, recoveryDate: '2026-11-30' },
    { ...recovery, recoveryDate: '2026-12-03', done: true },
    { ...recovery, recoveryDate: '2026-12-05', archived: true },
    { ...recovery, recoveryDate: '2026-12-31' },
  ];
  const pending = recoveryReminderDates([
    { ...goal, recoveryOccurrences: inputs },
    { ...goal, id: 'deleted', deletedAt: '2026-12-01', recoveryOccurrences: [recovery] },
    { ...goal, id: 'completed', completed: true, recoveryOccurrences: [recovery] },
    { ...goal, id: 'failed', failedAt: '2026-12-01', recoveryOccurrences: [recovery] },
    { ...goal, id: 'ordinary' },
  ], now, 3 * hour, 12 * hour, 21 * 24 * hour);
  assert.deepEqual(pending.map(row => [row.goalId, row.stepId, row.date, row.fireAt]), [
    ['goal', 'step', '2026-12-02', new Date(2026, 11, 2, 20, 59, 59, 999).getTime()],
    ['goal', 'step', '2026-12-04', new Date(2026, 11, 4, 20, 59, 59, 999).getTime()],
  ]);
  assert.equal(isMovedReminderDate(new Date('2026-11-30T00:00:00Z'), [recovery]), true);
  assert.equal(isMovedReminderDate(new Date('2026-12-02T00:00:00Z'), [recovery]), false);
  assert.equal(isMovedReminderDate(new Date('2026-11-30T00:00:00Z')), false);
});

test('a recovery date emits a single reminder and stays within the native notification cap', () => {
  const ordinary = { id: 'step@target', fireAt: 1, title: 'Step' };
  const recovered = { ...ordinary, title: 'Recovery' };
  const other = { id: 'other', fireAt: 2, title: 'Other' };
  const last = { id: 'last', fireAt: 3, title: 'Last' };
  assert.deepEqual(selectPendingReminders([ordinary, other, last], [recovered, recovered], 2), [recovered, other]);
  assert.deepEqual(selectPendingReminders([ordinary, other], [], 2), [ordinary, other]);
});

test('recovery reminders use the server civil day and its daylight-saving boundary', () => {
  const instant = Date.parse('2026-03-29T20:00:00Z');
  const pending = recoveryReminderDates([{ ...goal, recoveryOccurrences: [
    { ...recovery, recoveryDate: '2026-03-28' },
    { ...recovery, recoveryDate: '2026-03-29' },
    { ...recovery, recoveryDate: '2026-03-30' },
  ] }], instant, 0, 48 * hour, 48 * hour, { asOf: '2026-03-29', timeZone: 'Europe/Budapest' });
  assert.deepEqual(pending.map(row => [row.date, new Date(row.fireAt).toISOString()]), [
    ['2026-03-29', '2026-03-29T21:59:59.999Z'],
    ['2026-03-30', '2026-03-30T21:59:59.999Z'],
  ]);
});

test('same-time step reminders in a goal remain distinct and duplicate deliveries coalesce', () => {
  const common = { kind: 'step', goalId: 'goal', scheduledForMs: now };
  const recovery = reminderInboxKey('os1', { ...common, stepId: 'recovery' });
  assert.equal(reminderInboxKey('inbox1', { ...common, stepId: 'recovery' }), recovery);
  assert.notEqual(reminderInboxKey('os2', { ...common, stepId: 'ordinary' }), recovery);
  assert.equal(reminderInboxKey('legacy', common), 'k:step|id:goal|t:' + now);
  assert.equal(reminderInboxKey('ordinary', { ...common, kind: 'goal' }), 'k:goal|id:goal|t:' + now);
  assert.equal(reminderInboxKey('event', { ...common, kind: 'event', eventId: 'event' }), 'k:event|id:event|t:' + now);
});
