import assert from 'node:assert/strict';
import test from 'node:test';

import {
  eventOccurrenceDates,
  eventOccurrences,
  eventReminderStorageKey,
  obsoleteReminderKeys,
  type EventDefinitionFields,
} from '../src/utils/eventOccurrences.ts';

const monthly: EventDefinitionFields = {
  id: 'event-a',
  title: 'Office hours',
  startDate: '2026-11-27',
  endDate: '2026-12-28',
  startTime: '09:00',
  endTime: '10:00',
  repeat: 'monthly',
  repeatDay: 27,
};

test('monthly event from 27 November 2026 to 28 December 2026 occurs twice and not in January', () => {
  const dates = eventOccurrenceDates(monthly, '2026-11-01', '2027-03-31');
  assert.deepEqual(dates, ['2026-11-27', '2026-12-27']);
  assert.equal(new Set(dates).size, dates.length);
  const timed = eventOccurrences(monthly, '2026-11-01', '2027-03-31');
  assert.equal(new Date(timed[0]?.startAt ?? '').getHours(), 9);
  assert.equal(new Date(timed[0]?.endAt ?? '').getHours(), 10);
  assert.equal(eventOccurrenceDates(monthly, '2027-01-01', '2027-01-31').length, 0);
});

test('selected weekdays, month days, and custom dates each occur once inside the boundary', () => {
  const weekly: EventDefinitionFields = {
    ...monthly,
    title: 'Classes',
    startDate: '2026-11-23',
    endDate: '2026-11-29',
    repeat: 'weekly',
    repeatDay: 1,
    repeatDays: [1, 3],
  };
  assert.deepEqual(eventOccurrenceDates(weekly, '2026-11-01', '2026-12-31'), ['2026-11-23', '2026-11-25']);

  const days: EventDefinitionFields = {
    ...monthly,
    startDate: '2026-11-01',
    endDate: '2026-12-31',
    repeatDays: [27, 31],
  };
  assert.deepEqual(eventOccurrenceDates(days, '2026-11-01', '2026-12-31'), ['2026-11-27', '2026-12-27', '2026-12-31']);

  const custom: EventDefinitionFields = {
    ...monthly,
    repeat: 'custom',
    customDates: ['2026-12-01', '2026-11-27', '2027-01-02'],
  };
  assert.deepEqual(eventOccurrenceDates(custom, '2026-01-01', '2027-12-31'), ['2026-11-27', '2026-12-01']);
});

test('editing, excluding, and deleting change the generated occurrences and reminder keys', () => {
  const before = eventOccurrences(monthly, '2026-11-01', '2027-03-31');
  const beforeKeys = before.map(item => eventReminderStorageKey(item.id, item.date, new Date(item.startAt).getTime()));
  assert.equal(beforeKeys.length, 2);

  const edited = eventOccurrences({ ...monthly, endDate: '2026-11-30' }, '2026-11-01', '2027-03-31');
  assert.deepEqual(edited.map(item => item.date), ['2026-11-27']);
  const editedKeys = edited.map(item => eventReminderStorageKey(item.id, item.date, new Date(item.startAt).getTime()));
  assert.deepEqual(obsoleteReminderKeys(beforeKeys, editedKeys), [beforeKeys[1]]);

  const excluded = eventOccurrences({ ...monthly, excludedDates: ['2026-11-27'] }, '2026-11-01', '2027-03-31');
  assert.deepEqual(excluded.map(item => item.date), ['2026-12-27']);

  const timed = eventOccurrences({ ...monthly, startTime: '11:00', endTime: '12:00' }, '2026-11-01', '2027-03-31');
  const timedKeys = timed.map(item => eventReminderStorageKey(item.id, item.date, new Date(item.startAt).getTime()));
  assert.equal(obsoleteReminderKeys(beforeKeys, timedKeys).length, 2);
  assert.deepEqual(obsoleteReminderKeys(beforeKeys, []), beforeKeys);
});
