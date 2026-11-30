/**
 * Calendar events reuse Goal Step recurrence (clamp-last-valid-day-v1).
 * One stored definition generates occurrences. Start and end dates are the
 * boundaries. Start and end times are the same-day interval. Excluded dates
 * remove one occurrence. This module does not change goal scheduling.
 */

import { randomUUID } from 'crypto';

import {
  countRepeatOccurrencesBetween,
  civilToLocalDay,
  isRealCivilDate,
  isStepScheduledOnCivilDay,
  isUtcMidnightInstant,
  localCivilDate,
  normalizedRepeatSelection,
  prepareCustomDates,
  scheduleWriteError,
  utcCivilDate,
  utcMidnightFromCivil,
  type StoredSchedule,
} from '../goals/recurrenceSchedule.js';

export type EventWriteInput = {
  title?: string | null;
  description?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  startTime?: string | null;
  endTime?: string | null;
  repeat?: string | null;
  repeatDay?: number | null;
  repeatMonth?: number | null;
  repeatDays?: number[] | null;
  customDates?: string[] | null;
  excludedDates?: string[] | null;
};

export type StoredEventDefinition = {
  title: string;
  description: string | null;
  startDate: string;
  endDate: string;
  startTime: string;
  endTime: string;
  repeat: string;
  repeatDay: number | null;
  repeatMonth: number | null;
  repeatDays: number[];
  customDates: string[];
  excludedDates: string[];
};

export type EventOccurrence = {
  date: string;
  startAt: Date;
  endAt: Date;
};

export type NormalizedEvent =
  | { ok: true; definition: StoredEventDefinition; startAt: Date; endAt: Date }
  | { ok: false; error: string };

const DAY_GUARD = 20000;
const SUPPORTED = new Set(['once', 'daily', 'weekly', 'monthly', 'yearly', 'custom']);

export function eventReminderIdentity(definitionId: string, occurrenceDate: string): string {
  return `${definitionId}@${occurrenceDate}`;
}

export function eventReminderStorageKey(definitionId: string, occurrenceDate: string, fireAt: number): string {
  return `rem_event_${eventReminderIdentity(definitionId, occurrenceDate)}_${fireAt}`;
}

export function obsoleteReminderKeys(previous: string[], next: string[]): string[] {
  const keep = new Set(next);
  return previous.filter(key => !keep.has(key));
}

function eventMessage(message: string): string {
  return message.replaceAll('step', 'event').replaceAll('Step', 'Event');
}

export function addCivilDays(civil: string, days: number): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(civil);
  if (!match) return civil;
  const next = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]) + days));
  return utcCivilDate(next);
}

function clockMinutes(value: string): number | null {
  const match = /^(\d{2}):(\d{2})$/.exec(value);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) return null;
  return hours * 60 + minutes;
}

function clockText(total: number): string {
  const hours = Math.floor(total / 60);
  const minutes = total % 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

export function storedSchedule(definition: StoredEventDefinition): StoredSchedule {
  const repeat = definition.repeat;
  if (repeat === 'once') {
    return {
      dueAt: utcMidnightFromCivil(definition.startDate),
      repeat: 'once',
      repeatDay: null,
      repeatMonth: null,
      repeatDays: [],
      customDates: [],
    };
  }
  if (repeat === 'custom') {
    return {
      dueAt: null,
      repeat: 'custom',
      repeatDay: null,
      repeatMonth: null,
      repeatDays: [],
      customDates: definition.customDates,
    };
  }
  const selected = normalizedRepeatSelection(definition);
  return {
    dueAt: null,
    repeat,
    repeatDay: repeat === 'yearly' ? definition.repeatDay : selected.repeatDay,
    repeatMonth: repeat === 'yearly' ? definition.repeatMonth : null,
    repeatDays: repeat === 'weekly' || repeat === 'monthly' ? selected.repeatDays : [],
    customDates: [],
  };
}

export function occurrenceDates(definition: StoredEventDefinition, fromCivil: string, toCivil: string): string[] {
  if (!isRealCivilDate(definition.startDate) || !isRealCivilDate(definition.endDate)) return [];
  if (!isRealCivilDate(fromCivil) || !isRealCivilDate(toCivil)) return [];
  const from = fromCivil > definition.startDate ? fromCivil : definition.startDate;
  const to = toCivil < definition.endDate ? toCivil : definition.endDate;
  if (to < from) return [];
  const excluded = new Set(definition.excludedDates);
  const schedule = storedSchedule(definition);
  const dates: string[] = [];
  const seen = new Set<string>();
  let cursor = from;
  for (let guard = 0; guard < DAY_GUARD && cursor <= to; guard += 1) {
    if (!excluded.has(cursor) && !seen.has(cursor) && isStepScheduledOnCivilDay(schedule, cursor)) {
      seen.add(cursor);
      dates.push(cursor);
    }
    const next = addCivilDays(cursor, 1);
    if (next <= cursor) break;
    cursor = next;
  }
  return dates;
}

export function civilTime(civil: string, time: string): Date {
  const [year, month, day] = civil.split('-').map(Number);
  const [hours, minutes] = time.split(':').map(Number);
  return new Date(year, (month ?? 1) - 1, day ?? 1, hours ?? 0, minutes ?? 0, 0, 0);
}

export function occurrencesBetween(definition: StoredEventDefinition, fromCivil: string, toCivil: string): EventOccurrence[] {
  return occurrenceDates(definition, fromCivil, toCivil).map(date => ({
    date,
    startAt: civilTime(date, definition.startTime),
    endAt: civilTime(date, definition.endTime),
  }));
}

export function nextOccurrence(definition: StoredEventDefinition, now: Date): EventOccurrence | null {
  const today = localCivilDate(now);
  const from = today > definition.startDate ? today : definition.startDate;
  for (const date of occurrenceDates(definition, from, definition.endDate)) {
    const startAt = civilTime(date, definition.startTime);
    if (startAt.getTime() >= now.getTime()) {
      return { date, startAt, endAt: civilTime(date, definition.endTime) };
    }
  }
  return null;
}

export function reminderKeysFor(
  definitionId: string,
  definition: StoredEventDefinition,
  fromCivil: string,
  toCivil: string,
  leadMs: number
): string[] {
  return occurrencesBetween(definition, fromCivil, toCivil).map(item =>
    eventReminderStorageKey(definitionId, item.date, item.startAt.getTime() - leadMs)
  );
}

function repeatName(value: string | null | undefined): string {
  const repeat = String(value ?? '').trim().toLowerCase();
  if (!repeat || repeat === 'once') return 'once';
  return repeat;
}

export function normalizeEventWrite(input: EventWriteInput): NormalizedEvent {
  const title = String(input.title ?? '').trim();
  if (!title) return { ok: false, error: 'Enter a title, and try again.' };
  const startDate = String(input.startDate ?? '').trim();
  const endDate = String(input.endDate ?? '').trim();
  const startTime = String(input.startTime ?? '').trim();
  const endTime = String(input.endTime ?? '').trim();
  if (!isRealCivilDate(startDate) || !isRealCivilDate(endDate)) {
    return { ok: false, error: 'Pick a real start date and end date, and try again.' };
  }
  if (endDate < startDate) return { ok: false, error: 'End date must be on or after the start date.' };
  const startMinutes = clockMinutes(startTime);
  const endMinutes = clockMinutes(endTime);
  if (startMinutes == null || endMinutes == null) return { ok: false, error: 'Use a time such as 09:00, and try again.' };
  if (endMinutes <= startMinutes) return { ok: false, error: 'End time must be later on the same day.' };

  const repeat = repeatName(input.repeat);
  if (!SUPPORTED.has(repeat)) {
    return { ok: false, error: 'Use daily, weekly:Mon, monthly:15, yearly:02-29, once, or custom dates, and try again.' };
  }
  const excludedPrepared = prepareCustomDates(input.excludedDates ?? []);
  if (!excludedPrepared.ok) return { ok: false, error: eventMessage(excludedPrepared.error) };
  const customPrepared = prepareCustomDates(repeat === 'custom' ? input.customDates ?? [] : []);
  if (!customPrepared.ok) return { ok: false, error: eventMessage(customPrepared.error) };
  if (repeat === 'custom') {
    for (const date of customPrepared.dates) {
      if (date < startDate || date > endDate) {
        return { ok: false, error: 'Each custom date must fall between the start date and the end date.' };
      }
    }
  }

  const selected = normalizedRepeatSelection({
    repeat,
    repeatDay: input.repeatDay,
    repeatMonth: input.repeatMonth,
    repeatDays: input.repeatDays,
  });
  const definition: StoredEventDefinition = {
    title,
    description: String(input.description ?? '').trim() || null,
    startDate,
    endDate,
    startTime,
    endTime,
    repeat,
    repeatDay: repeat === 'yearly' ? input.repeatDay ?? null : repeat === 'weekly' || repeat === 'monthly' ? selected.repeatDay : null,
    repeatMonth: repeat === 'yearly' ? input.repeatMonth ?? null : null,
    repeatDays: repeat === 'weekly' || repeat === 'monthly' ? selected.repeatDays : [],
    customDates: repeat === 'custom' ? customPrepared.dates : [],
    excludedDates: excludedPrepared.dates,
  };
  const scheduleError = scheduleWriteError(storedSchedule(definition));
  if (scheduleError) return { ok: false, error: eventMessage(scheduleError) };

  const pattern: StoredEventDefinition = { ...definition, excludedDates: [] };
  if (occurrenceDates(pattern, startDate, endDate).length === 0) {
    return { ok: false, error: 'This schedule has no dates between the start date and the end date.' };
  }
  const first = occurrenceDates(definition, startDate, endDate)[0] ?? startDate;
  return {
    ok: true,
    definition,
    startAt: civilTime(first, startTime),
    endAt: civilTime(first, endTime),
  };
}

export function eventWriteFromLegacy(body: {
  title: string;
  description?: string | null;
  startAt: string;
  endAt?: string | null;
  repeat?: string | null;
  seriesEndAt?: string | null;
}): EventWriteInput {
  const start = new Date(body.startAt);
  const end = body.endAt ? new Date(body.endAt) : null;
  const seriesEnd = body.seriesEndAt ? new Date(body.seriesEndAt) : null;
  const repeat = repeatName(body.repeat);
  const startDate = Number.isNaN(start.getTime()) ? '' : localCivilDate(start);
  const boundaryEnd = seriesEnd && !Number.isNaN(seriesEnd.getTime())
    ? localCivilDate(seriesEnd)
    : end && !Number.isNaN(end.getTime())
      ? localCivilDate(end)
      : startDate;
  const startTime = Number.isNaN(start.getTime()) ? '09:00' : clockOf(start);
  const rawEnd = end && !Number.isNaN(end.getTime()) ? clockOf(end) : startTime;
  return {
    title: body.title,
    description: body.description ?? null,
    startDate,
    endDate: repeat === 'once' || boundaryEnd < startDate ? startDate : boundaryEnd,
    startTime,
    endTime: laterClock(startTime, rawEnd),
    repeat,
    repeatDay: repeat === 'weekly' ? start.getDay() : repeat === 'monthly' || repeat === 'yearly' ? start.getDate() : null,
    repeatMonth: repeat === 'yearly' ? start.getMonth() + 1 : null,
  };
}

export function applyEventEdit(existing: StoredEventDefinition, patch: EventWriteInput): NormalizedEvent {
  return normalizeEventWrite({
    title: patch.title ?? existing.title,
    description: patch.description === undefined ? existing.description : patch.description,
    startDate: patch.startDate ?? existing.startDate,
    endDate: patch.endDate ?? existing.endDate,
    startTime: patch.startTime ?? existing.startTime,
    endTime: patch.endTime ?? existing.endTime,
    repeat: patch.repeat ?? existing.repeat,
    repeatDay: patch.repeatDay === undefined ? existing.repeatDay : patch.repeatDay,
    repeatMonth: patch.repeatMonth === undefined ? existing.repeatMonth : patch.repeatMonth,
    repeatDays: patch.repeatDays === undefined ? existing.repeatDays : patch.repeatDays,
    customDates: patch.customDates === undefined ? existing.customDates : patch.customDates,
    excludedDates: patch.excludedDates === undefined ? existing.excludedDates : patch.excludedDates,
  });
}

export function excludeOccurrence(existing: StoredEventDefinition, date: string): NormalizedEvent {
  if (!isRealCivilDate(date)) return { ok: false, error: 'Pick a real calendar date, and try again.' };
  const excludedDates = [...new Set([...existing.excludedDates, date])].sort();
  return applyEventEdit(existing, { excludedDates });
}

function readCivil(value: Date | string | null | undefined): string | null {
  if (value == null || value === '') return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  if (isUtcMidnightInstant(date)) return utcCivilDate(date);
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  return localCivilDate(date);
}

function clockOf(value: Date): string {
  return `${String(value.getHours()).padStart(2, '0')}:${String(value.getMinutes()).padStart(2, '0')}`;
}

function laterClock(start: string, end: string): string {
  const startMinutes = clockMinutes(start) ?? 9 * 60;
  const endMinutes = clockMinutes(end);
  if (endMinutes != null && endMinutes > startMinutes) return end;
  if (startMinutes >= 23 * 60) return '23:59';
  return clockText(Math.min(startMinutes + 60, 23 * 60 + 59));
}

export type LegacyEventRow = {
  id: string;
  userId: string;
  title: string;
  description?: string | null;
  startAt: Date | string;
  endAt?: Date | string | null;
  repeat?: string | null;
  seriesId?: string | null;
  seriesStartAt?: Date | string | null;
  seriesEndAt?: Date | string | null;
  startDate?: Date | string | null;
  endDate?: Date | string | null;
  startTime?: string | null;
  endTime?: string | null;
  repeatDay?: number | null;
  repeatMonth?: number | null;
  repeatDays?: number[] | null;
  customDates?: string[] | null;
  excludedDates?: string[] | null;
  createdAt?: Date | string | null;
};

export type MigrationPlan = {
  changed: boolean;
  updates: Array<{ id: string; data: Record<string, unknown> }>;
  deleteIds: string[];
  creates: Array<Record<string, unknown>>;
  archives: Array<{ id: string; userId: string; sourceId: string; payload: Record<string, unknown>; reason: string }>;
};

function isClock(value: string | null | undefined): value is string {
  return clockMinutes(String(value ?? '')) != null;
}

function isStoredDefinition(row: LegacyEventRow): boolean {
  return Boolean(readCivil(row.startDate) && readCivil(row.endDate) && isClock(row.startTime) && isClock(row.endTime) && row.repeat && !row.seriesId);
}

function archivePayload(row: LegacyEventRow): Record<string, unknown> {
  const iso = (value: Date | string | null | undefined) => {
    if (value == null || value === '') return null;
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date.toISOString();
  };
  return {
    id: row.id,
    userId: row.userId,
    title: row.title,
    description: row.description ?? null,
    startAt: iso(row.startAt),
    endAt: iso(row.endAt),
    repeat: row.repeat ?? null,
    seriesId: row.seriesId ?? null,
    seriesStartAt: iso(row.seriesStartAt),
    seriesEndAt: iso(row.seriesEndAt),
    startDate: iso(row.startDate),
    endDate: iso(row.endDate),
    startTime: row.startTime ?? null,
    endTime: row.endTime ?? null,
    repeatDay: row.repeatDay ?? null,
    repeatMonth: row.repeatMonth ?? null,
    repeatDays: row.repeatDays ?? [],
    customDates: row.customDates ?? [],
    excludedDates: row.excludedDates ?? [],
  };
}

function endOfCivilDay(value: Date): Date {
  return new Date(value.getFullYear(), value.getMonth(), value.getDate(), 23, 59, 59, 999);
}

function addLegacyInterval(date: Date, repeat: string): Date {
  const next = new Date(date);
  if (repeat === 'daily') next.setDate(next.getDate() + 1);
  else if (repeat === 'weekly') next.setDate(next.getDate() + 7);
  else if (repeat === 'monthly') next.setMonth(next.getMonth() + 1);
  else if (repeat === 'yearly') next.setFullYear(next.getFullYear() + 1);
  else next.setFullYear(next.getFullYear() + 100);
  return next;
}

/** Dates the previous materialiser would have stored. Used only to notice deleted occurrences. */
function legacySeriesDates(startAt: Date, seriesEnd: Date, repeat: string): string[] {
  if (!['daily', 'weekly', 'monthly', 'yearly'].includes(repeat)) return [localCivilDate(startAt)];
  const end = endOfCivilDay(seriesEnd);
  const dates: string[] = [];
  let cursor = new Date(startAt);
  for (let guard = 0; guard < 500 && cursor.getTime() <= end.getTime(); guard += 1) {
    dates.push(localCivilDate(cursor));
    const next = addLegacyInterval(cursor, repeat);
    if (next.getTime() <= cursor.getTime()) break;
    cursor = next;
  }
  return dates;
}

function rowInstant(value: Date | string | null | undefined): Date | null {
  if (value == null || value === '') return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function definitionWrite(definition: StoredEventDefinition, startAt: Date, endAt: Date): Record<string, unknown> {
  return {
    title: definition.title,
    description: definition.description,
    startDate: utcMidnightFromCivil(definition.startDate),
    endDate: utcMidnightFromCivil(definition.endDate),
    startTime: definition.startTime,
    endTime: definition.endTime,
    repeat: definition.repeat,
    repeatDay: definition.repeatDay,
    repeatMonth: definition.repeatMonth,
    repeatDays: definition.repeatDays,
    customDates: definition.customDates,
    excludedDates: definition.excludedDates,
    startAt,
    endAt,
    seriesId: null,
    seriesStartAt: null,
    seriesEndAt: null,
  };
}

function onceFromRow(row: LegacyEventRow, date: string): NormalizedEvent {
  const startAt = rowInstant(row.startAt) ?? civilTime(date, '09:00');
  const endAt = rowInstant(row.endAt);
  const startTime = clockOf(startAt);
  const endTime = laterClock(startTime, endAt ? clockOf(endAt) : startTime);
  return normalizeEventWrite({
    title: String(row.title ?? '').trim() || 'Event',
    description: row.description ?? null,
    startDate: date,
    endDate: date,
    startTime,
    endTime,
    repeat: 'once',
  });
}

function scheduleFromLegacy(canonical: LegacyEventRow, startDate: string, endDate: string, excludedDates: string[]): NormalizedEvent {
  const startAt = rowInstant(canonical.startAt) ?? civilTime(startDate, '09:00');
  const endAt = rowInstant(canonical.endAt);
  const startTime = isClock(canonical.startTime) ? canonical.startTime : clockOf(startAt);
  const endTime = isClock(canonical.endTime) ? canonical.endTime : laterClock(startTime, endAt ? clockOf(endAt) : startTime);
  const repeat = repeatName(canonical.repeat);
  const repeatDay = repeat === 'weekly' ? startAt.getDay() : repeat === 'monthly' || repeat === 'yearly' ? startAt.getDate() : null;
  const repeatMonth = repeat === 'yearly' ? startAt.getMonth() + 1 : null;
  const normalized = normalizeEventWrite({
    title: canonical.title,
    description: canonical.description ?? null,
    startDate,
    endDate,
    startTime,
    endTime: laterClock(startTime, endTime),
    repeat,
    repeatDay: canonical.repeatDay ?? repeatDay,
    repeatMonth: canonical.repeatMonth ?? repeatMonth,
    repeatDays: canonical.repeatDays ?? [],
    customDates: canonical.customDates ?? [],
    excludedDates,
  });
  if (normalized.ok) return normalized;
  return onceFromRow(canonical, startDate);
}

export function planLegacyEventMigration(rows: LegacyEventRow[], createId: () => string = () => randomUUID()): MigrationPlan {
  const plan: MigrationPlan = { changed: false, updates: [], deleteIds: [], creates: [], archives: [] };
  const groups = new Map<string, LegacyEventRow[]>();
  for (const row of rows) {
    const series = String(row.seriesId ?? '').trim();
    const key = series ? `series:${series}` : `solo:${row.id}`;
    const group = groups.get(key) ?? [];
    group.push(row);
    groups.set(key, group);
  }

  for (const group of groups.values()) {
    group.sort((left, right) => {
      const delta = (rowInstant(left.startAt)?.getTime() ?? 0) - (rowInstant(right.startAt)?.getTime() ?? 0);
      return delta || left.id.localeCompare(right.id);
    });
    if (group.length === 1 && isStoredDefinition(group[0])) continue;
    if (
      group.length === 1 &&
      readCivil(group[0].startDate) &&
      readCivil(group[0].endDate) &&
      isClock(group[0].startTime) &&
      isClock(group[0].endTime)
    ) {
      plan.updates.push({ id: group[0].id, data: { seriesId: null, seriesStartAt: null, seriesEndAt: null } });
      plan.changed = true;
      continue;
    }

    const canonical = group[0];
    const canonicalStart = rowInstant(canonical.startAt) ?? new Date();
    const seriesStart = rowInstant(canonical.seriesStartAt) ?? canonicalStart;
    const seriesEnd = rowInstant(canonical.seriesEndAt) ?? rowInstant(group[group.length - 1]?.startAt) ?? seriesStart;
    const startDate = readCivil(seriesStart) ?? localCivilDate(seriesStart);
    const endDate = readCivil(seriesEnd) ?? localCivilDate(seriesEnd);
    const boundedEnd = endDate < startDate ? startDate : endDate;
    const repeat = repeatName(canonical.repeat);
    const startTime = clockOf(canonicalStart);
    const endClock = rowInstant(canonical.endAt) ? clockOf(rowInstant(canonical.endAt) as Date) : startTime;

    const storedDates = new Set<string>();
    const divergent: Array<{ row: LegacyEventRow; date: string }> = [];
    const preserved: Array<{ row: LegacyEventRow; date: string }> = [];
    for (const row of group) {
      if (row.id === canonical.id) continue;
      const instant = rowInstant(row.startAt);
      if (!instant) {
        plan.archives.push({ id: createId(), userId: row.userId, sourceId: row.id, payload: archivePayload(row), reason: 'unreadable-occurrence' });
        plan.deleteIds.push(row.id);
        continue;
      }
      const date = localCivilDate(instant);
      const sameTitle = String(row.title ?? '').trim() === String(canonical.title ?? '').trim();
      const sameClock = clockOf(instant) === startTime && clockOf(rowInstant(row.endAt) ?? instant) === endClock;
      if (date < startDate || date > boundedEnd) {
        plan.archives.push({ id: createId(), userId: row.userId, sourceId: row.id, payload: archivePayload(row), reason: 'outside-series-boundary' });
        plan.deleteIds.push(row.id);
        continue;
      }
      if (!sameTitle || !sameClock) divergent.push({ row, date });
      else {
        storedDates.add(date);
        preserved.push({ row, date });
      }
    }

    const legacy = new Set(legacySeriesDates(seriesStart, seriesEnd, repeat));
    const excluded = new Set<string>();
    for (const date of legacy) {
      if (date < startDate || date > boundedEnd) continue;
      if (!storedDates.has(date) && date !== localCivilDate(canonicalStart)) excluded.add(date);
    }
    for (const item of divergent) excluded.add(item.date);

    const drafted = scheduleFromLegacy(canonical, startDate, boundedEnd, [...excluded].sort());
    if (!drafted.ok) continue;
    const visible = new Set(occurrenceDates({ ...drafted.definition, excludedDates: [] }, startDate, boundedEnd));
    for (const item of preserved) {
      if (visible.has(item.date)) {
        plan.archives.push({ id: createId(), userId: item.row.userId, sourceId: item.row.id, payload: archivePayload(item.row), reason: 'collapsed-into-definition' });
        plan.deleteIds.push(item.row.id);
        continue;
      }
      const once = onceFromRow(item.row, item.date);
      if (once.ok) {
        plan.creates.push({
          id: createId(),
          userId: item.row.userId,
          ...definitionWrite(once.definition, once.startAt, once.endAt),
        });
      }
      plan.archives.push({ id: createId(), userId: item.row.userId, sourceId: item.row.id, payload: archivePayload(item.row), reason: 'preserved-unmatched-occurrence' });
      plan.deleteIds.push(item.row.id);
    }
    for (const item of divergent) {
      const once = onceFromRow(item.row, item.date);
      if (once.ok) {
        plan.creates.push({
          id: createId(),
          userId: item.row.userId,
          ...definitionWrite(once.definition, once.startAt, once.endAt),
        });
      }
      plan.archives.push({ id: createId(), userId: item.row.userId, sourceId: item.row.id, payload: archivePayload(item.row), reason: 'preserved-edited-occurrence' });
      plan.deleteIds.push(item.row.id);
    }

    if (drafted.ok) {
      plan.updates.push({ id: canonical.id, data: definitionWrite(drafted.definition, drafted.startAt, drafted.endAt) });
      plan.changed = true;
    }
  }

  if (plan.deleteIds.length || plan.creates.length || plan.archives.length) plan.changed = true;
  return plan;
}

export function definitionFromRow(row: any): (StoredEventDefinition & { id: string; userId: string }) | null {
  const startDate = readCivil(row?.startDate);
  const endDate = readCivil(row?.endDate);
  if (!startDate || !endDate || !isClock(row?.startTime) || !isClock(row?.endTime)) return null;
  const repeat = repeatName(row.repeat);
  return {
    id: String(row.id),
    userId: String(row.userId),
    title: String(row.title ?? ''),
    description: row.description ? String(row.description) : null,
    startDate,
    endDate,
    startTime: String(row.startTime),
    endTime: String(row.endTime),
    repeat,
    repeatDay: row.repeatDay ?? null,
    repeatMonth: row.repeatMonth ?? null,
    repeatDays: Array.isArray(row.repeatDays) ? row.repeatDays : [],
    customDates: Array.isArray(row.customDates) ? row.customDates : [],
    excludedDates: Array.isArray(row.excludedDates) ? row.excludedDates : [],
  };
}

export function publicDefinition(definition: StoredEventDefinition & { id: string }, startAt: Date, endAt: Date | null) {
  return {
    id: definition.id,
    title: definition.title,
    description: definition.description,
    startDate: definition.startDate,
    endDate: definition.endDate,
    startTime: definition.startTime,
    endTime: definition.endTime,
    repeat: definition.repeat,
    repeatDay: definition.repeatDay,
    repeatMonth: definition.repeatMonth,
    repeatDays: definition.repeatDays,
    customDates: definition.customDates,
    excludedDates: definition.excludedDates,
    startAt: startAt.toISOString(),
    endAt: endAt ? endAt.toISOString() : null,
    seriesId: null,
    seriesStartAt: utcMidnightFromCivil(definition.startDate)?.toISOString() ?? null,
    seriesEndAt: utcMidnightFromCivil(definition.endDate)?.toISOString() ?? null,
    occurrenceDate: null,
  };
}

export function publicOccurrence(
  definition: StoredEventDefinition & { id: string },
  occurrence: EventOccurrence
) {
  return {
    ...publicDefinition(definition, occurrence.startAt, occurrence.endAt),
    seriesId: definition.id,
    occurrenceDate: occurrence.date,
    startAt: occurrence.startAt.toISOString(),
    endAt: occurrence.endAt.toISOString(),
  };
}

export async function ensureEventDefinitions(prismaClient: any, userId: string): Promise<void> {
  const pending = await prismaClient.event.findFirst({
    where: { userId, OR: [{ startDate: null }, { seriesId: { not: null } }] },
    select: { id: true },
  });
  if (!pending) return;
  await prismaClient.$transaction(async (tx: any) => {
    await tx.$queryRaw`SELECT "id" FROM "Event" WHERE "userId" = ${userId} FOR UPDATE`;
    const rows = await tx.event.findMany({ where: { userId } });
    const plan = planLegacyEventMigration(rows);
    if (!plan.changed) return;
    for (const archive of plan.archives) {
      await tx.eventArchive.create({ data: archive });
    }
    for (const update of plan.updates) {
      await tx.event.update({ where: { id: update.id }, data: update.data });
    }
    if (plan.deleteIds.length) {
      await tx.event.deleteMany({ where: { userId, id: { in: plan.deleteIds } } });
    }
    for (const row of plan.creates) {
      await tx.event.create({ data: row });
    }
  });
}

export function patternCount(definition: StoredEventDefinition): number {
  const start = civilToLocalDay(definition.startDate);
  const end = civilToLocalDay(definition.endDate);
  if (!start || !end || definition.repeat === 'once' || definition.repeat === 'custom') {
    return occurrenceDates({ ...definition, excludedDates: [] }, definition.startDate, definition.endDate).length;
  }
  return countRepeatOccurrencesBetween(storedSchedule(definition), start, end);
}
