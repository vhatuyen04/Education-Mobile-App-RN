import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

import * as authApi from '../api/auth';
import { civilLabel, deviceCivilDate, localReminderInstant, nextReminderOccurrence, occurrenceIsOnOrBeforeGoalDue } from '../utils/recurrence';
import { eventOccurrences, eventReminderIdentity } from '../utils/eventOccurrences';
import { appendInbox, rememberUnseen, getInbox } from './inbox';
import { isMovedReminderDate, recoveryReminderDates, selectPendingReminders } from './recoveryReminders';

function laterDeviceCivil(goalCreatedAt?: string | null, stepCreatedAt?: string | null): string | null {
  const labels = [goalCreatedAt, stepCreatedAt]
    .filter((value): value is string => !!value)
    .map(value => deviceCivilDate(new Date(value)))
    .filter(value => /^\d{4}-\d{2}-\d{2}$/.test(value));
  if (!labels.length) return null;
  return labels.sort()[labels.length - 1];
}

type CompoundBefore = { days?: number; hours?: number; minutes?: number };

const KEY_ENABLED = 'notif_enabled';
const KEY_EVENT_BEFORE = 'notif_event_before_v4';
const KEY_GOAL_BEFORE = 'notif_goal_before_v4';
const KEY_STEP_BEFORE = 'notif_step_before_v4';

const KEY_EVENT_ID = 'notif_event_id';
const KEY_GOAL_DUE_ID = 'notif_goal_due_id';
const KEY_STEP_DUE_ID = 'notif_step_due_id';
const KEY_LAST_AUTO_SCHEDULE_MS = 'notif_last_auto_schedule_ms_v1';
const KEY_PENDING = 'notif_pending_reminders_v1';

const DEFAULT_EVENT_BEFORE: CompoundBefore = { minutes: 30 };
const DEFAULT_GOAL_BEFORE: CompoundBefore = { days: 1 };
const DEFAULT_STEP_BEFORE: CompoundBefore = { hours: 3 };

function clampBefore(v: CompoundBefore): CompoundBefore {
  const days = Math.max(0, Math.floor(Number(v?.days ?? 0)));
  const hours = Math.max(0, Math.floor(Number(v?.hours ?? 0)));
  const minutes = Math.max(0, Math.floor(Number(v?.minutes ?? 0)));
  if (!days && !hours && !minutes) return { minutes: 0 };
  return { ...(days ? { days } : null), ...(hours ? { hours } : null), ...(minutes ? { minutes } : null) } as any;
}

function compoundToMs(v: CompoundBefore) {
  const x = clampBefore(v);
  return (Number(x.days ?? 0) * 24 * 60 + Number(x.hours ?? 0) * 60 + Number(x.minutes ?? 0)) * 60 * 1000;
}

function beforeToAnnouncement(v: CompoundBefore) {
  const x = clampBefore(v);
  if (x.days) return `${x.days} day${x.days === 1 ? '' : 's'} before`;
  if (x.hours) return `${x.hours} hour${x.hours === 1 ? '' : 's'} before`;
  if (x.minutes) return `${x.minutes} minute${x.minutes === 1 ? '' : 's'} before`;
  return 'At the scheduled time';
}

async function cancelAnyIfExists(key: string) {
  const raw = await AsyncStorage.getItem(key);
  if (!raw) return;

  // NotificationSettingsScreen may store a JSON array of IDs for the same key.
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      await Promise.all(
        parsed.map(async (id: any) => {
          if (!id) return;
          try {
            await Notifications.cancelScheduledNotificationAsync(String(id));
          } catch {
          }
        })
      );
      await AsyncStorage.removeItem(key);
      return;
    }
  } catch {
  }

  // Fallback: treat as single ID.
  try {
    await Notifications.cancelScheduledNotificationAsync(raw);
  } catch {
  }
  await AsyncStorage.removeItem(key);
}

type PendingReminder = {
  id: string;
  fireAt: number;
  title: string;
  body: string;
  data: Record<string, any>;
  osId?: string | null;
  cancelPending?: boolean;
};

const HORIZON_MS = 21 * 24 * 60 * 60 * 1000;
const LOOKBACK_MS = 12 * 60 * 60 * 1000;

function reminderContent(item: PendingReminder): Notifications.NotificationContentInput {
  return {
    title: item.title,
    body: item.body,
    data: item.data,
    ...(Platform.OS === 'android' ? { channelId: 'default' } : null),
  } as Notifications.NotificationContentInput;
}

async function readPending(): Promise<PendingReminder[]> {
  try {
    const raw = await AsyncStorage.getItem(KEY_PENDING);
    const parsed = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item: any) => item && typeof item.id === 'string' && Number.isFinite(Number(item.fireAt)));
  } catch {
    return [];
  }
}

async function writePending(items: PendingReminder[]) {
  await AsyncStorage.setItem(KEY_PENDING, JSON.stringify(items));
}

async function ensureAndroidChannel() {
  if (Platform.OS !== 'android') return;
  try {
    await Notifications.setNotificationChannelAsync('default', {
      name: 'Default',
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 250, 250, 250],
    });
  } catch {
  }
}

async function notificationPermissionGranted() {
  try {
    let perm = await Notifications.getPermissionsAsync();
    if (!perm.granted && perm.canAskAgain) perm = await Notifications.requestPermissionsAsync();
    return !!perm.granted;
  } catch {
    return false;
  }
}

let reminderQueue: Promise<void> = Promise.resolve();

function queueReminders(work: () => Promise<void>): Promise<void> {
  const next = reminderQueue.then(work);
  reminderQueue = next.catch(() => {});
  return next;
}

export function flushDueReminders() {
  return queueReminders(flushPendingReminders);
}

async function flushPendingReminders() {
  const now = Date.now();
  const pending = await readPending();
  if (!pending.length) return;
  const inbox = await getInbox();
  const seen = new Set(inbox.map(item => item.id));

  const keep: PendingReminder[] = [];
  for (const item of pending) {
    if (item.cancelPending && item.osId) {
      try {
        await Notifications.cancelScheduledNotificationAsync(item.osId);
      } catch {
        if (item.fireAt > now) keep.push(item);
      }
      continue;
    }
    if (item.fireAt > now) {
      keep.push(item);
      continue;
    }
    if (item.fireAt < now - LOOKBACK_MS) {
      if (item.osId) {
        try {
          await Notifications.cancelScheduledNotificationAsync(item.osId);
        } catch {
        }
      }
      continue;
    }
    if (!seen.has(item.id)) {
      const inserted = await appendInbox({
        id: item.id,
        receivedAt: item.fireAt,
        title: item.title,
        body: item.body,
        data: item.data,
      });
      if (inserted) await rememberUnseen(item.id);
      seen.add(item.id);
    }
    if (item.osId) {
      try {
        await Notifications.cancelScheduledNotificationAsync(item.osId);
      } catch {
      }
    }
  }
  await writePending(keep);
}

async function readBefore(key: string, fallback: CompoundBefore): Promise<CompoundBefore> {
  try {
    const raw = await AsyncStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return fallback;
    return clampBefore(parsed as any);
  } catch {
    return fallback;
  }
}

function withinWindow(fireAt: number, now: number) {
  return fireAt >= now - LOOKBACK_MS && fireAt <= now + HORIZON_MS;
}

function makeReminder(params: {
  kind: 'event' | 'goal' | 'step';
  entityId: string;
  fireAt: number;
  title: string;
  body: string;
  ownerUserId: string;
  extra?: Record<string, any>;
}): PendingReminder {
  const id = `rem_${params.kind}_${params.entityId}_${params.fireAt}`;
  return {
    id,
    fireAt: params.fireAt,
    title: params.title,
    body: params.body,
    data: {
      inboxId: id,
      ownerUserId: params.ownerUserId,
      kind: params.kind,
      scheduledForMs: params.fireAt,
      ...params.extra,
    },
  };
}

async function scheduleReminderList(items: PendingReminder[]) {
  const previous = await readPending();
  const scheduled = items.length && previous.some(item => item.osId)
    ? await Notifications.getAllScheduledNotificationsAsync().then(rows => new Set(rows.map(row => row.identifier))).catch(() => null)
    : null;
  const wanted = new Map(items.map(item => [item.id, item]));
  const retained = new Map<string, PendingReminder>();
  for (const item of previous) {
    if (!item.osId || (scheduled && !scheduled.has(item.osId))) continue;
    const target = wanted.get(item.id);
    if (!item.cancelPending && item.fireAt > Date.now() && target && item.title === target.title && item.body === target.body &&
        JSON.stringify(item.data) === JSON.stringify(target.data)) {
      retained.set(item.id, item);
      continue;
    }
    try {
      await Notifications.cancelScheduledNotificationAsync(item.osId);
    } catch {
      // Keep the OS identifier so a later refresh can retry the cancellation.
      retained.set(item.id, { ...item, cancelPending: true });
    }
  }
  await cancelAnyIfExists(KEY_EVENT_ID);
  await cancelAnyIfExists(KEY_GOAL_DUE_ID);
  await cancelAnyIfExists(KEY_STEP_DUE_ID);

  if (!items.length) {
    await writePending([...retained.values()]);
    return;
  }

  const allowed = await notificationPermissionGranted();
  if (allowed) await ensureAndroidChannel();
  const now = Date.now();
  const next: PendingReminder[] = [];
  for (const item of items) {
    if (!withinWindow(item.fireAt, now)) continue;
    const existing = retained.get(item.id);
    if (existing) {
      next.push(existing);
      retained.delete(item.id);
      continue;
    }
    let osId: string | null = null;
    if (allowed && item.fireAt > now) {
      try {
        osId = await Notifications.scheduleNotificationAsync({
          content: reminderContent(item),
          trigger: { type: 'date', date: new Date(item.fireAt) } as any,
        });
      } catch {
        osId = null;
      }
    }
    next.push({ ...item, osId });
  }
  await writePending([...next, ...retained.values()]);
  await flushPendingReminders();
}

async function autoScheduleRemindersFromDashboard(
  dash: authApi.DashboardResponse | null,
  activeGoals: authApi.GoalItem[] = [],
  allGoals: authApi.GoalItem[] = activeGoals,
) {
  try {
    const enabled = await AsyncStorage.getItem(KEY_ENABLED);
    if (enabled !== '1') {
      await scheduleReminderList([]);
      return;
    }
    let ownerUserId = '';
    try {
      const rawUser = await SecureStore.getItemAsync('auth_user');
      const user = rawUser ? JSON.parse(rawUser) : null;
      ownerUserId = String(user?.id ?? '').trim();
    } catch {
      ownerUserId = '';
    }
    const [eventBefore, goalBefore, stepBefore] = await Promise.all([
      readBefore(KEY_EVENT_BEFORE, DEFAULT_EVENT_BEFORE),
      readBefore(KEY_GOAL_BEFORE, DEFAULT_GOAL_BEFORE),
      readBefore(KEY_STEP_BEFORE, DEFAULT_STEP_BEFORE),
    ]);
    const reminders: PendingReminder[] = [];
    const eventSeen = new Set<string>();
    const eventAnn = beforeToAnnouncement(eventBefore);
    const events = [...(dash?.todayEvents ?? [])];
    if (dash?.nextEvent) events.push(dash.nextEvent as any);
    for (const event of events) {
      const id = String(event?.id ?? '');
      const title = String(event?.title ?? '');
      const start = new Date(String(event?.startAt ?? ''));
      const occurrenceDate = String((event as { occurrenceDate?: string | null }).occurrenceDate ?? '');
      if (Number.isNaN(start.getTime())) continue;
      const identity = eventReminderIdentity(id, occurrenceDate || start.toISOString());
      if (!id || !title || eventSeen.has(identity)) continue;
      eventSeen.add(identity);
      const fireAt = start.getTime() - compoundToMs(eventBefore);
      reminders.push(makeReminder({
        kind: 'event',
        entityId: identity,
        fireAt,
        title: 'Upcoming event',
        body: `${eventAnn}: ${title}`,
        ownerUserId,
        extra: { eventId: id, occurrenceDate: occurrenceDate || null },
      }));
    }
    if (dash?.nextGoal?.dueAt) {
      const due = localReminderInstant(new Date(dash.nextGoal.dueAt));
      if (!Number.isNaN(due.getTime())) {
        const fireAt = due.getTime() - compoundToMs(goalBefore);
        reminders.push(makeReminder({
          kind: 'goal',
          entityId: dash.nextGoal.id,
          fireAt,
          title: 'Goal reminder',
          body: `${beforeToAnnouncement(goalBefore)}: ${dash.nextGoal.title}`,
          ownerUserId,
          extra: { goalId: dash.nextGoal.id },
        }));
      }
    }
    for (const step of dash?.todaySteps ?? []) {
      if (step.doneToday) continue;
      const due = step.dueAt
        ? localReminderInstant(new Date(String(step.dueAt)))
        : nextReminderOccurrence({ repeat: step.repeat, repeatDay: step.repeatDay, repeatMonth: step.repeatMonth, repeatDays: step.repeatDays });
      if (!due || Number.isNaN(due.getTime())) continue;
      const fireAt = due.getTime() - compoundToMs(stepBefore);
      reminders.push(makeReminder({
        kind: 'step',
        entityId: step.id,
        fireAt,
        title: 'Step reminder',
        body: `${beforeToAnnouncement(stepBefore)}: ${step.text}`,
        ownerUserId,
        extra: { stepId: step.id, goalId: step.goalId },
      }));
    }
    const now = Date.now();
    const current = reminders.slice(0, 60).filter(item => withinWindow(item.fireAt, now));
    for (const goal of activeGoals) {
      if (!goal.dueAt || goal.id === dash?.nextGoal?.id) continue;
      const fireAt = new Date(goal.dueAt).getTime() - compoundToMs(goalBefore);
      if (!withinWindow(fireAt, now)) continue;
      current.push(makeReminder({
        kind: 'goal',
        entityId: goal.id,
        fireAt,
        title: 'Goal reminder',
        body: beforeToAnnouncement(goalBefore) + ': ' + goal.title,
        ownerUserId,
        extra: { goalId: goal.id },
      }));
    }
    const recovery = recoveryReminderDates(allGoals, now, compoundToMs(stepBefore), LOOKBACK_MS, HORIZON_MS, {
      asOf: dash?.recoveryAsOf, timeZone: dash?.recoveryTimeZone,
    }).map(row => makeReminder({
      kind: 'step',
      entityId: row.stepId,
      fireAt: row.fireAt,
      title: 'Recovery reminder',
      body: beforeToAnnouncement(stepBefore) + ': ' + row.text,
      ownerUserId,
      extra: { stepId: row.stepId, goalId: row.goalId, occurrenceDate: row.date },
    }));
    await scheduleReminderList(selectPendingReminders(current, recovery, 60));
  } catch {
  }
}

export function autoScheduleRemindersForSignedInUser(opts?: { minIntervalMs?: number }) {
  return queueReminders(() => refreshSignedInReminders(opts));
}

async function refreshSignedInReminders(opts?: { minIntervalMs?: number }) {
  try {
    const minIntervalMs = Number(opts?.minIntervalMs ?? 60_000);
    const lastRaw = await AsyncStorage.getItem(KEY_LAST_AUTO_SCHEDULE_MS);
    const last = lastRaw ? Number(lastRaw) : 0;
    const now = Date.now();
    if (Number.isFinite(last) && last > 0 && now - last < minIntervalMs) return;

    const token = await SecureStore.getItemAsync('auth_access_token');
    if (!token) return;
    const enabled = await AsyncStorage.getItem(KEY_ENABLED);
    if (enabled !== '1') {
      await autoScheduleRemindersFromDashboard(null);
      return;
    }
    const dash = await authApi.getDashboard(token);
    const horizon = new Date(now + HORIZON_MS);
    const [eventResp, goalResp] = await Promise.all([
      authApi.listEvents(token, { view: 'definitions' }).catch(() => null),
      authApi.listGoals(token),
    ]);
    const fromCivil = deviceCivilDate(new Date(now - LOOKBACK_MS));
    const toCivil = deviceCivilDate(horizon);
    const generatedEvents = eventResp
      ? eventResp.events.flatMap(event => {
          if (!event.startDate || !event.endDate || !event.startTime || !event.endTime) return [];
          return eventOccurrences({
            id: event.id,
            title: event.title,
            startDate: event.startDate,
            endDate: event.endDate,
            startTime: event.startTime,
            endTime: event.endTime,
            repeat: event.repeat,
            repeatDay: event.repeatDay,
            repeatMonth: event.repeatMonth,
            repeatDays: event.repeatDays,
            customDates: event.customDates,
            excludedDates: event.excludedDates,
          }, fromCivil, toCivil).map(item => ({
            ...event,
            occurrenceDate: item.date,
            startAt: item.startAt,
            endAt: item.endAt,
            seriesId: event.id,
          }));
        })
      : null;
    const activeGoals = (goalResp.goals ?? [])
      .filter(goal => !goal.completed && !goal.failedAt && !goal.deletedAt)
      .slice(0, 20);
    const doneStepIds = new Set((dash.todaySteps ?? []).filter(step => step.doneToday).map(step => step.id));
    const stepGroups = await Promise.all(
      activeGoals.map(goal => authApi.listGoalSteps(token, goal.id).then(resp => ({ goal, steps: resp.steps ?? [] })))
    );
    const merged: authApi.DashboardResponse = {
      ...dash,
      todayEvents: generatedEvents ?? dash.todayEvents,
      nextEvent: generatedEvents
        ? generatedEvents.find(event => new Date(event.startAt).getTime() >= Date.now()) ?? null
        : dash.nextEvent,
      todaySteps: stepGroups.flatMap(({ goal, steps }) =>
        steps.filter(step => !step.archivedAt).map(step => {
          const conflicting = !!step.dueAt && !!(step.repeat && step.repeat.trim());
          const notBeforeCivil = [laterDeviceCivil(goal.createdAt, step.createdAt), step.effectiveFrom ? String(step.effectiveFrom).slice(0, 10) : null]
            .filter((value): value is string => !!value)
            .sort()
            .at(-1) ?? null;
          const rawCandidate = step.dueAt ? localReminderInstant(new Date(step.dueAt)) : null;
          const rawDue = rawCandidate && (!notBeforeCivil || civilLabel(rawCandidate) >= notBeforeCivil) ? rawCandidate : null;
          const repeatDue = !rawDue || rawDue.getTime() <= Date.now()
            ? nextReminderOccurrence({
                repeat: step.repeat,
                repeatDay: step.repeatDay,
                repeatMonth: step.repeatMonth,
                repeatDays: step.repeatDays,
                customDates: step.customDates,
                goalDueAt: goal.dueAt,
                notBeforeCivil,
              })
            : null;
          const picked = conflicting ? null : (repeatDue ?? rawDue);
          const moved = isMovedReminderDate(picked, step.recoveryMoves);
          const due = picked && occurrenceIsOnOrBeforeGoalDue(picked, goal.dueAt) ? picked : null;
          return {
            id: step.id,
            goalId: goal.id,
            goalTitle: goal.title,
            text: step.text,
            dueAt: due && !moved ? due.toISOString() : null,
            repeat: conflicting || moved ? null : (step.repeat ?? null) as any,
            repeatDay: step.repeatDay ?? null,
            repeatMonth: step.repeatMonth ?? null,
            doneToday: doneStepIds.has(step.id) && (!step.recoveryMoves?.length || !due || civilLabel(due) === deviceCivilDate()),
          };
        })
      ),
    };
    if (await SecureStore.getItemAsync('auth_access_token') !== token) return;
    await autoScheduleRemindersFromDashboard(merged, activeGoals, goalResp.goals);
    await AsyncStorage.setItem(KEY_LAST_AUTO_SCHEDULE_MS, String(now));
  } catch {
  }
}
