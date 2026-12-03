import { createHash } from 'node:crypto';
import type { Prisma } from '@prisma/client';
import { GoalLifecycleError } from './goalCriticalSection.js';
import { mapStoredGoalToSnapshotInput } from './mapProgressSnapshotRows.js';
import { buildProgressSnapshot, type ProgressSnapshot } from './progressSnapshot.js';
import { authoritativeSchedulingTimeZone, instantCivilDate, utcCivilDate } from './recurrenceSchedule.js';

export const RECOVERY_LOOKBACK_DAYS = 14;
export const RECOVERY_HORIZON_DAYS = 366;
export const RECOVERY_ITEM_LIMIT = 100;

export const recoveryDateSelect = { select: { missedDate: true, recoveryDate: true } } as const;

export async function loadRecoveryContext(tx: Prisma.TransactionClient, userId: string, goalId: string, now: Date) {
  const goal = await tx.goal.findFirst({
    where: { id: goalId, userId, deletedAt: null },
    select: {
      id: true, title: true, createdAt: true, dueAt: true, completed: true, failedAt: true,
      steps: {
        orderBy: { id: 'asc' },
        select: {
          id: true, order: true, text: true, description: true, dueAt: true, repeat: true, repeatDay: true,
          repeatMonth: true, repeatDays: true, customDates: true, durationMinutes: true, createdAt: true,
          archivedAt: true, effectiveFrom: true, effectiveUntil: true,
          completions: { select: { stepId: true, date: true }, orderBy: { date: 'asc' } },
          recoveryMoves: { ...recoveryDateSelect, orderBy: { missedDate: 'asc' } },
        },
      },
    },
  });
  if (!goal) throw new GoalLifecycleError(404, 'Not found');
  const zone = authoritativeSchedulingTimeZone() ?? 'UTC';
  const asOf = instantCivilDate(now, zone);
  const completions = goal.steps.flatMap(step => step.completions);
  const moves = goal.steps.flatMap(step => step.recoveryMoves.map(move => ({
    stepId: step.id, missedDate: utcCivilDate(move.missedDate), recoveryDate: utcCivilDate(move.recoveryDate),
  })));
  const base = buildProgressSnapshot({
    ...mapStoredGoalToSnapshotInput({ goal, steps: goal.steps, completions, timeZone: zone }), asOf,
    pastHorizonDays: RECOVERY_LOOKBACK_DAYS, futureHorizonDays: RECOVERY_HORIZON_DAYS - 1,
  });
  const snapshot = overlayRecoverySnapshot(base, moves);
  const active = new Set(goal.steps.filter(step => step.archivedAt === null).map(step => step.id));
  const recoveryTargets = new Set(moves.map(move => occurrenceKey(move.stepId, move.recoveryDate)));
  const eligible = snapshot.occurrences
    .filter(row => row.date < asOf && row.status === 'MISSED' && active.has(row.stepId) &&
      !recoveryTargets.has(occurrenceKey(row.stepId, row.date)))
    .sort((a, b) => a.date.localeCompare(b.date) || a.stepId.localeCompare(b.stepId))
    .map(({ stepId, date: missedDate }) => ({ stepId, missedDate }));
  const deadline = snapshot.goal.deadline;
  const canPlan = !goal.completed && !goal.failedAt && eligible.length > 0 &&
    (deadline === null || (deadline >= asOf && !snapshot.window.truncatedFuture));
  const fingerprint = createHash('sha256').update(JSON.stringify({ goal, zone, asOf })).digest('hex');
  return {
    snapshot, moves, eligible, canPlan, fingerprint, timeZone: zone,
    scope: {
      missedWindowDays: RECOVERY_LOOKBACK_DAYS, workload: 'goal_only' as const,
      coverage: 'eligible_misses_in_window' as const,
      olderMissesNotAssessed: snapshot.window.truncatedPast,
      planningHorizonDays: RECOVERY_HORIZON_DAYS, maxOccurrences: RECOVERY_ITEM_LIMIT,
      repeatedRecoverySupported: false,
    },
  };
}

export type RecoveryContext = Awaited<ReturnType<typeof loadRecoveryContext>>;
export type RecoveryMove = { stepId: string; missedDate: string; recoveryDate: string };
export const occurrenceKey = (stepId: string, date: string) => JSON.stringify([stepId, date]);

export function resolveRecoveryScope(context: RecoveryContext, selectedStepIds?: string[]) {
  const selectedIds = selectedStepIds && new Set(selectedStepIds);
  const selected = selectedIds ? context.eligible.filter(item => selectedIds.has(item.stepId)) : context.eligible;
  if (selectedIds && new Set(selected.map(item => item.stepId)).size !== selectedIds.size) {
    throw new GoalLifecycleError(400, 'Every selected step must have an eligible miss in this goal.');
  }
  if (selected.length > RECOVERY_ITEM_LIMIT) {
    throw new GoalLifecycleError(409, `This selection has ${selected.length} misses. Select steps totaling at most ${RECOVERY_ITEM_LIMIT} misses.`);
  }
  return selected;
}

export function overlayRecoverySnapshot(snapshot: ProgressSnapshot, moves: RecoveryMove[]): ProgressSnapshot {
  if (!moves.length) return snapshot;
  const sources = new Set(moves.map(move => occurrenceKey(move.stepId, move.missedDate)));
  const targets = new Set(moves.map(move => occurrenceKey(move.stepId, move.recoveryDate)));
  const occurrences = snapshot.occurrences.filter(row => !sources.has(occurrenceKey(row.stepId, row.date)));
  const unscheduledCompletions = snapshot.unscheduledCompletions.filter(row => !targets.has(occurrenceKey(row.stepId, row.date)));
  const completionsOutsideWindow = [...snapshot.completionsOutsideWindow];
  const targetCompletions = new Set(snapshot.unscheduledCompletions.map(row => occurrenceKey(row.stepId, row.date)));
  for (const { stepId, recoveryDate: date } of moves) {
    const done = targetCompletions.has(occurrenceKey(stepId, date));
    if (!snapshot.window.from || !snapshot.window.to || date < snapshot.window.from || date > snapshot.window.to) {
      if (done) completionsOutsideWindow.push({ stepId, date, evidence: 'self_report', scheduled: true });
      continue;
    }
    const status = done ? 'DONE' : date < snapshot.asOf ? 'MISSED' : date > snapshot.asOf ? 'FUTURE' : 'TODO';
    occurrences.push({ stepId, date, status, evidence: done ? 'self_report' : 'no_completion_row' });
  }
  occurrences.sort((a, b) => a.date.localeCompare(b.date) || a.stepId.localeCompare(b.stepId));
  const summary = { done: 0, missed: 0, todo: 0, future: 0, total: occurrences.length };
  for (const row of occurrences) summary[row.status.toLowerCase() as 'done' | 'missed' | 'todo' | 'future']++;
  return { ...snapshot, occurrences, summary, unscheduledCompletions, completionsOutsideWindow };
}

export function publicRecoveryContext({ fingerprint: _fingerprint, ...context }: RecoveryContext) {
  return context;
}
