import { addDays, classifyDate, type ScheduleStep } from './stepOccurrences';
import { describeStepSchedule, isRealCivilDate, scheduleToShortText } from './stepSchedule';

export type EventDefinitionFields = {
  id?: string;
  title?: string;
  startDate: string;
  endDate: string;
  startTime: string;
  endTime: string;
  repeat?: string | null;
  repeatDay?: number | null;
  repeatMonth?: number | null;
  repeatDays?: number[] | null;
  customDates?: string[] | null;
  excludedDates?: string[] | null;
};

export type GeneratedOccurrence = {
  id: string;
  date: string;
  title: string;
  startAt: string;
  endAt: string;
  repeat: string;
  startTime: string;
  endTime: string;
};

const DAY_GUARD = 20000;

function repeatName(value?: string | null): string {
  const repeat = String(value ?? '').trim().toLowerCase();
  return repeat || 'once';
}

function stepFor(event: EventDefinitionFields): ScheduleStep {
  const repeat = repeatName(event.repeat);
  if (repeat === 'once') return { dueAt: `${event.startDate}T00:00:00.000Z`, repeat: 'once' };
  if (repeat === 'custom') return { repeat: 'custom', customDates: event.customDates ?? [] };
  return {
    repeat,
    repeatDay: event.repeatDay ?? null,
    repeatMonth: event.repeatMonth ?? null,
    repeatDays: event.repeatDays ?? [],
  };
}

function at(civil: string, time: string): Date {
  const [year, month, day] = civil.split('-').map(Number);
  const [hours, minutes] = time.split(':').map(Number);
  return new Date(year, (month ?? 1) - 1, day ?? 1, hours ?? 0, minutes ?? 0, 0, 0);
}

export function eventOccurrenceDates(event: EventDefinitionFields, fromCivil: string, toCivil: string): string[] {
  if (!isRealCivilDate(event.startDate) || !isRealCivilDate(event.endDate)) return [];
  if (!isRealCivilDate(fromCivil) || !isRealCivilDate(toCivil)) return [];
  const from = fromCivil > event.startDate ? fromCivil : event.startDate;
  const to = toCivil < event.endDate ? toCivil : event.endDate;
  if (to < from) return [];
  const excluded = new Set(event.excludedDates ?? []);
  const step = stepFor(event);
  const window = {
    start: event.startDate,
    end: event.endDate,
    today: event.startDate,
    archived: false,
    done: new Set<string>(),
  };
  const dates: string[] = [];
  const seen = new Set<string>();
  let cursor = from;
  for (let guard = 0; guard < DAY_GUARD && cursor <= to; guard += 1) {
    if (!excluded.has(cursor) && !seen.has(cursor) && classifyDate(step, window, cursor)) {
      seen.add(cursor);
      dates.push(cursor);
    }
    const next = addDays(cursor, 1);
    if (next <= cursor) break;
    cursor = next;
  }
  return dates;
}

export function eventOccurrences(event: EventDefinitionFields, fromCivil: string, toCivil: string): GeneratedOccurrence[] {
  const id = event.id ?? 'event';
  const title = event.title ?? 'Event';
  const repeat = repeatName(event.repeat);
  return eventOccurrenceDates(event, fromCivil, toCivil).map(date => ({
    id,
    date,
    title,
    startAt: at(date, event.startTime).toISOString(),
    endAt: at(date, event.endTime).toISOString(),
    repeat,
    startTime: event.startTime,
    endTime: event.endTime,
  }));
}

export function eventScheduleText(event: EventDefinitionFields): string {
  const repeat = repeatName(event.repeat);
  if (repeat === 'once') {
    return scheduleToShortText({ dueAt: `${event.startDate}T00:00:00.000Z`, repeat: null, repeatDay: null, repeatMonth: null });
  }
  return scheduleToShortText({
    repeat,
    dueAt: null,
    repeatDay: event.repeatDay ?? null,
    repeatMonth: event.repeatMonth ?? null,
    repeatDays: event.repeatDays,
    customDates: event.customDates,
  });
}

export function eventScheduleSummary(event: EventDefinitionFields): string {
  const repeat = repeatName(event.repeat);
  if (repeat === 'once') return describeStepSchedule({ dueAt: `${event.startDate}T00:00:00.000Z`, repeat: null });
  return describeStepSchedule({
    repeat,
    repeatDay: event.repeatDay,
    repeatMonth: event.repeatMonth,
    repeatDays: event.repeatDays,
    customDates: event.customDates,
  });
}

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

export function formatCivilDate(civil: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(civil);
  if (!match) return civil;
  return `${match[3]}-${match[2]}-${match[1]}`;
}
