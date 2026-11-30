import assert from 'node:assert/strict';
import test from 'node:test';

import {
  applyEventEdit,
  excludeOccurrence,
  normalizeEventWrite,
  obsoleteReminderKeys,
  occurrenceDates,
  occurrencesBetween,
  patternCount,
  planLegacyEventMigration,
  reminderKeysFor,
  type LegacyEventRow,
  type StoredEventDefinition,
} from '../src/events/eventSchedule.ts';

const monthlyInput = {
  title: 'Office hours',
  description: 'Bring notes',
  startDate: '2026-11-27',
  endDate: '2026-12-28',
  startTime: '09:00',
  endTime: '10:00',
  repeat: 'monthly',
  repeatDay: 27,
};

function saved(input: Parameters<typeof normalizeEventWrite>[0]): StoredEventDefinition {
  const result = normalizeEventWrite(input);
  assert.equal(result.ok, true);
  if (!result.ok) throw new Error(result.error);
  return result.definition;
}

function at(year: number, month: number, day: number, hours: number, minutes: number) {
  return new Date(year, month - 1, day, hours, minutes, 0, 0);
}

test('monthly event from 27 November 2026 to 28 December 2026 occurs twice and not in January', () => {
  const definition = saved(monthlyInput);
  const dates = occurrenceDates(definition, '2026-11-01', '2027-03-31');
  assert.deepEqual(dates, ['2026-11-27', '2026-12-27']);
  assert.equal(patternCount(definition), 2);
  assert.equal(new Set(dates).size, dates.length);
  const timed = occurrencesBetween(definition, '2026-11-01', '2027-03-31');
  assert.equal(timed[0]?.startAt.getHours(), 9);
  assert.equal(timed[0]?.startAt.getMinutes(), 0);
  assert.equal(timed[0]?.endAt.getHours(), 10);
  assert.equal(timed[1]?.date, '2026-12-27');
  assert.equal(occurrenceDates(definition, '2027-01-01', '2027-01-31').length, 0);
});

test('occurrences stay inside the start and end dates', () => {
  const daily = saved({
    title: 'Daily',
    startDate: '2026-11-27',
    endDate: '2026-11-29',
    startTime: '09:00',
    endTime: '10:00',
    repeat: 'daily',
  });
  assert.deepEqual(occurrenceDates(daily, '2026-11-01', '2026-12-31'), ['2026-11-27', '2026-11-28', '2026-11-29']);

  const once = saved({
    title: 'Once',
    startDate: '2026-11-27',
    endDate: '2026-12-28',
    startTime: '09:00',
    endTime: '10:00',
    repeat: 'once',
  });
  assert.deepEqual(occurrenceDates(once, '2026-01-01', '2027-12-31'), ['2026-11-27']);
});

test('weekly and monthly schedules keep every selected day', () => {
  const weekly = saved({
    title: 'Classes',
    startDate: '2026-11-23',
    endDate: '2026-11-29',
    startTime: '09:00',
    endTime: '10:00',
    repeat: 'weekly',
    repeatDay: 1,
    repeatDays: [1, 3],
  });
  assert.deepEqual(occurrenceDates(weekly, '2026-11-01', '2026-12-31'), ['2026-11-23', '2026-11-25']);

  const month = saved({
    title: 'Bills',
    startDate: '2026-11-01',
    endDate: '2026-12-31',
    startTime: '09:00',
    endTime: '10:00',
    repeat: 'monthly',
    repeatDay: 27,
    repeatDays: [27, 31],
  });
  assert.deepEqual(occurrenceDates(month, '2026-11-01', '2026-12-31'), ['2026-11-27', '2026-12-27', '2026-12-31']);
});

test('yearly and custom dates follow the saved definition', () => {
  const yearly = saved({
    title: 'Birthday',
    startDate: '2024-01-01',
    endDate: '2028-12-31',
    startTime: '09:00',
    endTime: '10:00',
    repeat: 'yearly',
    repeatMonth: 2,
    repeatDay: 29,
  });
  assert.deepEqual(occurrenceDates(yearly, '2024-01-01', '2028-12-31'), [
    '2024-02-29',
    '2025-02-28',
    '2026-02-28',
    '2027-02-28',
    '2028-02-29',
  ]);

  const custom = saved({
    title: 'Custom',
    startDate: '2026-11-27',
    endDate: '2026-12-28',
    startTime: '09:00',
    endTime: '10:00',
    repeat: 'custom',
    customDates: ['2026-12-01', '2026-11-27'],
  });
  assert.deepEqual(occurrenceDates(custom, '2026-01-01', '2027-12-31'), ['2026-11-27', '2026-12-01']);
  const outside = normalizeEventWrite({ ...custom, customDates: ['2026-11-27', '2027-01-27'] });
  assert.equal(outside.ok, false);
});

test('editing a definition keeps one schedule and changes its occurrences', () => {
  const original = saved(monthlyInput);
  const edited = applyEventEdit(original, { title: 'Renamed', endDate: '2026-11-30', repeatDays: [27] });
  assert.equal(edited.ok, true);
  if (!edited.ok) return;
  assert.equal(edited.definition.title, 'Renamed');
  assert.deepEqual(occurrenceDates(edited.definition, '2026-01-01', '2027-12-31'), ['2026-11-27']);
  assert.notEqual(occurrenceDates(original, '2026-01-01', '2027-12-31').join(), occurrenceDates(edited.definition, '2026-01-01', '2027-12-31').join());
});

test('an excluded date is omitted and the definition stays', () => {
  const original = saved(monthlyInput);
  const excluded = excludeOccurrence(original, '2026-11-27');
  assert.equal(excluded.ok, true);
  if (!excluded.ok) return;
  assert.deepEqual(excluded.definition.excludedDates, ['2026-11-27']);
  assert.deepEqual(occurrenceDates(excluded.definition, '2026-01-01', '2027-12-31'), ['2026-12-27']);
  assert.equal(excludeOccurrence(original, '2026-02-31').ok, false);
});

test('deleting a definition removes its occurrences and its reminder keys', () => {
  const first = saved(monthlyInput);
  const second = saved({ ...monthlyInput, title: 'Other', repeat: 'once', endDate: '2026-11-27' });
  const definitions = [
    { id: 'event-a', definition: first },
    { id: 'event-b', definition: second },
  ];
  const before = definitions.flatMap(item => occurrenceDates(item.definition, '2026-01-01', '2027-12-31').map(date => `${item.id}@${date}`));
  const afterDelete = definitions
    .filter(item => item.id !== 'event-a')
    .flatMap(item => occurrenceDates(item.definition, '2026-01-01', '2027-12-31').map(date => `${item.id}@${date}`));
  assert.deepEqual(before, ['event-a@2026-11-27', 'event-a@2026-12-27', 'event-b@2026-11-27']);
  assert.deepEqual(afterDelete, ['event-b@2026-11-27']);
  assert.deepEqual(obsoleteReminderKeys(before, afterDelete), ['event-a@2026-11-27', 'event-a@2026-12-27']);
});

test('reminder keys follow generated occurrences and drop after an edit or exclusion', () => {
  const definition = saved(monthlyInput);
  const before = reminderKeysFor('event-a', definition, '2026-11-01', '2027-03-31', 0);
  assert.equal(before.length, 2);
  assert.match(before[0] ?? '', /^rem_event_event-a@2026-11-27_/);
  const edited = applyEventEdit(definition, { startTime: '11:00', endTime: '12:00' });
  assert.equal(edited.ok, true);
  if (!edited.ok) return;
  const afterEdit = reminderKeysFor('event-a', edited.definition, '2026-11-01', '2027-03-31', 0);
  assert.deepEqual(obsoleteReminderKeys(before, afterEdit), before);
  const excluded = excludeOccurrence(definition, '2026-12-27');
  assert.equal(excluded.ok, true);
  if (!excluded.ok) return;
  const afterExclude = reminderKeysFor('event-a', excluded.definition, '2026-11-01', '2027-03-31', 0);
  assert.equal(afterExclude.length, 1);
  assert.deepEqual(obsoleteReminderKeys(before, afterExclude).length, 1);
  assert.deepEqual(obsoleteReminderKeys(before, []), before);
});

test('a materialised series collapses to one definition and keeps out-of-range rows only in the archive', () => {
  let next = 0;
  const ids = () => `new-${next += 1}`;
  const seriesEnd = at(2026, 12, 28, 23, 59);
  const rows: LegacyEventRow[] = [
    row('e1', at(2026, 11, 27, 9, 0)),
    row('e2', at(2026, 12, 27, 9, 0)),
    row('e3', at(2027, 1, 27, 9, 0)),
  ];
  const plan = planLegacyEventMigration(rows, ids);
  assert.equal(plan.updates.length, 1);
  assert.equal(plan.updates[0]?.id, 'e1');
  assert.deepEqual(plan.deleteIds.sort(), ['e2', 'e3']);
  assert.equal(plan.creates.length, 0);
  assert.equal(plan.archives.length, 2);
  assert.ok(plan.archives.some(item => item.sourceId === 'e3' && item.reason === 'outside-series-boundary'));
  const definition = definitionFromUpdate(plan.updates[0]?.data ?? {});
  assert.deepEqual(occurrenceDates(definition, '2026-01-01', '2027-12-31'), ['2026-11-27', '2026-12-27']);
  const again = planLegacyEventMigration(project(rows, plan), ids);
  assert.equal(again.changed, false);

  function row(id: string, start: Date): LegacyEventRow {
    return {
      id,
      userId: 'user-1',
      title: 'Office hours',
      startAt: start,
      endAt: new Date(start.getTime() + 60 * 60 * 1000),
      repeat: 'monthly',
      seriesId: 'series-1',
      seriesStartAt: at(2026, 11, 27, 9, 0),
      seriesEndAt: seriesEnd,
    };
  }
});

test('a deleted occurrence becomes an exclusion and an edited occurrence is kept as its own event', () => {
  let next = 0;
  const rows: LegacyEventRow[] = [
    {
      id: 'e1',
      userId: 'user-1',
      title: 'Office hours',
      startAt: at(2026, 11, 27, 9, 0),
      endAt: at(2026, 11, 27, 10, 0),
      repeat: 'monthly',
      seriesId: 'series-2',
      seriesStartAt: at(2026, 11, 27, 9, 0),
      seriesEndAt: at(2026, 12, 28, 23, 59),
    },
    {
      id: 'e2',
      userId: 'user-1',
      title: 'Special review',
      startAt: at(2026, 12, 27, 15, 0),
      endAt: at(2026, 12, 27, 16, 0),
      repeat: 'monthly',
      seriesId: 'series-2',
      seriesStartAt: at(2026, 11, 27, 9, 0),
      seriesEndAt: at(2026, 12, 28, 23, 59),
    },
  ];
  const plan = planLegacyEventMigration(rows, () => `kept-${next += 1}`);
  const definition = definitionFromUpdate(plan.updates[0]?.data ?? {});
  assert.deepEqual(definition.excludedDates, ['2026-12-27']);
  assert.deepEqual(occurrenceDates(definition, '2026-01-01', '2027-12-31'), ['2026-11-27']);
  assert.equal(plan.creates.length, 1);
  assert.equal(plan.creates[0]?.title, 'Special review');
  assert.equal(plan.archives.some(item => item.sourceId === 'e2'), true);
});

test('a missing materialised occurrence is saved as an excluded date', () => {
  const rows: LegacyEventRow[] = [
    {
      id: 'e1',
      userId: 'user-1',
      title: 'Office hours',
      startAt: at(2026, 11, 27, 9, 0),
      endAt: at(2026, 11, 27, 10, 0),
      repeat: 'monthly',
      seriesId: 'series-gap',
      seriesStartAt: at(2026, 11, 27, 9, 0),
      seriesEndAt: at(2026, 12, 28, 23, 59),
    },
  ];
  const plan = planLegacyEventMigration(rows, () => 'unused');
  const definition = definitionFromUpdate(plan.updates[0]?.data ?? {});
  assert.deepEqual(definition.excludedDates, ['2026-12-27']);
  assert.deepEqual(occurrenceDates(definition, '2026-01-01', '2027-12-31'), ['2026-11-27']);
  assert.equal(plan.deleteIds.length, 0);
});

test('invalid boundaries and times are rejected', () => {
  assert.equal(normalizeEventWrite({ ...monthlyInput, endDate: '2026-11-01' }).ok, false);
  assert.equal(normalizeEventWrite({ ...monthlyInput, endTime: '08:00' }).ok, false);
  assert.equal(normalizeEventWrite({ ...monthlyInput, repeat: 'weekly', repeatDay: null, repeatDays: [] }).ok, false);
  assert.equal(normalizeEventWrite({ ...monthlyInput, repeat: 'weekly', repeatDay: 1, endDate: '2026-11-27' }).ok, false);
});

function definitionFromUpdate(data: Record<string, unknown>): StoredEventDefinition {
  const start = data.startDate instanceof Date ? data.startDate.toISOString().slice(0, 10) : String(data.startDate);
  const end = data.endDate instanceof Date ? data.endDate.toISOString().slice(0, 10) : String(data.endDate);
  return {
    title: String(data.title),
    description: (data.description as string | null) ?? null,
    startDate: start,
    endDate: end,
    startTime: String(data.startTime),
    endTime: String(data.endTime),
    repeat: String(data.repeat),
    repeatDay: (data.repeatDay as number | null) ?? null,
    repeatMonth: (data.repeatMonth as number | null) ?? null,
    repeatDays: (data.repeatDays as number[]) ?? [],
    customDates: (data.customDates as string[]) ?? [],
    excludedDates: (data.excludedDates as string[]) ?? [],
  };
}

function project(rows: LegacyEventRow[], plan: ReturnType<typeof planLegacyEventMigration>): LegacyEventRow[] {
  const deleted = new Set(plan.deleteIds);
  const updates = new Map(plan.updates.map(item => [item.id, item.data]));
  const kept = rows.filter(row => !deleted.has(row.id)).map(row => {
    const data = updates.get(row.id);
    if (!data) return row;
    return { ...row, ...data, seriesId: null } as LegacyEventRow;
  });
  const created = plan.creates.map(row => row as unknown as LegacyEventRow);
  return [...kept, ...created];
}
