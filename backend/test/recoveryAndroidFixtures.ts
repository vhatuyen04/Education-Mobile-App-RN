import bcrypt from 'bcrypt';
import type { Prisma } from '@prisma/client';
import { instantCivilDate, utcMidnightFromCivil } from '../src/goals/recurrenceSchedule.js';

export const fixtureAccount = {
  id: 'tdk-recovery-android-acceptance',
  email: 'tdk-recovery-qa@example.test',
  password: 'TDK-Recovery-4015!',
};
export const databaseName = 'smartgoal_tdk_acceptance';
export const backendPort = 4015;
const timeZone = 'Europe/Budapest';
const DAY_MS = 86_400_000;

export function guardFixtureEnvironment() {
  const raw = process.env.DATABASE_URL;
  if (!raw || process.env.SMARTGOAL_TDK_ACCEPTANCE !== '1') {
    throw new Error('Set SMARTGOAL_TDK_ACCEPTANCE=1 and the explicit isolated DATABASE_URL.');
  }
  const url = new URL(raw);
  if (!['postgres:', 'postgresql:'].includes(url.protocol) || url.hostname !== '127.0.0.1' || url.port !== '55415' ||
      url.pathname !== '/' + databaseName || url.username !== databaseName ||
      [...url.searchParams].some(([key, value]) => key !== 'schema' || value !== 'public')) {
    throw new Error('Expected only the dedicated loopback PostgreSQL database on port 55415.');
  }
  Object.assign(process.env, {
    SCHEDULING_TIMEZONE: timeZone, OPENAI_API_KEY: '', RECOVERY_OPENAI_API_KEY: 'android-acceptance-local-only',
    RECOVERY_OPENAI_MODEL: 'android-acceptance-local', S3_BUCKET: '', AWS_ACCESS_KEY_ID: '', AWS_SECRET_ACCESS_KEY: '',
    JWT_ACCESS_SECRET: 'tdk-android-acceptance-local-access', JWT_REFRESH_SECRET: 'tdk-android-acceptance-local-refresh',
    ACCESS_TOKEN_TTL: '15m', REFRESH_TOKEN_TTL: '30d',
  });
}

export function fixtureDates(asOf = instantCivilDate(new Date(), timeZone)) {
  const start = utcMidnightFromCivil(asOf);
  if (!start) throw new Error('Invalid fixture civil date.');
  const date = (offset: number) => new Date(start.getTime() + offset * DAY_MS);
  const civil = (offset: number) => date(offset).toISOString().slice(0, 10);
  const weekday = (offset: number) => date(offset).getUTCDay();
  return { asOf, date, civil, weekday };
}

type Step = {
  name: string;
  minutes: number | null;
  from?: number;
  daily?: true;
  weekdays?: number[];
  custom?: number[];
  once?: number;
  missed: number[];
  done?: number[];
  prior?: { from: number; to: number };
};
type Run = {
  selected?: string[];
  blocked?: number[];
  blockedWeekdays?: number[];
  cap?: number;
  outcome: 'VERIFIED_WINDOW_RECOVERY' | 'VERIFIED_PARTIAL_WINDOW_RECOVERY' | 'INFEASIBLE' | 'INSUFFICIENT_INFORMATION';
  targets?: Record<string, number[]>;
  apply?: boolean;
  alternatives?: number;
};
type Scenario = { id: string; title: string; deadline: number; steps: Step[]; runs: Run[] };

const weekly = (name = 'Weekly practice'): Step => ({ name, minutes: 25, weekdays: [-3], missed: [-10, -3] });
const daily = (name = 'Daily practice'): Step => ({ name, minutes: 15, daily: true, from: -4, missed: [-4, -3, -2, -1] });
const custom = (name: string, minutes: number | null, missed: number[], future: number[] = []): Step => (
  { name, minutes, missed, custom: [...missed, ...future] }
);
const full = (targets: Record<string, number[]>, settings: Partial<Run> = {}): Run => (
  { outcome: 'VERIFIED_WINDOW_RECOVERY', targets, ...settings }
);
const partial = (targets: Record<string, number[]>, settings: Partial<Run> = {}): Run => (
  { outcome: 'VERIFIED_PARTIAL_WINDOW_RECOVERY', targets, ...settings }
);
const sixMisses = [-6, -5, -4, -3, -2, -1];
export const scenarios: Scenario[] = [
  { id: 'T01', title: 'Full weekly recovery', deadline: 5, steps: [
    { ...weekly(), weekdays: [-3, -1], missed: [-10, -8, -3, -1] },
  ], runs: [full({ 'Weekly practice': [0, 1, 2, 3] }, { apply: true })] },
  { id: 'T02', title: 'Fully occupied daily recurrence', deadline: 6, steps: [daily()], runs: [{ outcome: 'INFEASIBLE' }] },
  { id: 'T03', title: 'One-step partial recovery', deadline: 5, steps: [
    custom('Practice exercises', 25, sixMisses, [3, 4, 5]),
  ], runs: [partial({ 'Practice exercises': [0, 1, 2] }, { apply: true })] },
  { id: 'T04', title: 'Mathematics and Literature', deadline: 6, steps: [
    custom('Mathematics', 25, sixMisses, [3, 4, 5, 6]), custom('Literature', 20, [-8, -6, -4, -2]),
  ], runs: [partial({ Mathematics: [0, 1, 2], Literature: [0, 1, 2, 3] }, { cap: 90, apply: true })] },
  { id: 'T05', title: 'Daily plus weekly', deadline: 6, steps: [daily(), weekly()], runs: [
    partial({ 'Daily practice': [], 'Weekly practice': [0, 1] }),
    full({ 'Weekly practice': [0, 1] }, { selected: ['Weekly practice'], apply: true }),
  ] },
  { id: 'T06', title: 'Daily capacity with existing workload', deadline: 3, steps: [
    custom('Recoverable practice', 20, [-2, -1]), custom('Existing workload', 35, [-1], [0, 1]),
  ], runs: [
    full({ 'Recoverable practice': [2, 3] }, { selected: ['Recoverable practice'], cap: 45 }),
    full({ 'Recoverable practice': [2, 3] }, { selected: ['Recoverable practice'], cap: 20 }),
    partial({ 'Recoverable practice': [2, 3], 'Existing workload': [] }, { cap: 20, apply: true }),
  ] },
  { id: 'T07', title: 'Unavailable weekdays and dates', deadline: 3, steps: [
    custom('Date-constrained practice', 20, [-2, -1]),
  ], runs: [full({ 'Date-constrained practice': [2, 3] }, { blocked: [1], blockedWeekdays: [0], apply: true })] },
  { id: 'T08', title: 'Unknown duration and workload', deadline: 1, steps: [
    custom('Practice of unknown duration', null, [-2, -1]), custom('Existing unknown workload', null, [], [0, 1]),
  ], runs: [
    { outcome: 'INSUFFICIENT_INFORMATION', cap: 45 },
    full({ 'Practice of unknown duration': [0, 1] }, { apply: true }),
  ] },
  { id: 'T09', title: 'Expandable recovery details', deadline: 4, steps: [
    custom('Extended practice', 25, sixMisses.slice(1), [3, 4]),
  ], runs: [partial({ 'Extended practice': [0, 1, 2] }, { apply: true })] },
  { id: 'T10', title: 'Multiple verified candidates', deadline: 8, steps: [
    custom('Candidate comparison', 37, [-5, -3, -1]),
  ], runs: [full({ 'Candidate comparison': [0, 1, 2] }, { alternatives: 3, apply: true })] },
  { id: 'T11', title: 'Partial application preserves misses', deadline: 2, steps: [
    custom('Practice set', 20, [-3, -2, -1], [2]),
    { name: 'Completed preparation', minutes: 10, once: -4, missed: [], done: [-4] },
  ], runs: [partial({ 'Practice set': [0, 1] }, { apply: true })] },
  { id: 'T12', title: 'Write a research methods chapter', deadline: 0, steps: [
    { name: 'Write the methods draft', minutes: 25, once: -1, missed: [-1] },
    { name: 'Check the outline', minutes: 10, once: -2, missed: [], done: [-2] },
  ], runs: [full({ 'Write the methods draft': [0] }, { cap: 45, apply: true })] },
  { id: 'T13', title: 'Prior moves and duplicate prevention', deadline: 2, steps: [
    { ...custom('Previously moved practice', 20, [-4, -3, -2], [2]), missed: [-3, -2], prior: { from: -4, to: 1 } },
  ], runs: [partial({ 'Previously moved practice': [0] }, { apply: true })] },
  { id: 'T14', title: 'More than 100 misses', deadline: 6, steps: [
    ...Array.from({ length: 8 }, (_, index) => ({
      ...daily('Daily activity ' + (index + 1)), minutes: 1, from: -14, missed: Array.from({ length: 14 }, (_, day) => day - 14),
    })),
    weekly(),
  ], runs: [full({ 'Weekly practice': [0, 1] }, { selected: ['Weekly practice'], apply: true })] },
  { id: 'T15', title: 'Ordinary goal without misses', deadline: 5, steps: [
    { name: 'Completed preparation', minutes: 10, once: -1, missed: [], done: [-1] },
    { name: 'Today’s activity', minutes: 10, once: 0, missed: [] },
  ], runs: [] },
];

export function fixtureGoalTitle(scenario: Scenario) {
  return scenario.id + ' — ' + scenario.title;
}

export async function assertFixtureAccountOnly(tx: Prisma.TransactionClient) {
  if (await tx.user.findFirst({ where: { OR: [
    { id: { not: fixtureAccount.id } }, { email: { not: fixtureAccount.email } },
  ] }, select: { id: true } })) {
    throw new Error('The acceptance database contains a non-fixture user. Operation refused.');
  }
}

export async function seedFixtures(reset: boolean) {
  guardFixtureEnvironment();
  const { prisma } = await import('../src/utils/prisma.js');
  const dates = fixtureDates();
  const passwordHash = await bcrypt.hash(fixtureAccount.password, 10);
  return prisma.$transaction(async tx => {
    await assertFixtureAccountOnly(tx);
    const existing = await tx.user.findUnique({ where: { id: fixtureAccount.id }, select: { createdAt: true } });
    if (existing && !reset) {
      if (instantCivilDate(existing.createdAt, timeZone) !== dates.asOf) throw new Error('The fixture date has changed. Run reset to regenerate relative dates.');
      return dates;
    }
    if (existing) await tx.user.delete({ where: { id: fixtureAccount.id } });
    await tx.user.create({ data: {
      id: fixtureAccount.id, email: fixtureAccount.email, name: 'TDK Android Acceptance', passwordHash,
    } });
    for (const scenario of scenarios) {
      const goal = await tx.goal.create({ data: {
        userId: fixtureAccount.id, title: fixtureGoalTitle(scenario),
        createdAt: dates.date(-14), dueAt: dates.date(scenario.deadline),
        ...(scenario.id === 'T12' && { requirementSource: 'AI', rankField: 'Academy', difficultyScore: 60, pointsAwarded: 11, xpAwarded: 37 }),
      } });
      for (const [order, step] of scenario.steps.entries()) {
        const weekdays = step.weekdays?.map(dates.weekday).sort((a, b) => a - b);
        const saved = await tx.goalStep.create({ data: {
          goalId: goal.id, order, text: step.name, durationMinutes: step.minutes, createdAt: dates.date(step.from ?? -14),
          dueAt: step.once == null ? null : dates.date(step.once),
          repeat: step.daily ? 'daily' : weekdays ? 'weekly' : step.custom ? 'custom' : null,
          repeatDay: weekdays?.[0], repeatDays: weekdays ?? [], customDates: step.custom?.map(dates.civil) ?? [],
          ...(step.done?.length && { completions: { create: step.done.map(offset => ({ date: dates.date(offset) })) } }),
        } });
        if (step.prior) await tx.goalRecoveryMove.create({ data: {
          goalId: goal.id, stepId: saved.id, missedDate: dates.date(step.prior.from), recoveryDate: dates.date(step.prior.to),
        } });
      }
    }
    return dates;
  }, { timeout: 30_000 });
}
