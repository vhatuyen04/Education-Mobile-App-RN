import type { GoalItem, RecoveryDates } from '../api/auth';
import { civilLabel, deviceCivilDate, localReminderInstant } from '../utils/recurrence';

export function isMovedReminderDate(due: Date | null, moves?: RecoveryDates[]) {
  return !!due && moves?.some(move => move.missedDate.slice(0, 10) === civilLabel(due)) === true;
}

function recoveryDayEnd(anchor: Date, civilInZone: ((instant: number) => string) | null) {
  if (!civilInZone) return localReminderInstant(anchor).getTime();
  const day = anchor.toISOString().slice(0, 10);
  const hour = 3_600_000;
  let start = anchor.getTime() - 24 * hour;
  let end = anchor.getTime() + 48 * hour;
  // Find the last instant before the next civil day, including 23- and 25-hour days.
  while (end - start > 1) {
    const mid = Math.floor((start + end) / 2);
    if (civilInZone(mid) <= day) start = mid;
    else end = mid;
  }
  return start;
}

export function recoveryReminderDates(
  goals: GoalItem[], now: number, beforeMs: number, lookbackMs: number, horizonMs: number,
  scheduling?: { asOf?: string; timeZone?: string | null },
) {
  const today = scheduling?.asOf ?? deviceCivilDate(new Date(now));
  const dateEnds = new Map<string, number>();
  let civilInZone: ((instant: number) => string) | null = null;
  if (scheduling?.timeZone) {
    try {
      const format = new Intl.DateTimeFormat('en-CA', { timeZone: scheduling.timeZone, year: 'numeric', month: '2-digit', day: '2-digit' });
      civilInZone = instant => {
        const parts = format.formatToParts(instant);
        return ['year', 'month', 'day'].map(name => parts.find(part => part.type === name)?.value).join('-');
      };
    } catch {
      // Older runtimes can lack a server-provided IANA zone.
    }
  }
  const result = goals.filter(goal => !goal.completed && !goal.failedAt && !goal.deletedAt).flatMap(goal =>
    (goal.recoveryOccurrences ?? []).flatMap(row => {
      if (row.done || row.archived || row.recoveryDate < today) return [];
      let due = dateEnds.get(row.recoveryDate);
      if (due === undefined) {
        due = recoveryDayEnd(new Date(row.recoveryDate + 'T00:00:00.000Z'), civilInZone);
        dateEnds.set(row.recoveryDate, due);
      }
      const fireAt = due - beforeMs;
      if (!Number.isFinite(fireAt) || fireAt < now - lookbackMs || fireAt > now + horizonMs) return [];
      return [{ goalId: goal.id, stepId: row.stepId, date: row.recoveryDate, text: row.text, fireAt }];
    }));
  return result.sort((a, b) => a.fireAt - b.fireAt || a.stepId.localeCompare(b.stepId));
}

export function selectPendingReminders<T extends { id: string; fireAt: number }>(items: T[], recovery: T[], limit: number) {
  const result = new Map<string, T>();
  for (const item of [...recovery, ...items]) if (!result.has(item.id)) result.set(item.id, item);
  return [...result.values()].slice(0, limit);
}
