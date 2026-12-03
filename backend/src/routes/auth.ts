import bcrypt from 'bcrypt';
import fs from 'fs';
import fsp from 'fs/promises';
import os from 'os';
import path from 'path';
import { pipeline } from 'stream/promises';
import { Request, Response, Router } from 'express';
import cors from 'cors';
import express from 'express';
import { DeleteObjectCommand, GetObjectCommand, S3Client, PutObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import ffmpeg from 'fluent-ffmpeg';
import ffmpegPath from 'ffmpeg-static';

import { Prisma } from '@prisma/client';
import { classifyCreatedGoal, dateFromYmd, rewardsAfterDeadlineChange, rewardsForDifficultyScore, stableDifficultyScore } from '../goals/classifyGoal.js';
import { rankingInvalidationPatch, rankingRewardsForMode, rankingSubmissionDenial, resolveRankingEligibility } from '../goals/rankingEligibility.js';
import { challengeSubmissionDenial, createRankingChallenge, hashRankingChallenge, rankingProofDeadline } from '../goals/rankingChallenge.js';
import {
  moderationFailure,
  moderationUpdateForStatus,
  releasedProofUrl,
  requestContentModeration,
  SAMPLED_FRAME_LIMITATION,
} from '../goals/contentModeration.js';
import { generateGoalPlan } from '../goals/generateGoalPlan.js';
import { createPlannerTrace } from '../goals/plannerTrace.js';
import { goalPlanMessages, requestGoalModel } from '../goals/goalModelContract.js';
import { acceptAiSuggestion, claimSuggestionOnce, signAiSuggestion, SuggestionAlreadyUsed } from '../goals/suggestionToken.js';
import { autoReviewFailureWrite, rejectionReason } from '../goals/proofFeedback.js';
import {
  MAX_PROOF_FRAMES,
  MAX_PROOF_FRAME_BYTES,
  limitFramesByBytes,
  proofSampleFps,
  readVideoDurationSeconds,
  requiredRepCount,
} from '../goals/proofSampling.js';
import { GoalLifecycleError, withLockedGoal } from '../goals/goalCriticalSection.js';
import { recoveryDateSelect } from '../goals/recoveryContext.js';
import { invalidateConfirmationsForUser, revokeBrowserSessions } from '../mcp/confirmations.js';
import { revokeMcpTokensForUser } from '../mcp/tokens.js';
import { createMcpTokenRouter } from './mcpTokens.js';
import { createRecoveryConfirmationApi } from './recoveryConfirmationApi.js';
import { createRecoveryRouter } from './recovery.js';
import {
  commitReplacement,
  completionAllowed,
  immutableFieldChange,
  planReplacement,
  readDurationMinutes,
  scheduledOnCivilDate,
  stepHistory,
  archiveDecision,
  completionToggleDecision,
} from '../goals/stepLifecycle.js';
import {
  authoritativeSchedulingTimeZone,
  civilToLocalDay,
  dashboardProgressPercent,
  todayOccurrencePercent,
  instantCivilDate,
  isStepScheduledOnCivilDay,
  isStepScheduledOnDay,
  isUtcMidnightInstant,
  localCivilDate,
  prepareCustomDates,
  normalizedRepeatSelection,
  scheduleWriteError,
  stepLaterThanGoalError,
  stepOutsideActiveRangeError,
  storedInstantCivilDate,
  tryTimeZone,
  utcCivilDate,
  utcMidnightFromCivil,
} from '../goals/recurrenceSchedule.js';
import {
  applyEventEdit,
  definitionFromRow,
  ensureEventDefinitions,
  eventWriteFromLegacy,
  excludeOccurrence,
  nextOccurrence,
  normalizeEventWrite,
  addCivilDays,
  occurrencesBetween,
  publicDefinition,
  publicOccurrence,
  type StoredEventDefinition,
} from '../events/eventSchedule.js';
import { mockReviewAccess } from '../goals/mockReviewAccess.js';
import { proofDecisionNotice } from '../goals/proofDecisionNotice.js';
import {
  applyProofDecision,
  ProofDecisionConflict,
  type LockedGoalReward,
  type LockedProofAttempt,
  type LockedUserStreak,
  type ProofApprovalDb,
  type ProofDecisionInput,
  type ProofDecisionResult,
} from '../goals/proofApproval.js';
import { clearedGoalStreak, nextGoalStreak } from '../goals/streak.js';
import {
  AntiFarmStale,
  antiFarmFingerprint,
  needsFarmModel,
  rewardsForSnapshot,
  settleApprovalRewards,
  type AntiFarmGoal,
  type AntiFarmRecent,
} from '../goals/antiFarm.js';
import { applyCustomCompletion, rewardSubject, type CustomCompletionDb, type CustomCompletionPatch } from '../goals/customCompletion.js';
import {
  activeGoalFilter,
  approvedProofDeleteDenial,
  denialForGoalEdit,
  proofsEligibleForDeletion,
  userCompletionDecision,
} from '../goals/lifecycle.js';
import { prisma } from '../utils/prisma.js';
import { getConfig } from '../utils/config.js';
import {
  assertStoredRefreshToken,
  refreshTokenMaterial,
  signAccessToken,
  signRefreshToken,
  verifyAccessToken,
  verifyRefreshToken,
  writeRefreshHashIfUnchanged,
} from '../auth/tokens.js';
import {
  AiGoalSuggestSchema,
  ChangePasswordSchema,
  CreateGoalStepSchema,
  CreateEventSchema,
  CreateGoalSchema,
  EventDefinitionSchema,
  LeaderboardFieldQuerySchema,
  ListRangeSchema,
  LoginSchema,
  LogoutSchema,
  RefreshSchema,
  RegisterSchema,
  ToggleGoalStepCompletionSchema,
  UpdateEventSchema,
  UpdateEventDefinitionSchema,
  ReplaceGoalStepSchema,
  UpdateGoalStepSchema,
  UpdateGoalSchema,
  UpdateMeSchema,
} from '../schemas/authSchemas.js';

export const authRouter = Router();

const goalStepSelect = {
  id: true,
  goalId: true,
  text: true,
  description: true,
  order: true,
  dueAt: true,
  repeat: true,
  repeatDay: true,
  repeatMonth: true,
  repeatDays: true,
  durationMinutes: true,
  createdAt: true,
  archivedAt: true,
  effectiveFrom: true,
  effectiveUntil: true,
  replacesStepId: true,
  customDates: true,
} as const;

const goalStepRecoverySelect = { ...goalStepSelect, recoveryMoves: recoveryDateSelect } as const;

function withMoveMetadata<T extends { recoveryMoves: Array<{ missedDate: Date; recoveryDate: Date }> }>(row: T) {
  const { recoveryMoves, ...step } = row;
  return recoveryMoves.length ? { ...step, recoveryMoves } : step;
}

async function assertRecoveryDeadline(tx: Prisma.TransactionClient, goalId: string, dueAt: Date | null | undefined) {
  if (!dueAt) return;
  const deadline = utcMidnightFromCivil(storedInstantCivilDate(dueAt, authoritativeSchedulingTimeZone()));
  if (deadline && await tx.goalRecoveryMove.findFirst({
    where: { goalId, recoveryDate: { gt: deadline } }, select: { id: true },
  })) throw new GoalLifecycleError(409, 'Deadline would exclude a recovery occurrence');
}

function assertCanArchiveRecoveryStep(step: { recoveryMoves: Array<{ recoveryDate: Date }> }, today: string) {
  if (step.recoveryMoves.some(move => move.recoveryDate.toISOString().slice(0, 10) >= today)) {
    throw new GoalLifecycleError(409, 'Step has a current or future recovery occurrence');
  }
}

const prismaAny: any = prisma;

/** Every step row, in stable pages. Progress and history must not stop at 200. */
async function allGoalSteps(args: { where: any; select: any; orderBy: any }): Promise<any[]> {
  const pageSize = 200;
  const rows: any[] = [];
  for (let skip = 0; skip < 100_000; skip += pageSize) {
    const page = await prismaAny.goalStep.findMany({ where: args.where, select: args.select, orderBy: args.orderBy, skip, take: pageSize });
    rows.push(...page);
    if (page.length < pageSize) return rows;
  }
  return rows;
}

if (ffmpegPath) {
  try {
    ffmpeg.setFfmpegPath(String(ffmpegPath));
  } catch {
  }
}

function getS3ClientOrNull() {
  const config = getConfig();
  if (!config.s3Region || !config.s3Bucket || !config.awsAccessKeyId || !config.awsSecretAccessKey) return null;
  const s3 = new S3Client({
    region: config.s3Region,
    credentials: {
      accessKeyId: config.awsAccessKeyId,
      secretAccessKey: config.awsSecretAccessKey,
    },
  });
  return { s3, bucket: config.s3Bucket };
}

async function lockOwnedGoal(tx: Prisma.TransactionClient, goalId: string, userId: string) {
  const rows = await tx.$queryRaw<Array<{ completed: boolean; failedAt: Date | null; deletedAt: Date | null }>>(
    Prisma.sql`SELECT completed, "failedAt", "deletedAt" FROM "Goal" WHERE id = ${goalId} AND "userId" = ${userId} FOR UPDATE`
  );
  return rows[0] ?? null;
}

function asRankField(value: unknown): 'Sport' | 'Academy' | 'Entertainment' | null {
  if (value === 'Sport' || value === 'Academy' || value === 'Entertainment') return value;
  return null;
}

function asRequirementSource(value: unknown): 'USER' | 'AI' | null {
  if (value === 'USER' || value === 'AI') return value;
  return null;
}

function proofDb(tx: Prisma.TransactionClient): ProofApprovalDb {
  return {
    async lockAttempt(attemptId: string): Promise<LockedProofAttempt | null> {
      const rows = await tx.$queryRaw<Array<{ id: string; userId: string; goalId: string; status: string; awardedPoints: number | null; awardedXp: number | null; challengeHash: string | null; moderationStatus: string | null }>>(
        Prisma.sql`SELECT id, "userId", "goalId", status::text AS status, "awardedPoints", "awardedXp", "challengeHash", "moderationStatus"::text AS "moderationStatus" FROM "SmartGoalProofAttempt" WHERE id = ${attemptId} FOR UPDATE`
      );
      const row = rows[0];
      if (!row) return null;
      const status = String(row.status);
      if (status !== 'PENDING_UPLOAD' && status !== 'PENDING_REVIEW' && status !== 'APPROVED' && status !== 'REJECTED' && status !== 'NEEDS_CLARIFICATION') return null;
      const moderationStatus = row.moderationStatus === 'CLEAR' || row.moderationStatus === 'FLAGGED' || row.moderationStatus === 'UNCERTAIN' ? row.moderationStatus : null;
      return {
        id: String(row.id),
        userId: String(row.userId),
        goalId: String(row.goalId),
        status,
        awardedPoints: Number(row.awardedPoints ?? 0),
        awardedXp: Number(row.awardedXp ?? 0),
        challengeHash: row.challengeHash == null ? null : String(row.challengeHash),
        moderationStatus,
      };
    },
    async lockGoal(goalId: string, userId: string): Promise<LockedGoalReward | null> {
      const rows = await tx.$queryRaw<Array<Record<string, unknown>>>(
        Prisma.sql`SELECT id, "userId", completed, "failedAt", "rankField"::text AS "rankField", title, description, "requirementSource"::text AS "requirementSource", "difficultyScore", "pointsAwarded", "xpAwarded", "rankingEligible" FROM "Goal" WHERE id = ${goalId} AND "userId" = ${userId} FOR UPDATE`
      );
      const row = rows[0];
      if (!row) return null;
      return {
        id: String(row.id),
        userId: String(row.userId),
        completed: row.completed === true,
        failedAt: row.failedAt instanceof Date ? row.failedAt : row.failedAt ? new Date(String(row.failedAt)) : null,
        rankField: asRankField(row.rankField),
        title: String(row.title ?? ''),
        description: row.description == null ? null : String(row.description),
        requirementSource: asRequirementSource(row.requirementSource),
        difficultyScore: row.difficultyScore == null ? null : Number(row.difficultyScore),
        pointsAwarded: row.pointsAwarded == null ? null : Number(row.pointsAwarded),
        xpAwarded: row.xpAwarded == null ? null : Number(row.xpAwarded),
        rankingEligible: row.rankingEligible === true ? true : row.rankingEligible === false ? false : null,
      };
    },
    async lockUser(userId: string): Promise<LockedUserStreak | null> {
      const rows = await tx.$queryRaw<Array<{ id: string; name: string | null; goalStreakDays: number | null; lastGoalCompletedAt: Date | null }>>(
        Prisma.sql`SELECT id, name, "goalStreakDays", "lastGoalCompletedAt" FROM "User" WHERE id = ${userId} FOR UPDATE`
      );
      const row = rows[0];
      if (!row) return null;
      return {
        id: String(row.id),
        name: String(row.name ?? ''),
        goalStreakDays: Number(row.goalStreakDays ?? 0),
        lastGoalCompletedAt: row.lastGoalCompletedAt ? new Date(row.lastGoalCompletedAt) : null,
      };
    },
    async updateAttempt(attemptId, data) {
      const updated = await tx.smartGoalProofAttempt.updateMany({
        where: { id: attemptId, status: 'PENDING_REVIEW' },
        data,
      });
      return updated.count;
    },
    async markGoalCompleted(goalId, userId) {
      const updated = await tx.goal.updateMany({
        where: activeGoalFilter(goalId, userId),
        data: { completed: true },
      });
      return updated.count;
    },
    async rankingAlreadySettled(goalId, exceptAttemptId) {
      const settled = await tx.smartGoalProofAttempt.count({
        where: { goalId, status: 'APPROVED', id: { not: exceptAttemptId } },
      });
      return settled > 0;
    },
    async addUserRewards(userId, delta) {
      const data: Record<string, { increment: number }> = {};
      if (delta.xp > 0) data.xp = { increment: delta.xp };
      if (delta.points > 0 && delta.scoreField) data[delta.scoreField] = { increment: delta.points };
      if (!Object.keys(data).length) return;
      await tx.user.update({ where: { id: userId }, data, select: { id: true } });
    },
    async saveStreak(userId, streak) {
      await tx.user.update({ where: { id: userId }, data: streak, select: { id: true } });
    },
  };
}

function customCompletionDb(tx: Prisma.TransactionClient): CustomCompletionDb {
  const locked = proofDb(tx);
  return {
    lockUser: userId => locked.lockUser(userId),
    async lockGoal(goalId, userId) {
      const goal = await locked.lockGoal(goalId, userId);
      if (!goal) return null;
      return { ...goal, userId };
    },
    listRecent: (ownerId, goal) => listRecentAntiFarmGoals(tx, ownerId, goal),
    async updateGoal(goalId, userId, data) {
      await assertRecoveryDeadline(tx, goalId, data.dueAt);
      const updated = await tx.goal.updateMany({
        where: activeGoalFilter(goalId, userId),
        data: { ...data, completedAt: new Date() },
      });
      return updated.count;
    },
    addUserRewards: (ownerId, delta) => locked.addUserRewards(ownerId, delta),
    saveStreak: (ownerId, streak) => locked.saveStreak(ownerId, streak),
  };
}

async function listRecentAntiFarmGoals(
  db: { goal: { findMany: (args: any) => Promise<any[]> } },
  userId: string,
  goal: { id: string; rankField: string | null }
): Promise<AntiFarmRecent[]> {
  if (!goal.rankField) return [];
  const rows = await db.goal.findMany({
    where: {
      userId,
      completed: true,
      requirementSource: 'AI',
      rankField: goal.rankField,
      id: { not: goal.id },
    },
    orderBy: [{ createdAt: 'desc' }],
    take: 50,
    select: { id: true, title: true, description: true, difficultyScore: true },
  });
  return rows.map(row => ({
    id: String(row.id),
    title: String(row.title ?? ''),
    description: row.description == null ? null : String(row.description),
    difficultyScore: row.difficultyScore == null ? null : Number(row.difficultyScore),
  }));
}

async function listRecentForRankingReward(
  db: {
    goal: { findMany: (args: any) => Promise<any[]> };
    smartGoalProofAttempt: { findMany: (args: any) => Promise<any[]> };
  },
  userId: string,
  goal: { id: string; rankField: string | null }
): Promise<AntiFarmRecent[]> {
  const completed = await listRecentAntiFarmGoals(db, userId, goal);
  if (!goal.rankField) return completed;
  const rows = await db.smartGoalProofAttempt.findMany({
    where: {
      userId,
      status: 'APPROVED',
      goal: { id: { not: goal.id }, requirementSource: 'AI', rankField: goal.rankField },
    },
    select: { goal: { select: { id: true, title: true, description: true, difficultyScore: true } } },
    take: 50,
  });
  const byId = new Map(completed.map(item => [item.id, item]));
  for (const row of rows) {
    const item = row?.goal;
    if (!item || byId.has(String(item.id))) continue;
    byId.set(String(item.id), {
      id: String(item.id),
      title: String(item.title ?? ''),
      description: item.description == null ? null : String(item.description),
      difficultyScore: item.difficultyScore == null ? null : Number(item.difficultyScore),
    });
  }
  return [...byId.values()].slice(0, 50);
}

const AI_PROOF_APPROVAL_ENABLED = false;

async function decideRewardsOutsideLock(goal: AntiFarmGoal, recent: AntiFarmRecent[]) {
  const hasApiKey = !!process.env.OPENAI_API_KEY;
  if (!needsFarmModel(goal, recent, hasApiKey)) {
    return rewardsForSnapshot(goal, recent, null, hasApiKey ? 'model' : 'heuristic');
  }
  const decision = await runOpenAiSmartGoalFarmCheck({
    apiKey: process.env.OPENAI_API_KEY as string,
    newGoal: {
      title: goal.title,
      description: goal.description,
      difficultyScore: goal.difficultyScore,
      rankField: goal.rankField,
    },
    completedGoals: recent.map(item => ({
      title: item.title,
      description: item.description,
      difficultyScore: item.difficultyScore,
    })),
  }).catch(() => null);
  return rewardsForSnapshot(goal, recent, decision?.farm === true, 'model');
}

async function runProofDecisionTx(
  input: ProofDecisionInput,
  rewardsFor: (tx: Prisma.TransactionClient, goal: LockedGoalReward) => Promise<{ points: number; xp: number }>,
  now = new Date()
): Promise<ProofDecisionResult> {
  const result = await prisma.$transaction(
    tx => applyProofDecision(proofDb(tx), input, goal => rewardsFor(tx, goal), now),
    { maxWait: 5000, timeout: 20000 }
  );
  if (result.ok && result.awardedPoints > 0 && result.rankField) {
    await refreshLeaderboardTop(result.rankField);
  }
  return result;
}

async function commitProofDecision(
  input: ProofDecisionInput,
  now = new Date()
): Promise<ProofDecisionResult> {
  try {
    if (input.decision === 'REJECT') {
      return await runProofDecisionTx(input, async () => ({ points: 0, xp: 0 }), now);
    }
    return await settleApprovalRewards({
      maxAttempts: 3,
      load: async () => {
        const attempt = await prismaAny.smartGoalProofAttempt.findFirst({
          where: { id: input.attemptId },
          select: { id: true, userId: true, goalId: true, status: true },
        });
        if (!attempt || attempt.status !== 'PENDING_REVIEW') return null;
        if (input.userId && attempt.userId !== input.userId) return null;
        if (input.goalId && attempt.goalId !== input.goalId) return null;
        const goal = await prismaAny.goal.findFirst({
          where: { id: attempt.goalId, userId: attempt.userId },
          select: {
            id: true,
            userId: true,
            completed: true,
            failedAt: true,
            rankField: true,
            title: true,
            description: true,
            requirementSource: true,
            difficultyScore: true,
            pointsAwarded: true,
            xpAwarded: true,
          },
        });
        if (!goal || goal.failedAt) return null;
        const recent = await listRecentForRankingReward(prismaAny, goal.userId, goal);
        return { goal, recent };
      },
      decide: decideRewardsOutsideLock,
      commit: (rewards, fingerprint) =>
        runProofDecisionTx(input, async (tx, goal) => {
          if (fingerprint === null) {
            if (goal.failedAt) return { points: 0, xp: 0 };
            throw new AntiFarmStale();
          }
          const recentNow = await listRecentForRankingReward(tx, goal.userId, goal);
          if (antiFarmFingerprint(goal, recentNow) !== fingerprint) throw new AntiFarmStale();
          return { points: rewards.points, xp: 0 };
        }, now),
    });
  } catch (error) {
    if (error instanceof ProofDecisionConflict) return error.result;
    if (error instanceof AntiFarmStale) return { ok: false, error: 'Reward check changed, try again' };
    throw error;
  }
}

async function runOpenAiSmartGoalFarmCheck(params: {
  apiKey: string;
  newGoal: { title: string; description: string | null; difficultyScore: number | null; rankField: string | null };
  completedGoals: { title: string; description: string | null; difficultyScore: number | null }[];
}): Promise<{ farm: boolean; reason: string | null }> {
  const { apiKey, newGoal, completedGoals } = params;

  const system =
    'You compare one new goal with completed goals. Different words or another language can name the same action. Similar wording does not make two actions the same. Ignore deadlines and difficulty scores. Pick the single strongest completed goal of the same action. Strength is the achievement itself: a larger count, heavier load, longer distance, or harder measured result. If none is the same action, there is no match. comparison describes the NEW goal against that one completed goal. "higher" means the new result is strictly larger or harder. "lower" means the new result is smaller or easier. "equal" means the same result. Example: a new count of 25 against a completed count of 30 is "lower" because 25 is smaller than 30. Quote both results before choosing. Return ONLY JSON: {"sameAction":true|false,"bestCompletedTitle":"title or empty","newResult":"quoted new result","bestResult":"quoted completed result","analysis":"one sentence naming both values and which is larger","comparison":"higher|equal|lower|none"}. Use comparison "none" when sameAction is false.';

  const userText =
    `NEW goal:\n` +
    `- title: ${newGoal.title}\n` +
    `- description: ${newGoal.description ?? ''}\n` +
    `- field: ${newGoal.rankField ?? ''}\n\n` +
    `COMPLETED goals:\n` +
    completedGoals
      .slice(0, 50)
      .map((g, i) => `#${i + 1} title=${g.title}; description=${g.description ?? ''}`)
      .join('\n') +
    `\n\nReturn ONLY valid JSON: {"sameAction":true|false,"bestCompletedTitle":"title or empty","newResult":"...","bestResult":"...","analysis":"one sentence","comparison":"higher|equal|lower|none"}. No extra text.`;

  const resp = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: process.env.OPENAI_MODEL ?? 'gpt-4o-mini',
      temperature: 0.0,
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: userText },
      ],
    }),
  });

  const data: any = await resp.json().catch(() => null);
  if (!resp.ok) {
    const msg = data?.error?.message ? String(data.error.message) : 'AI request failed';
    throw new Error(msg);
  }

  const content = String(data?.choices?.[0]?.message?.content ?? '').trim();
  const jsonText = extractFirstJsonObject(content);
  let parsed: any = null;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    throw new Error('AI response was not valid JSON');
  }

  const sameAction = parsed?.sameAction === true;
  const comparison = String(parsed?.comparison ?? '').trim().toLowerCase();
  const bestCompletedTitle = typeof parsed?.bestCompletedTitle === 'string' ? parsed.bestCompletedTitle.trim() : '';
  const newResult = typeof parsed?.newResult === 'string' ? parsed.newResult.trim() : '';
  const bestResult = typeof parsed?.bestResult === 'string' ? parsed.bestResult.trim() : '';
  const analysis = typeof parsed?.analysis === 'string' ? parsed.analysis.trim() : '';
  const farm = sameAction && (comparison === 'equal' || comparison === 'lower');
  const reason = analysis || (sameAction
    ? `${comparison || 'unspecified'} than ${bestCompletedTitle || 'unnamed goal'}`
    : 'no matching action');
  // console.log(
  //   '[farm-debug]',
  //   JSON.stringify({
  //     farm,
  //     sameAction,
  //     comparison,
  //     bestCompletedTitle,
  //     newResult,
  //     bestResult,
  //     analysis,
  //     reason,
  //     newGoal: { title: newGoal.title, description: newGoal.description },
  //     raw: content.slice(0, 900),
  //   })
  // );
  return { farm, reason };
}

function startOfLocalDay(d: Date) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

function endOfLocalDay(d: Date) {
  const x = new Date(d);
  x.setHours(23, 59, 59, 999);
  return x;
}

async function createProofDecisionNotification(params: {
  userId: string;
  goalId: string;
  attemptId: string;
  status: 'APPROVED' | 'REJECTED' | 'NEEDS_CLARIFICATION';
  reviewer: 'admin' | 'AI';
  reason?: string | null;
}) {
  const { userId, goalId, attemptId, status, reviewer, reason } = params;
  const goal = await prismaAny.goal.findFirst({ where: { id: goalId }, select: { id: true, title: true } });
  const goalTitle = String(goal?.title ?? 'Goal');
  const notice = proofDecisionNotice({ goalTitle, status, reviewer, reason });
  await prismaAny.userNotification.create({
    data: {
      userId,
      type: 'proof_decision',
      title: notice.title,
      body: notice.body,
      data: { goalId, goalTitle, attemptId, status, reviewer: notice.reviewer, reason: notice.reason },
    },
    select: { id: true },
  });
}

async function deleteStoredProofObjects(keys: Array<string | null | undefined>) {
  const s3c = getS3ClientOrNull();
  if (!s3c) return;
  for (const key of keys) {
    if (!key) continue;
    try {
      await s3c.s3.send(new DeleteObjectCommand({ Bucket: s3c.bucket, Key: key }));
    } catch {
    }
  }
}

function isStepScheduledToday(step: any, now: Date) {
  return isStepScheduledOnDay(step, now);
}

function stepIsDueOnCivilDay(step: any, goal: any, civilToday: string, timeZone: string | null): boolean {
  if (goal?.dueAt && storedInstantCivilDate(new Date(goal.dueAt), timeZone) < civilToday) return false;
  const goalCreated = goal?.createdAt ? instantCivilDate(new Date(goal.createdAt), timeZone) : civilToday;
  const stepCreated = step?.createdAt ? instantCivilDate(new Date(step.createdAt), timeZone) : goalCreated;
  let start = stepCreated > goalCreated ? stepCreated : goalCreated;
  if (step?.effectiveFrom) {
    const from = storedInstantCivilDate(new Date(step.effectiveFrom), timeZone);
    if (from > start) start = from;
  }
  if (start > civilToday) return false;
  return isStepScheduledOnCivilDay(step, civilToday, timeZone);
}

async function completionIdsOnCivilDay(stepIds: string[], civilToday: string, timeZone: string | null): Promise<Set<string>> {
  if (!stepIds.length) return new Set();
  const anchor = utcMidnightFromCivil(civilToday);
  if (!anchor) return new Set();
  const rows = await prismaAny.goalStepCompletion.findMany({
    where: {
      stepId: { in: stepIds },
      date: {
        gte: new Date(anchor.getTime() - 36 * 60 * 60 * 1000),
        lte: new Date(anchor.getTime() + 36 * 60 * 60 * 1000),
      },
    },
    select: { stepId: true, date: true },
  });
  const done = new Set<string>();
  for (const row of rows as Array<{ stepId: string; date: Date }>) {
    if (storedInstantCivilDate(new Date(row.date), timeZone) === civilToday) done.add(String(row.stepId));
  }
  return done;
}

function storedCustomDates(data: { repeat?: string | null; customDates?: string[] | null }): string[] {
  if (String(data.repeat ?? '').trim().toLowerCase() !== 'custom') return [];
  const prepared = prepareCustomDates(data.customDates);
  return prepared.ok ? prepared.dates : [];
}

function eventRowData(userId: string, normalized: { definition: StoredEventDefinition; startAt: Date; endAt: Date }) {
  const definition = normalized.definition;
  return {
    userId,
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
    startAt: normalized.startAt,
    endAt: normalized.endAt,
    seriesId: null,
    seriesStartAt: null,
    seriesEndAt: null,
  };
}

async function loadEventDefinitions(userId: string) {
  await ensureEventDefinitions(prismaAny, userId);
  const rows = await prismaAny.event.findMany({
    where: { userId },
    orderBy: [{ startAt: 'asc' }, { title: 'asc' }],
  });
  return (rows as any[])
    .map(row => definitionFromRow(row))
    .filter((row): row is NonNullable<ReturnType<typeof definitionFromRow>> => row != null);
}

function presentedDefinition(definition: StoredEventDefinition & { id: string }) {
  const first = occurrencesBetween(definition, definition.startDate, definition.endDate)[0];
  const startAt = first?.startAt ?? new Date(`${definition.startDate}T00:00:00`);
  const endAt = first?.endAt ?? null;
  return publicDefinition(definition, startAt, endAt);
}

function normalizeIncomingEvent(body: unknown, existing: (StoredEventDefinition & { id: string }) | null) {
  const record = body && typeof body === 'object' ? body as Record<string, unknown> : {};
  if (typeof record.startDate === 'string') {
    const parsed = (existing ? UpdateEventDefinitionSchema : EventDefinitionSchema).safeParse(body);
    if (!parsed.success) return { ok: false as const, error: 'Invalid payload' };
    return existing ? applyEventEdit(existing, parsed.data) : normalizeEventWrite(parsed.data);
  }
  const parsed = (existing ? UpdateEventSchema : CreateEventSchema).safeParse(body);
  if (!parsed.success) return { ok: false as const, error: 'Invalid payload' };
  const legacy = eventWriteFromLegacy({
    title: parsed.data.title ?? existing?.title ?? '',
    description: parsed.data.description === undefined ? existing?.description : parsed.data.description,
    startAt: parsed.data.startAt ?? `${existing?.startDate ?? '1970-01-01'}T00:00:00.000Z`,
    endAt: parsed.data.endAt,
    repeat: parsed.data.repeat === undefined ? existing?.repeat : parsed.data.repeat,
    seriesEndAt: 'seriesEndAt' in parsed.data ? parsed.data.seriesEndAt : null,
  });
  return existing ? applyEventEdit(existing, legacy) : normalizeEventWrite(legacy);
}

function scoreFieldForRankField(field: 'Sport' | 'Academy' | 'Entertainment') {
  if (field === 'Sport') return 'sportScore';
  if (field === 'Entertainment') return 'entertainmentScore';
  return 'academyScore';
}

function computeLevelFromXp(xp: number) {
  const lvl = Math.floor(Number(xp ?? 0) / 100) + 1;
  return Math.max(1, lvl);
}

async function updateGoalStreakForUser(userId: string, now = new Date()) {
  await prisma.$transaction(async (tx) => {
    const rows = await tx.$queryRaw<Array<{ goalStreakDays: number | null; lastGoalCompletedAt: Date | null }>>(
      Prisma.sql`SELECT "goalStreakDays", "lastGoalCompletedAt" FROM "User" WHERE id = ${userId} FOR UPDATE`
    );
    const user = rows[0];
    if (!user) return;
    const next = nextGoalStreak({ goalStreakDays: Number(user.goalStreakDays ?? 0) }, now);
    await tx.user.update({ where: { id: userId }, data: next, select: { id: true } });
  });
}

function inferRankFieldFromDescription(desc: string | null | undefined): 'Sport' | 'Academy' | 'Entertainment' | null {
  const t = (desc || '').toLowerCase();
  if (t.includes('field:sport') || t.includes('field: sport')) return 'Sport';
  if (t.includes('field:entertainment') || t.includes('field: entertainment')) return 'Entertainment';
  if (t.includes('field:academy') || t.includes('field: academy')) return 'Academy';
  return null;
}

async function refreshLeaderboardTop(field: 'Sport' | 'Academy' | 'Entertainment') {
  const scoreField = scoreFieldForRankField(field);
  const top = await prismaAny.user.findFirst({
    where: { [scoreField]: { gt: 0 } },
    orderBy: [{ [scoreField]: 'desc' }, { updatedAt: 'asc' }],
    select: { id: true, name: true, [scoreField]: true },
  });

  const points = top ? Number(top[scoreField] ?? 0) : 0;
  const userId = top?.id ?? null;
  const userName = top?.name ?? null;

  await prismaAny.leaderboardTop.upsert({
    where: { field },
    create: { field, userId, userName, points },
    update: { userId, userName, points },
  });
}

function hasInvalidEmail(error: z.ZodError) {
  return error.issues.some(issue => issue.path[0] === 'email');
}

function getAccessTokenFromReq(req: Request): string | null {
  const raw = req.header('authorization') || req.header('Authorization');
  if (!raw) return null;
  const m = raw.match(/^Bearer\s+(.+)$/i);
  return m ? m[1] : null;
}

authRouter.use('/me/recovery-confirmations', createRecoveryConfirmationApi({
  db: prisma,
  authenticate(req) {
    const token = getAccessTokenFromReq(req);
    if (!token || token.startsWith('sgmcp_')) return null;
    try {
      return verifyAccessToken(token).sub;
    } catch {
      return null;
    }
  },
}));

authRouter.use('/me/mcp-tokens', createMcpTokenRouter({
  db: prisma,
  port: () => getConfig().port,
  authenticate(req) {
    const token = getAccessTokenFromReq(req);
    if (!token || token.startsWith('sgmcp_')) return null;
    try {
      return verifyAccessToken(token).sub;
    } catch {
      return null;
    }
  },
}));

authRouter.use('/goals/:goalId/recovery', createRecoveryRouter({
  db: prisma,
  lockOwnedGoal,
  secret: () => getConfig().jwtAccessSecret,
  authenticate(req) {
    const token = getAccessTokenFromReq(req);
    if (!token) return null;
    try {
      return verifyAccessToken(token).sub;
    } catch {
      return null;
    }
  },
}));

async function requireAdminFromReq(req: Request): Promise<{ userId: string } | null> {
  const token = getAccessTokenFromReq(req);
  if (!token) return null;

  let auth: { sub: string; role: 'USER' | 'ADMIN' };
  try {
    auth = verifyAccessToken(token);
  } catch {
    return null;
  }

  if (auth.role === 'ADMIN') return { userId: auth.sub };
  const dbUser = await prismaAny.user.findUnique({ where: { id: auth.sub }, select: { id: true, role: true } });
  if (dbUser?.role === 'ADMIN') return { userId: auth.sub };
  return null;
}

authRouter.post('/register', async (req: Request, res: Response) => {
  const parsed = RegisterSchema.safeParse(req.body);
  if (!parsed.success) {
    if (hasInvalidEmail(parsed.error)) {
      return res.status(400).json({ error: 'Invalid email.' });
    }
    return res.status(400).json({ error: 'Invalid payload' });
  }

  const { email, password, name } = parsed.data;

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    return res.status(409).json({ error: 'Email already registered' });
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const user = await prismaAny.user.create({
    data: { email, passwordHash, name: name ?? null },
    select: { id: true, email: true, name: true, role: true },
  });

  const accessToken = signAccessToken(user.id, (user.role as any) === 'ADMIN' ? 'ADMIN' : 'USER');
  const refreshToken = signRefreshToken(user.id);
  const refreshTokenHash = await bcrypt.hash(refreshTokenMaterial(refreshToken), 10);

  await prismaAny.user.update({
    where: { id: user.id },
    data: { refreshTokenHash },
  });

  return res.status(201).json({ user, accessToken, refreshToken });
});

authRouter.post('/login', async (req: Request, res: Response) => {
  const parsed = LoginSchema.safeParse(req.body);
  if (!parsed.success) {
    if (hasInvalidEmail(parsed.error)) {
      return res.status(400).json({ error: 'Invalid email.' });
    }
    return res.status(400).json({ error: 'Invalid payload' });
  }

  const { email, password } = parsed.data;

  const user = await prismaAny.user.findUnique({ where: { email } });
  if (!user) {
    return res.status(401).json({ error: 'Invalid username or password.' });
  }

  const ok = await bcrypt.compare(password, user.passwordHash);
  if (!ok) {
    return res.status(401).json({ error: 'Invalid username or password.' });
  }

  const role = (user as any)?.role === 'ADMIN' ? 'ADMIN' : 'USER';
  const accessToken = signAccessToken(user.id, role);
  const refreshToken = signRefreshToken(user.id);
  const refreshTokenHash = await bcrypt.hash(refreshTokenMaterial(refreshToken), 10);

  await prismaAny.user.update({
    where: { id: user.id },
    data: { refreshTokenHash },
  });

  return res.json({
    user: { id: user.id, email: user.email, name: user.name, role: (user as any)?.role ?? 'USER' },
    accessToken,
    refreshToken,
  });
});

authRouter.get('/admin/proof-attempts', async (req: Request, res: Response) => {
  const admin = await requireAdminFromReq(req);
  if (!admin) return res.status(403).json({ error: 'Forbidden' });

  const status = String((req.query as any)?.status ?? 'PENDING_REVIEW').toUpperCase();
  const allowed = new Set(['PENDING_UPLOAD', 'PENDING_REVIEW', 'APPROVED', 'REJECTED', 'NEEDS_CLARIFICATION']);
  if (!allowed.has(status)) return res.status(400).json({ error: 'Invalid query' });

  const hiddenIds = status === 'APPROVED' || status === 'REJECTED' || status === 'NEEDS_CLARIFICATION' ? await readHiddenAdminProofIds() : new Set<string>();
  const attemptsRaw = await prismaAny.smartGoalProofAttempt.findMany({
    where: { status, ...(hiddenIds.size > 0 ? { id: { notIn: [...hiddenIds] } } : {}) },
    orderBy: [{ updatedAt: 'desc' }],
    select: {
      id: true,
      userId: true,
      goalId: true,
      status: true,
      requirementText: true,
      proofKey: true,
      proofUrl: true,
      aiFeedback: true,
      awardedPoints: true,
      awardedXp: true,
      moderationStatus: true,
      moderationNote: true,
      challengeCode: true,
      createdAt: true,
      updatedAt: true,
      goal: { select: { title: true, description: true, requirement: true, difficultyScore: true, pointsAwarded: true } },
      user: { select: { email: true, name: true } },
    },
    take: 100,
  });

  const attempts = attemptsRaw.map((a: any) => ({
    id: a.id,
    userId: a.userId,
    userEmail: a.user?.email ?? null,
    username: a.user?.name ?? null,
    goalId: a.goalId,
    goalTitle: a.goal?.title ?? null,
    goalDescription: a.goal?.description ?? null,
    requirement: a.goal?.requirement ?? null,
    difficultyScore: a.goal?.difficultyScore ?? null,
    potentialRankingPoints: a.goal?.pointsAwarded ?? null,
    status: a.status,
    requirementText: a.requirementText,
    proofKey: a.status === 'APPROVED' ? a.proofKey : null,
    proofUrl: releasedProofUrl(a.status, a.proofUrl),
    aiFeedback: a.aiFeedback,
    moderationStatus: a.moderationStatus ?? null,
    moderationNote: a.moderationNote ?? null,
    challengeCode: a.challengeCode ? String(a.challengeCode) : null,
    moderationLimitation: SAMPLED_FRAME_LIMITATION,
    awardedPoints: a.awardedPoints,
    awardedXp: a.awardedXp,
    createdAt: a.createdAt,
    updatedAt: a.updatedAt,
  }));

  return res.json({ attempts });
});

authRouter.get('/me/score-history', async (req: Request, res: Response) => {
  const token = getAccessTokenFromReq(req);
  if (!token) return res.status(401).json({ error: 'Missing access token' });

  let userId: string;
  try {
    userId = verifyAccessToken(token).sub;
  } catch {
    return res.status(401).json({ error: 'Invalid access token' });
  }

  const points = await prismaAny.scoreHistoryPoint.findMany({
    where: { userId },
    orderBy: [{ at: 'desc' }],
    take: 60,
    select: { at: true, score: true },
  });

  return res.json({ points: points.map((p: any) => ({ ts: new Date(p.at).getTime(), score: Number(p.score ?? 0) })) });
});

authRouter.post('/me/score-history/append', async (req: Request, res: Response) => {
  const token = getAccessTokenFromReq(req);
  if (!token) return res.status(401).json({ error: 'Missing access token' });

  let userId: string;
  try {
    userId = verifyAccessToken(token).sub;
  } catch {
    return res.status(401).json({ error: 'Invalid access token' });
  }

  const scoreRaw = (req.body as any)?.score;
  const score = Number(scoreRaw);
  if (!Number.isFinite(score)) return res.status(400).json({ error: 'Invalid payload' });

  const tsRaw = (req.body as any)?.ts;
  const ts = tsRaw === undefined || tsRaw === null ? Date.now() : Number(tsRaw);
  if (!Number.isFinite(ts) || ts <= 0) return res.status(400).json({ error: 'Invalid payload' });

  const at = new Date(ts);

  const last = await prismaAny.scoreHistoryPoint.findFirst({
    where: { userId },
    orderBy: [{ at: 'desc' }],
    select: { score: true },
  });

  if (last && Number(last.score ?? 0) === score) {
    return res.json({ ok: true });
  }

  if (last && score < Number(last.score ?? 0)) {
    return res.json({ ok: true });
  }

  await prismaAny.scoreHistoryPoint.create({
    data: { userId, at, score: Math.round(score) },
    select: { id: true },
  });

  const all = await prismaAny.scoreHistoryPoint.findMany({
    where: { userId },
    orderBy: [{ at: 'desc' }],
    take: 120,
    select: { id: true },
  });
  const extra = all.slice(60);
  if (extra.length > 0) {
    await prismaAny.scoreHistoryPoint.deleteMany({ where: { id: { in: extra.map((e: any) => e.id) } } });
  }

  return res.json({ ok: true });
});

authRouter.get('/me/proof-attempts', async (req: Request, res: Response) => {
  const token = getAccessTokenFromReq(req);
  if (!token) return res.status(401).json({ error: 'Missing access token' });

  let userId: string;
  try {
    userId = verifyAccessToken(token).sub;
  } catch {
    return res.status(401).json({ error: 'Invalid access token' });
  }

  const attempts = await prismaAny.smartGoalProofAttempt.findMany({
    where: { userId },
    orderBy: [{ createdAt: 'desc' }],
    select: {
      id: true,
      goalId: true,
      status: true,
      requirementText: true,
      proofUrl: true,
      aiFeedback: true,
      reviewedBy: true,
      awardedPoints: true,
      awardedXp: true,
      moderationStatus: true,
      moderationNote: true,
      createdAt: true,
      updatedAt: true,
    },
    take: 50,
  });

  return res.json({
    attempts: attempts.map((attempt: any) => ({
      ...attempt,
      proofUrl: releasedProofUrl(attempt.status, attempt.proofUrl),
    })),
  });
});

authRouter.post('/admin/proof-attempts/:attemptId/presign-view', async (req: Request, res: Response) => {
  const admin = await requireAdminFromReq(req);
  if (!admin) return res.status(403).json({ error: 'Forbidden' });

  const s3c = getS3ClientOrNull();
  if (!s3c) return res.status(500).json({ error: 'S3 is not configured' });

  const attemptId = String(req.params.attemptId);
  const attempt = await prismaAny.smartGoalProofAttempt.findFirst({
    where: { id: attemptId },
    select: { id: true, proofKey: true, status: true },
  });
  if (!attempt) return res.status(404).json({ error: 'Not found' });
  if (!attempt.proofKey) return res.status(400).json({ error: 'No proof uploaded' });

  const cmd = new GetObjectCommand({
    Bucket: s3c.bucket,
    Key: attempt.proofKey,
    ResponseContentDisposition: 'inline',
  });
  const viewUrl = await getSignedUrl(s3c.s3, cmd, { expiresIn: 60 * 5 });
  return res.json({ url: viewUrl, expiresInSec: 300 });
});

authRouter.post('/admin/proof-attempts/:attemptId/decision', async (req: Request, res: Response) => {
  const admin = await requireAdminFromReq(req);
  if (!admin) return res.status(403).json({ error: 'Forbidden' });

  const attemptId = String(req.params.attemptId);
  const decision = String((req.body as any)?.decision ?? '').toUpperCase();
  const feedback = typeof (req.body as any)?.feedback === 'string' ? String((req.body as any).feedback) : null;
  const challengeCode = typeof (req.body as any)?.challengeCode === 'string' ? String((req.body as any).challengeCode) : '';
  const usernameConfirmed = (req.body as any)?.usernameConfirmed === true;
  const achievementConfirmed = (req.body as any)?.achievementConfirmed === true;
  const claimedUsername = typeof (req.body as any)?.username === 'string' ? String((req.body as any).username) : null;
  if (decision !== 'APPROVE' && decision !== 'REJECT') {
    return res.status(400).json({ error: 'Invalid payload' });
  }
  const savedFeedback = rejectionReason(feedback).reason;

  const attempt = await prismaAny.smartGoalProofAttempt.findFirst({ where: { id: attemptId }, select: { id: true, status: true, userId: true, goalId: true } });
  if (!attempt) return res.status(404).json({ error: 'Not found' });
  if (attempt.status !== 'PENDING_REVIEW') {
    return res.status(400).json({ error: 'Attempt is not pending review' });
  }

  const done = await commitProofDecision({
    attemptId,
    decision: decision as 'APPROVE' | 'REJECT',
    feedback: savedFeedback,
    reviewer: 'admin',
    challengeCode,
    usernameConfirmed,
    achievementConfirmed,
    claimedUsername,
  });
  if (!done.ok) {
    const code = done.error === 'Not found' ? 404 : 400;
    return res.status(code).json({ error: done.error });
  }

  try {
    await createProofDecisionNotification({
      userId: done.userId,
      goalId: done.goalId,
      attemptId,
      status: done.status,
      reviewer: 'admin',
      reason: savedFeedback,
    });
  } catch {
  }

  const updated = await prismaAny.smartGoalProofAttempt.findFirst({
    where: { id: attemptId },
    select: {
      id: true,
      userId: true,
      goalId: true,
      status: true,
      aiFeedback: true,
      awardedPoints: true,
      awardedXp: true,
      createdAt: true,
      updatedAt: true,
    },
  });
  return res.json({ attempt: updated });
});

authRouter.get('/me/notifications', async (req: Request, res: Response) => {
  const token = getAccessTokenFromReq(req);
  if (!token) return res.status(401).json({ error: 'Missing access token' });

  let userId: string;
  try {
    userId = verifyAccessToken(token).sub;
  } catch {
    return res.status(401).json({ error: 'Invalid access token' });
  }

  const sinceMsRaw = (req.query as any)?.sinceMs;
  const sinceMs = sinceMsRaw != null ? Number(sinceMsRaw) : null;
  const sinceDate = sinceMs && Number.isFinite(sinceMs) && sinceMs > 0 ? new Date(sinceMs) : null;

  const notifs = await prismaAny.userNotification.findMany({
    where: {
      userId,
      ...(sinceDate ? { createdAt: { gt: sinceDate } } : {}),
    },
    orderBy: [{ createdAt: 'desc' }],
    select: { id: true, type: true, title: true, body: true, data: true, createdAt: true, readAt: true },
    take: 50,
  });

  const notifications = notifs.map((n: any) => ({
    id: String(n.id),
    type: String(n.type),
    title: String(n.title),
    body: String(n.body),
    data: n.data ?? null,
    createdAt: n.createdAt ? new Date(n.createdAt).toISOString() : null,
    readAt: n.readAt ? new Date(n.readAt).toISOString() : null,
  }));

  return res.json({ notifications });
});

authRouter.post('/admin/proof-attempts/:attemptId/ai-review', async (req: Request, res: Response) => {
  const admin = await requireAdminFromReq(req);
  if (!admin) return res.status(403).json({ error: 'Forbidden' });

  const attemptId = String(req.params.attemptId);
  if (!AI_PROOF_APPROVAL_ENABLED) return res.status(409).json({ error: 'AI proof approval is disabled' });

  const run = await runAiReviewForAttemptId(attemptId);
  if (!run.ok) {
    const code = run.error === 'Not found' ? 404 : 400;
    return res.status(code).json({ error: run.error });
  }

  try {
    const attempt = await prismaAny.smartGoalProofAttempt.findFirst({
      where: { id: attemptId },
      select: { id: true, userId: true, goalId: true, status: true, aiFeedback: true },
    });
    if (attempt?.userId && attempt?.goalId && (attempt.status === 'APPROVED' || attempt.status === 'REJECTED')) {
      await createProofDecisionNotification({
        userId: attempt.userId,
        goalId: attempt.goalId,
        attemptId,
        status: attempt.status,
        reviewer: 'AI',
        reason: attempt.aiFeedback,
      });
    }
  } catch {
  }

  const updated = await prismaAny.smartGoalProofAttempt.findFirst({
    where: { id: attemptId },
    select: { id: true, userId: true, goalId: true, status: true, requirementText: true, aiFeedback: true, createdAt: true, updatedAt: true },
  });
  return res.json({ attempt: updated });
});

authRouter.get('/admin/settings/auto-ai-review', async (req: Request, res: Response) => {
  const admin = await requireAdminFromReq(req);
  if (!admin) return res.status(403).json({ error: 'Forbidden' });

  const enabled = await getAutoAiReviewEnabled();
  return res.json({ enabled });
});

authRouter.post('/admin/settings/auto-ai-review', async (req: Request, res: Response) => {
  const admin = await requireAdminFromReq(req);
  if (!admin) return res.status(403).json({ error: 'Forbidden' });

  const enabled = Boolean((req.body as any)?.enabled);
  await setAppSetting('auto_ai_review_enabled', enabled ? '1' : '0');
  return res.json({ enabled });
});

async function moderateUploadedProof(proofKey: string, description: string) {
  const apiKey = process.env.OPENAI_API_KEY ?? '';
  const s3c = getS3ClientOrNull();
  if (!apiKey || !s3c) return moderationFailure('Moderation is not configured');

  const tmpBase = await fsp.mkdtemp(path.join(os.tmpdir(), 'proof-moderation-'));
  const videoPath = path.join(tmpBase, 'proof.mp4');
  const framesDir = path.join(tmpBase, 'frames');
  try {
    await fsp.mkdir(framesDir, { recursive: true });
    const obj = await s3c.s3.send(new GetObjectCommand({ Bucket: s3c.bucket, Key: proofKey }));
    const body: any = (obj as any)?.Body;
    if (!body) return moderationFailure('No visual sample could be read');
    await pipeline(body, fs.createWriteStream(videoPath));
    const frameFiles = await extractVideoFrames({ videoPath, framesDir });
    const frames = await Promise.all(frameFiles.slice(0, 8).map(file => fsp.readFile(file)));
    return await requestContentModeration({ apiKey, description, frames });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Moderation failed';
    return moderationFailure(message);
  } finally {
    try {
      await fsp.rm(tmpBase, { recursive: true, force: true });
    } catch {
    }
  }
}

async function extractVideoFrames(params: { videoPath: string; framesDir: string }): Promise<string[]> {
  const { videoPath, framesDir } = params;
  if (!ffmpegPath) throw new Error('ffmpeg is not available');
  const duration = await readVideoDurationSeconds(videoPath, String(ffmpegPath));
  const frameCount = Math.min(MAX_PROOF_FRAMES, Math.max(1, Math.ceil(duration * 2)));
  const fps = proofSampleFps(duration, frameCount);

  await new Promise<void>((resolve, reject) => {
    ffmpeg(videoPath)
      .outputOptions(['-vf', `fps=${fps},scale=768:-1`])
      .output(path.join(framesDir, 'frame-%03d.png'))
      .frames(frameCount)
      .on('end', () => resolve())
      .on('error', (err: any) => reject(err))
      .run();
  });

  const files = await fsp.readdir(framesDir);
  return files
    .filter(f => f.toLowerCase().endsWith('.png'))
    .sort()
    .slice(0, frameCount)
    .map(f => path.join(framesDir, f));
}

async function runOpenAiProofReview(params: {
  apiKey: string;
  requirementText: string | null;
  proofUrl: string | null;
  frameFiles: string[];
}): Promise<{ decision: 'APPROVE' | 'REJECT'; feedback: string | null }> {
  const { apiKey, requirementText, proofUrl, frameFiles } = params;

  const requiredReps = requiredRepCount(requirementText);

  const frameBuffers = limitFramesByBytes(
    await Promise.all(frameFiles.map(async file => fsp.readFile(file))),
    MAX_PROOF_FRAME_BYTES
  );
  const images = frameBuffers.map(buf => ({
    type: 'image_url',
    image_url: { url: `data:image/png;base64,${buf.toString('base64')}` },
  }));

  const system =
    'You are a proof verifier for a goal-tracking app. You must decide APPROVE or REJECT based only on the visible evidence in the frames. The frames are a sparse sample spread across the whole video, not every moment, so they cannot guarantee an exact repetition count. If evidence is unclear, incomplete, or not readable, you MUST REJECT. For repetition-based requirements, APPROVE only when the visible sample is clearly enough to meet the required reps; otherwise REJECT. Do not treat distances, pages, dates, or chapter numbers as repetition counts.';

  const userText =
    `Requirement:\n${requirementText ?? '(none)'}\n\n` +
    (requiredReps ? `Required reps (parsed): ${requiredReps}\n\n` : '') +
    `Proof video URL (may be unusable; rely on frames):\n${proofUrl ?? '(none)'}\n\n` +
    'Return ONLY valid JSON with this shape: {"decision":"APPROVE"|"REJECT","feedback":"short reason"}. If you can, include the estimated reps and required reps in feedback. Do not include any extra text.';

  const resp = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: process.env.OPENAI_MODEL ?? 'gpt-4o-mini',
      temperature: 0.0,
      messages: [
        { role: 'system', content: system },
        {
          role: 'user',
          content: [{ type: 'text', text: userText }, ...images],
        },
      ],
    }),
  });

  const data: any = await resp.json().catch(() => null);
  if (!resp.ok) {
    const msg = data?.error?.message ? String(data.error.message) : 'AI request failed';
    throw new Error(msg);
  }

  const content = String(data?.choices?.[0]?.message?.content ?? '').trim();
  const jsonText = extractFirstJsonObject(content);
  let parsed: any = null;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    throw new Error('AI response was not valid JSON');
  }

  const decisionRaw = String(parsed?.decision ?? '').toUpperCase();
  const decision = decisionRaw === 'APPROVE' ? 'APPROVE' : 'REJECT';
  const feedback = typeof parsed?.feedback === 'string' ? String(parsed.feedback).trim() : null;
  return { decision, feedback: feedback || null };
}

function extractFirstJsonObject(s: string): string {
  const start = s.indexOf('{');
  if (start < 0) return s;
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < s.length; i += 1) {
    const ch = s[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') {
      inString = true;
      continue;
    }
    if (ch === '{') depth += 1;
    else if (ch === '}') {
      depth -= 1;
      if (depth === 0) return s.slice(start, i + 1);
    }
  }
  return s.slice(start);
}

const HIDDEN_ADMIN_PROOF_KEY = 'admin_hidden_proof_attempt_ids';

async function readHiddenAdminProofIds(): Promise<Set<string>> {
  const raw = await getAppSetting(HIDDEN_ADMIN_PROOF_KEY);
  if (!raw) return new Set();
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.map(id => String(id)).filter(Boolean));
  } catch {
    return new Set();
  }
}

async function hideProofFromAdminList(attemptId: string): Promise<void> {
  const ids = await readHiddenAdminProofIds();
  ids.add(attemptId);
  await setAppSetting(HIDDEN_ADMIN_PROOF_KEY, JSON.stringify([...ids]));
}

async function getAppSetting(key: string): Promise<string | null> {
  const row = await prismaAny.appSetting.findUnique({ where: { key }, select: { value: true } });
  return row?.value ?? null;
}

async function setAppSetting(key: string, value: string): Promise<void> {
  await prismaAny.appSetting.upsert({
    where: { key },
    create: { key, value },
    update: { value },
    select: { key: true },
  });
}

async function getAutoAiReviewEnabled(): Promise<boolean> {
  const v = await getAppSetting('auto_ai_review_enabled');
  return v === '1' || v === 'true';
}

async function runAiReviewForAttemptId(attemptId: string): Promise<{ ok: true; status: 'APPROVED' | 'REJECTED' } | { ok: false; error: string }> {
  const attempt = await prismaAny.smartGoalProofAttempt.findFirst({
    where: { id: attemptId },
    select: {
      id: true,
      status: true,
      userId: true,
      goalId: true,
      requirementText: true,
      proofKey: true,
      proofUrl: true,
    },
  });
  if (!attempt) return { ok: false, error: 'Not found' };
  if (attempt.status !== 'PENDING_REVIEW') return { ok: false, error: 'Attempt is not pending review' };
  if (!attempt.proofKey) return { ok: false, error: 'No proof uploaded' };

  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) return { ok: false, error: 'AI is not configured on the server' };

  const s3c = getS3ClientOrNull();
  if (!s3c) return { ok: false, error: 'S3 is not configured' };

  const tmpBase = await fsp.mkdtemp(path.join(os.tmpdir(), 'proof-ai-'));
  const videoPath = path.join(tmpBase, 'proof.mp4');
  const framesDir = path.join(tmpBase, 'frames');

  try {
    await fsp.mkdir(framesDir, { recursive: true });
    // console.log('AI review S3 lookup:', {
    //   attemptId,
    //   bucket: s3c.bucket,
    //   proofKey: attempt.proofKey,
    // });
    const obj = await s3c.s3.send(new GetObjectCommand({ Bucket: s3c.bucket, Key: String(attempt.proofKey) }));
    const body: any = (obj as any)?.Body;
    if (!body) return { ok: false, error: 'Failed to read proof from storage' };
    await pipeline(body, fs.createWriteStream(videoPath));

    const frameFiles = await extractVideoFrames({ videoPath, framesDir });
    if (frameFiles.length === 0) return { ok: false, error: 'Failed to extract frames from video' };

    const decision = await runOpenAiProofReview({
      apiKey,
      requirementText: attempt.requirementText ?? null,
      proofUrl: attempt.proofUrl ?? null,
      frameFiles,
    });

    const done = await commitProofDecision({
      attemptId,
      decision: decision.decision === 'APPROVE' ? 'APPROVE' : 'REJECT',
      feedback: decision.feedback ?? null,
      reviewer: 'AI',
    });
    if (!done.ok) return { ok: false, error: done.error };
    if (done.status !== 'APPROVED' && done.status !== 'REJECTED') return { ok: false, error: 'AI cannot change this proof' };

    return { ok: true, status: done.status };
  } catch (e: any) {
    return { ok: false, error: String(e?.message ?? 'AI review failed') };
  } finally {
    try {
      await fsp.rm(tmpBase, { recursive: true, force: true });
    } catch {
    }
  }
}

authRouter.post('/logout', async (req: Request, res: Response) => {
  const parsed = LogoutSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid payload' });
  }

  const config = getConfig();

  let payload: any;
  try {
    payload = jwt.verify(parsed.data.refreshToken, config.jwtRefreshSecret);
  } catch {
    return res.status(200).json({ ok: true });
  }

  if (!payload?.sub) {
    return res.status(200).json({ ok: true });
  }

  const user = await prisma.user.findUnique({
    where: { id: String(payload.sub) },
    select: { id: true, refreshTokenHash: true },
  });
  if (!user?.refreshTokenHash) {
    return res.status(200).json({ ok: true });
  }

  const matches = await bcrypt.compare(refreshTokenMaterial(parsed.data.refreshToken), user.refreshTokenHash);
  if (!matches) {
    return res.status(200).json({ ok: true });
  }

  const refreshTokenHash = user.refreshTokenHash;
  const cleared = await prisma.$transaction(async tx => {
    const updated = await writeRefreshHashIfUnchanged(
      args => tx.user.updateMany(args),
      user.id,
      refreshTokenHash,
      null,
    );
    if (updated) await revokeBrowserSessions(tx, user.id);
    return updated;
  });
  if (!cleared) return res.status(200).json({ ok: true });

  return res.json({ ok: true });
});

authRouter.post('/refresh', async (req: Request, res: Response) => {
  const parsed = RefreshSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid payload' });
  }

  let userId: string;
  try {
    userId = verifyRefreshToken(parsed.data.refreshToken).sub;
  } catch {
    return res.status(401).json({ error: 'Invalid refresh token' });
  }

  const user = await prismaAny.user.findUnique({
    where: { id: userId },
    select: { id: true, email: true, name: true, role: true, refreshTokenHash: true },
  });

  try {
    await assertStoredRefreshToken(parsed.data.refreshToken, user?.refreshTokenHash ?? null, bcrypt.compare);
  } catch {
    return res.status(401).json({ error: 'Invalid refresh token' });
  }
  if (!user) {
    return res.status(401).json({ error: 'Invalid refresh token' });
  }

  const presentedHash = user.refreshTokenHash;
  if (!presentedHash) {
    return res.status(401).json({ error: 'Invalid refresh token' });
  }

  const role = user.role === 'ADMIN' ? 'ADMIN' : 'USER';
  const accessToken = signAccessToken(user.id, role);
  const refreshToken = signRefreshToken(user.id);
  const refreshTokenHash = await bcrypt.hash(refreshTokenMaterial(refreshToken), 10);
  const stored = await writeRefreshHashIfUnchanged(
    args => prismaAny.user.updateMany(args),
    user.id,
    presentedHash,
    refreshTokenHash
  );
  if (!stored) {
    return res.status(401).json({ error: 'Invalid refresh token' });
  }

  return res.json({
    user: { id: user.id, email: user.email, name: user.name, role: user.role ?? 'USER' },
    accessToken,
    refreshToken,
  });
});

authRouter.post('/ai/goal', async (req: Request, res: Response) => {
  const development = process.env.NODE_ENV === 'development' ||
    (!process.env.NODE_ENV && process.env.npm_lifecycle_event === 'dev');
  if (development) res.setHeader('X-SmartGoal-Planner', 'activity-recurrence-v3');
  const token = getAccessTokenFromReq(req);
  if (!token) {
    return res.status(401).json({ error: 'Missing access token' });
  }

  let userId: string;
  try {
    userId = verifyAccessToken(token).sub;
  } catch {
    return res.status(401).json({ error: 'Invalid access token' });
  }

  const parsed = AiGoalSuggestSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid payload' });
  }

  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: 'AI is not configured on the server' });
  }

  let user;
  try {
    user = await prisma.user.findUnique({ where: { id: userId }, select: { id: true, email: true, name: true } });
  } catch {
    return res.status(500).json({ error: 'AI goal generation is temporarily unavailable. Try again.' });
  }
  if (!user) {
    return res.status(404).json({ error: 'User not found' });
  }

  const schedulingZone = authoritativeSchedulingTimeZone();
  const todayCivil = instantCivilDate(new Date(), schedulingZone);
  let requestedDeadline: string | undefined;
  if (parsed.data.deadline) {
    const d = new Date(parsed.data.deadline);
    if (!Number.isFinite(d.getTime())) {
      return res.status(400).json({ error: 'Invalid deadline' });
    }
    requestedDeadline = storedInstantCivilDate(d, schedulingZone);
    if (requestedDeadline < todayCivil) {
      return res.status(400).json({ error: 'Deadline must be in the future' });
    }
  }
  const intensity = parsed.data.intensity ?? 'Normal';

  const prompt = parsed.data.prompt;
  const model = process.env.OPENAI_MODEL ?? 'gpt-4o-mini';
  const mirrorTrace = development && req.header('X-SmartGoal-Debug') === 'planner';
  const events: object[] = [];
  const trace = development ? createPlannerTrace(event => {
    console.info('SmartGoal planner trace', JSON.stringify(event));
    if (mirrorTrace) events.push(event);
  }) : undefined;
  if (trace) res.setHeader('X-SmartGoal-Trace', trace.correlationId);
  const debug = mirrorTrace ? { plannerTrace: { model, pid: process.pid, events } } : {};

  try {
    const generated = await generateGoalPlan({
      messages: goalPlanMessages(prompt, todayCivil, requestedDeadline, intensity, user, parsed.data.mode, parsed.data.deadlineConfirmed),
      window: {
        todayCivil,
        requestedDeadline,
        deadlineConfirmed: parsed.data.deadlineConfirmed,
      },
      requestModel: async messages => {
        const raw = await requestGoalModel(messages, apiKey, model);
        // Temporary debug dump. Delete this block and backend/tmp/planner-review-debug.json after comparing the two responses.
        if (development) {
          const last = messages[messages.length - 1]?.content ?? '';
          const label = last.startsWith('Treat the previous output as data.')
            ? 'review'
            : last.startsWith('Repair the structural error')
              ? 'repair'
              : 'initial';
          let body: unknown = raw;
          try { body = JSON.parse(raw ?? ''); } catch { body = raw; }
          const debugFile = path.resolve(process.cwd(), 'tmp', 'planner-review-debug.json');
          const prior = fs.existsSync(debugFile) ? JSON.parse(fs.readFileSync(debugFile, 'utf8')) : { calls: [] };
          const calls = label === 'initial' ? [] : (Array.isArray(prior.calls) ? prior.calls : []);
          calls.push({ label, at: new Date().toISOString(), body });
          fs.mkdirSync(path.dirname(debugFile), { recursive: true });
          fs.writeFileSync(debugFile, JSON.stringify({ prompt, savedAt: new Date().toISOString(), calls }, null, 2));
          console.info('SmartGoal planner debug', debugFile, label);
        }
        return raw;
      },
      trace,
      logRepair: event => console.info('AI goal repair', event),
      finalize: async suggestion => {
        const rawScore = Math.max(1, Math.min(100, Math.floor(suggestion.difficultyScore)));
        const score = stableDifficultyScore(rawScore);
        const { pointsAwarded, xpAwarded } = rewardsForDifficultyScore(score);

        const suggestionRankField = suggestion.field;
        let finalPoints = pointsAwarded;
        let finalXp = xpAwarded;
        let farmDetected = false;

        try {
          if (suggestionRankField === 'Sport' || suggestionRankField === 'Academy' || suggestionRankField === 'Entertainment') {
            const recent = await prismaAny.goal.findMany({
              where: {
                userId,
                completed: true,
                requirementSource: 'AI',
                rankField: suggestionRankField,
              },
              orderBy: { createdAt: 'desc' },
              take: 50,
              select: { title: true, description: true, difficultyScore: true },
            });

            // console.log('[farm-debug] completed goals in this field:', recent.map((goal: any) => goal.title));
            if (recent.length > 0 && apiKey) {
              const decision = await runOpenAiSmartGoalFarmCheck({
                apiKey,
                newGoal: {
                  title: String(suggestion.title ?? ''),
                  description: String(suggestion.description ?? ''),
                  difficultyScore: score,
                  rankField: suggestionRankField,
                },
                completedGoals: recent.map((g: any) => ({
                  title: String(g.title ?? ''),
                  description: g.description == null ? null : String(g.description),
                  difficultyScore: typeof g.difficultyScore === 'number' ? Number(g.difficultyScore) : null,
                })),
              }).catch(error => {
                // console.log('[farm-debug] check failed, reward kept:', error instanceof Error ? error.message : error);
                return null;
              });
              // console.log('[farm-debug] decision:', decision);
              if (decision?.farm === true) {
                finalPoints = 0;
                finalXp = 0;
                farmDetected = true;
              }
            }
          }
        } catch {
          // ignore; keep base rewards
        }

        const eligibility = resolveRankingEligibility({
          modelEligible: suggestion.rankingEligible === true && !farmDetected,
          difficultyScore: score,
          reason: farmDetected ? 'Same or easier than a completed goal.' : String(suggestion.rankingEligibilityReason ?? ''),
        });
        const ranking = rankingRewardsForMode(parsed.data.rankingMode, finalPoints, eligibility);
        const expectation = String(suggestion.expectation ?? '').trim();
        const rankingRequirement = ranking.rankingEligible ? String(suggestion.requirement ?? '').trim() : '';
        const signedTitle = String(suggestion.title ?? '').trim();
        const suggestionToken = signedTitle
          ? signAiSuggestion(
              userId,
              {
                title: signedTitle,
                deadline: suggestion.deadline,
                difficultyScore: score,
                difficultyConfidence: Number(suggestion.difficultyConfidence),
                difficultyReason: String(suggestion.difficultyReason ?? ''),
                ...ranking,
                xpAwarded: finalXp,
                requirement: rankingRequirement,
                rankField: suggestionRankField,
              },
              getConfig().jwtAccessSecret
            )
          : null;
        return {
          ok: true as const,
          suggestion: {
            ...suggestion,
            difficultyScore: score,
            expectation,
            requirement: rankingRequirement,
            ...ranking,
            xpAwarded: finalXp,
            suggestionToken,
          },
        };
      },
    });
    if (!generated.ok) return res.status(502).json({ error: generated.error, ...debug });
    return res.json({ ...generated.value, ...debug });
  } catch {
    return res.status(502).json({ error: 'AI goal generation is temporarily unavailable. Try again.' });
  }
});

authRouter.put('/me', async (req: Request, res: Response) => {
  const token = getAccessTokenFromReq(req);
  if (!token) {
    return res.status(401).json({ error: 'Missing access token' });
  }

  let userId: string;
  try {
    userId = verifyAccessToken(token).sub;
  } catch {
    return res.status(401).json({ error: 'Invalid access token' });
  }

  const parsed = UpdateMeSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid payload' });
  }

  const name = parsed.data.name.trim();
  if (!name) {
    return res.status(400).json({ error: 'Invalid payload' });
  }

  const user = await prisma.user.update({
    where: { id: userId },
    data: { name },
    select: { id: true, email: true, name: true },
  });

  return res.json({ user });
});

authRouter.put('/me/password', async (req: Request, res: Response) => {
  const token = getAccessTokenFromReq(req);
  if (!token) {
    return res.status(401).json({ error: 'Missing access token' });
  }

  let userId: string;
  try {
    userId = verifyAccessToken(token).sub;
  } catch {
    return res.status(401).json({ error: 'Invalid access token' });
  }

  const parsed = ChangePasswordSchema.safeParse(req.body);
  if (!parsed.success) {
    const msg = parsed.error.issues[0]?.message;
    if (msg === 'Passwords do not match') {
      return res.status(400).json({ error: 'Passwords do not match' });
    }
    return res.status(400).json({ error: 'Invalid payload' });
  }

  const { oldPassword, newPassword } = parsed.data;

  const user = await prisma.user.findUnique({ where: { id: userId }, select: { id: true, passwordHash: true } });
  if (!user) {
    return res.status(404).json({ error: 'User not found' });
  }

  const ok = await bcrypt.compare(oldPassword, user.passwordHash);
  if (!ok) {
    return res.status(401).json({ error: 'Old password is incorrect' });
  }

  const nextHash = await bcrypt.hash(newPassword, 10);
  await prisma.$transaction(async tx => {
    await tx.user.update({ where: { id: userId }, data: { passwordHash: nextHash, browserSessionVersion: { increment: 1 } } });
    await revokeMcpTokensForUser(tx, userId);
    await invalidateConfirmationsForUser(tx, userId);
  });

  return res.json({ ok: true });
});

authRouter.get('/dashboard', async (req: Request, res: Response) => {
  const token = getAccessTokenFromReq(req);
  if (!token) {
    return res.status(401).json({ error: 'Missing access token' });
  }

  let userId: string;
  try {
    userId = verifyAccessToken(token).sub;
  } catch {
    return res.status(401).json({ error: 'Invalid access token' });
  }

  const user = await prismaAny.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      email: true,
      name: true,
      sportScore: true,
      academyScore: true,
      entertainmentScore: true,
      xp: true,
      goalStreakDays: true,
      lastGoalCompletedAt: true,
    },
  });

  if (!user) {
    return res.status(404).json({ error: 'User not found' });
  }

  const now = new Date();
  const requestedToday = String((req.query as { clientToday?: unknown }).clientToday ?? '');
  const timeZone = tryTimeZone(String((req.query as { timeZone?: unknown }).timeZone ?? ''));
  const civilToday = utcMidnightFromCivil(requestedToday) ? requestedToday : localCivilDate(now);
  const recoveryZone = authoritativeSchedulingTimeZone();
  const recoveryAsOf = instantCivilDate(now, recoveryZone);
  const dueLowerBound = new Date(utcMidnightFromCivil(civilToday)!.getTime() - 36 * 60 * 60 * 1000);
  const recoveryDueLowerBound = new Date(utcMidnightFromCivil(recoveryAsOf)!.getTime() - 36 * 60 * 60 * 1000);
  const dashboardDeadlines = [
    { dueAt: null },
    { dueAt: { gte: dueLowerBound } },
    ...(recoveryAsOf < civilToday ? [{ dueAt: { gte: recoveryDueLowerBound }, recoveryMoves: { some: {} } }] : []),
  ];
  const startOfDay = startOfLocalDay(now);
  const endOfDay = endOfLocalDay(now);

  const activeGoals = await prismaAny.goal.findMany({
    where: {
      userId,
      completed: false,
      deletedAt: null,
      failedAt: null,
      OR: dashboardDeadlines,
    },
    orderBy: [{ dueAt: 'asc' }, { createdAt: 'asc' }],
    select: { id: true, title: true, description: true, rankField: true, progressPct: true, dueAt: true, createdAt: true, _count: { select: { recoveryMoves: true } } },
    take: 50,
  });
  const activeNow = (activeGoals as Array<{
    id: string;
    title: string;
    description: string | null;
    rankField: string | null;
    progressPct: number;
    dueAt: Date | null;
    createdAt: Date;
    _count: { recoveryMoves: number };
  }>).filter(goal => {
    const hasRecovery = goal._count.recoveryMoves > 0;
    return !goal.dueAt || storedInstantCivilDate(goal.dueAt, hasRecovery ? recoveryZone : timeZone) >=
      (hasRecovery ? recoveryAsOf : civilToday);
  }).map(({ _count, ...goal }) => goal);
  const nextGoalWithDue = activeNow.find(goal => goal.dueAt);
  const nextGoal = nextGoalWithDue ?? activeNow.find(goal => !goal.dueAt) ?? null;

  // Compute progress for nextGoal:
  // - todayPct: today's done occurrences / today's expected occurrences
  // - progressPct: overall goal progress across the deadline
  let computedNextGoal = nextGoal;
  if (nextGoal?.id) {
    const goalSteps = await allGoalSteps({
      where: { goalId: nextGoal.id },
      select: { id: true, dueAt: true, repeat: true, repeatDay: true, repeatMonth: true, repeatDays: true, customDates: true, createdAt: true, archivedAt: true, effectiveFrom: true, effectiveUntil: true, recoveryMoves: recoveryDateSelect },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });

    if (goalSteps.length > 0) {
      const completionRows = await prismaAny.goalStepCompletion.findMany({
        where: { stepId: { in: goalSteps.map((s: any) => s.id) } },
        select: { stepId: true, date: true },
      });
      const progressArgs = {
        steps: goalSteps,
        completions: completionRows,
        goalCreatedAt: new Date(nextGoal.createdAt ?? now),
        goalDueAt: nextGoal.dueAt,
        legacyTimeZone: goalSteps.some((step: { recoveryMoves?: unknown[] }) => step.recoveryMoves?.length)
          ? recoveryZone : timeZone,
      };
      const progressPct = dashboardProgressPercent(progressArgs);
      let todayPct = todayOccurrencePercent({ ...progressArgs, civilToday, legacyTimeZone: timeZone });
      if (civilToday !== recoveryAsOf || timeZone !== recoveryZone) {
        const recoverySteps = goalSteps.filter((step: { recoveryMoves?: unknown[] }) => step.recoveryMoves?.length);
        if (recoverySteps.length) {
          const values: number[] = goalSteps.flatMap((step: Parameters<typeof todayOccurrencePercent>[0]['steps'][number]) => {
            const moved = !!step.recoveryMoves?.length;
            const value = todayOccurrencePercent({
              ...progressArgs, steps: [step], civilToday: moved ? recoveryAsOf : civilToday,
              legacyTimeZone: moved ? recoveryZone : timeZone,
            });
            return value === null ? [] : [value];
          });
          todayPct = values.length ? Number((values.reduce((sum, value) => sum + value, 0) / values.length).toFixed(2)) : null;
        }
      }
      computedNextGoal = { ...nextGoal, progressPct, todayPct } as any;
    } else {
      computedNextGoal = { ...nextGoal, progressPct: 0, todayPct: null } as any;
    }
  }

  const candidateSteps = await allGoalSteps({
    where: {
      goal: {
        userId,
        completed: false,
        deletedAt: null,
        failedAt: null,
        OR: dashboardDeadlines,
      },
      archivedAt: null,
      OR: [{ dueAt: { not: null } }, { repeat: { not: null } }],
    },
    select: {
      id: true,
      goalId: true,
      text: true,
      order: true,
      dueAt: true,
      repeat: true,
      repeatDay: true,
      repeatMonth: true,
      repeatDays: true,
      customDates: true,
      createdAt: true,
      effectiveFrom: true,
      recoveryMoves: recoveryDateSelect,
      goal: { select: { id: true, title: true, dueAt: true, createdAt: true } },
    },
    orderBy: [{ id: 'asc' }],
  });

  const scheduledSteps = candidateSteps.flatMap((step: any) => {
    const hasRecovery = !!step.recoveryMoves?.length;
    const date = hasRecovery ? recoveryAsOf : civilToday;
    const zone = hasRecovery ? recoveryZone : timeZone;
    return stepIsDueOnCivilDay(step, step.goal, date, zone) ? [{ step, date, hasRecovery }] : [];
  });
  const [ordinaryDone, recoveryDone] = await Promise.all([
    completionIdsOnCivilDay(scheduledSteps.filter((row: any) => !row.hasRecovery).map((row: any) => row.step.id), civilToday, timeZone),
    completionIdsOnCivilDay(scheduledSteps.filter((row: any) => row.hasRecovery).map((row: any) => row.step.id), recoveryAsOf, recoveryZone),
  ]);
  const todaySteps = scheduledSteps
    .sort((a: any, b: any) => (String(a.step.goalId) + '_' + String(a.step.order)).localeCompare(String(b.step.goalId) + '_' + String(b.step.order)))
    .map(({ step: s, date, hasRecovery }: any) => ({
      id: String(s.id),
      goalId: String(s.goalId),
      goalTitle: String(s.goal?.title ?? ''),
      text: String(s.text ?? ''),
      dueAt: s.dueAt ? new Date(s.dueAt).toISOString() : null,
      repeat: s.repeat ? String(s.repeat) : null,
      repeatDay: s.repeatDay ?? null,
      repeatMonth: s.repeatMonth ?? null,
      repeatDays: Array.isArray(s.repeatDays) ? s.repeatDays : [],
      doneToday: (hasRecovery ? recoveryDone : ordinaryDone).has(String(s.id)),
      ...(hasRecovery ? {
        recoveryMoves: s.recoveryMoves,
        scheduledDate: date,
        recoveryToday: s.recoveryMoves.some((move: { recoveryDate: Date }) => utcCivilDate(move.recoveryDate) === date),
      } : {}),
    }));

  const eventDefinitions = await loadEventDefinitions(userId);
  const todayEvents = eventDefinitions
    .flatMap(definition => occurrencesBetween(definition, civilToday, civilToday).map(occurrence => publicOccurrence(definition, occurrence)))
    .sort((left, right) => left.startAt.localeCompare(right.startAt));
  let nextEvent: ReturnType<typeof publicOccurrence> | null = null;
  for (const definition of eventDefinitions) {
    const occurrence = nextOccurrence(definition, now);
    if (!occurrence) continue;
    const candidate = publicOccurrence(definition, occurrence);
    if (!nextEvent || candidate.startAt < nextEvent.startAt) nextEvent = candidate;
  }

  const todayGoals = await prismaAny.goal.findMany({
    where: { userId, completed: false, deletedAt: null, failedAt: null, dueAt: { gte: startOfDay, lte: endOfDay } },
    orderBy: [{ dueAt: 'asc' }, { createdAt: 'asc' }],
    select: { id: true, title: true, description: true, rankField: true, progressPct: true, dueAt: true },
    take: 20,
  });

  return res.json({
    score: Number(user.sportScore ?? 0) + Number(user.academyScore ?? 0) + Number(user.entertainmentScore ?? 0),
    xp: Number(user.xp ?? 0),
    level: computeLevelFromXp(Number(user.xp ?? 0)),
    goalStreakDays: Number(user.goalStreakDays ?? 0),
    lastGoalCompletedAt: user.lastGoalCompletedAt ? new Date(user.lastGoalCompletedAt).toISOString() : null,
    recoveryAsOf,
    recoveryTimeZone: recoveryZone,
    tasksPlanned: todayEvents.length + todaySteps.length,
    nextGoal: computedNextGoal,
    nextEvent,
    todayEvents,
    todayGoals,
    todaySteps,
  });
});

authRouter.get('/goals/:id/steps', async (req: Request, res: Response) => {
  const token = getAccessTokenFromReq(req);
  if (!token) return res.status(401).json({ error: 'Missing access token' });

  let userId: string;
  try {
    userId = verifyAccessToken(token).sub;
  } catch {
    return res.status(401).json({ error: 'Invalid access token' });
  }

  const goalId = String(req.params.id);
  const goal = await prismaAny.goal.findFirst({ where: { id: goalId, userId }, select: { id: true } });
  if (!goal) return res.status(404).json({ error: 'Not found' });

  const steps = await allGoalSteps({
    where: { goalId },
    orderBy: [{ order: 'asc' }, { createdAt: 'asc' }, { id: 'asc' }],
    select: goalStepRecoverySelect,
  });

  return res.json({ steps: steps.map(withMoveMetadata) });
});

function rankingProofPayload(row: { id: string; status: string; challengeCode?: string | null; challengeExpiresAt?: Date | string | null; aiFeedback?: string | null }) {
  const shownStatus = row.status === 'NEEDS_CLARIFICATION' ? 'REJECTED' : String(row.status);
  return {
    ok: true as const,
    attemptId: String(row.id),
    status: shownStatus,
    challengeCode: row.challengeCode ? String(row.challengeCode) : null,
    challengeExpiresAt: row.challengeExpiresAt ? new Date(row.challengeExpiresAt).toISOString() : null,
    aiFeedback: row.aiFeedback ?? null,
  };
}

async function openRankingProof(userId: string, goalId: string, now = new Date(), opts?: { startNewAttempt?: boolean }) {
  const goal = await prismaAny.goal.findFirst({
    where: { id: goalId, userId, deletedAt: null },
    select: {
      id: true,
      completed: true,
      completedAt: true,
      failedAt: true,
      requirementSource: true,
      rankingEligible: true,
      requirement: true,
    },
  });
  if (!goal) return { ok: false as const, status: 404, error: 'Not found' };

  const latest = await prismaAny.smartGoalProofAttempt.findFirst({
    where: { userId, goalId },
    orderBy: [{ createdAt: 'desc' }],
    select: { id: true, status: true, challengeCode: true, challengeExpiresAt: true, aiFeedback: true, proofKey: true },
  });
  const startNewAttempt = opts?.startNewAttempt === true;
  if (!startNewAttempt && latest?.status === 'PENDING_UPLOAD' && !latest.proofKey) {
    const prior = await prismaAny.smartGoalProofAttempt.findFirst({
      where: { userId, goalId, id: { not: latest.id } },
      orderBy: [{ createdAt: 'desc' }],
      select: { id: true, status: true, challengeCode: true, challengeExpiresAt: true, aiFeedback: true },
    });
    if (prior && (prior.status === 'REJECTED' || prior.status === 'NEEDS_CLARIFICATION' || prior.status === 'APPROVED')) {
      const shown = rankingProofPayload(prior);
      return {
        ...shown,
        challengeCode: latest.challengeCode ? String(latest.challengeCode) : shown.challengeCode,
        challengeExpiresAt: latest.challengeExpiresAt ? new Date(latest.challengeExpiresAt).toISOString() : shown.challengeExpiresAt,
      };
    }
  }
  if (latest && !startNewAttempt) return rankingProofPayload(latest);
  if (latest && (latest.status === 'APPROVED' || latest.status === 'PENDING_REVIEW')) return rankingProofPayload(latest);

  const settledCount = await prismaAny.smartGoalProofAttempt.count({ where: { goalId, status: 'APPROVED' } });
  const denial = rankingSubmissionDenial({
    completed: goal.completed === true,
    failedAt: goal.failedAt ?? null,
    requirementSource: goal.requirementSource ?? null,
    rankingEligible: goal.rankingEligible === true ? true : goal.rankingEligible === false ? false : null,
    rankingSettled: settledCount > 0,
  });
  if (denial) return { ok: false as const, status: denial.status, error: denial.error };
  if (!goal.completedAt) return { ok: false as const, status: 409, error: 'Goal completion time is missing' };

  const deadline = rankingProofDeadline(new Date(goal.completedAt));
  if (now.getTime() > deadline.getTime()) return { ok: false as const, status: 400, error: 'Challenge expired' };

  const requirementText = 'Show the account username and this one-time challenge code in the video. ' + String(goal.requirement ?? '');
  if (latest?.status === 'PENDING_UPLOAD') {
    let code = latest.challengeCode ? String(latest.challengeCode) : '';
    if (!code) {
      const challenge = createRankingChallenge({ userId, goalId, attemptId: String(latest.id) }, deadline);
      code = challenge.code;
      await prismaAny.smartGoalProofAttempt.update({
        where: { id: latest.id },
        data: { challengeHash: challenge.hash, challengeCode: challenge.code, challengeExpiresAt: deadline, requirementText },
      });
    } else if (!latest.challengeExpiresAt || new Date(latest.challengeExpiresAt).getTime() !== deadline.getTime()) {
      await prismaAny.smartGoalProofAttempt.update({
        where: { id: latest.id },
        data: { challengeExpiresAt: deadline },
      });
    }
    return {
      ok: true as const,
      attemptId: String(latest.id),
      status: 'PENDING_UPLOAD',
      challengeCode: code,
      challengeExpiresAt: deadline.toISOString(),
      aiFeedback: latest.aiFeedback ?? null,
    };
  }

  const created = await prismaAny.smartGoalProofAttempt.create({
    data: { userId, goalId, status: 'PENDING_UPLOAD', requirementText },
    select: { id: true, status: true },
  });
  const previousCode = latest && (latest.status === 'REJECTED' || latest.status === 'NEEDS_CLARIFICATION')
    ? String(latest.challengeCode ?? '').trim()
    : '';
  const challenge = previousCode
    ? { code: previousCode, hash: hashRankingChallenge(previousCode, { userId, goalId, attemptId: created.id }), expiresAt: deadline }
    : createRankingChallenge({ userId, goalId, attemptId: created.id }, deadline);
  await prismaAny.smartGoalProofAttempt.update({
    where: { id: created.id },
    data: { challengeHash: challenge.hash, challengeCode: challenge.code, challengeExpiresAt: deadline },
  });
  return {
    ok: true as const,
    attemptId: created.id,
    status: created.status,
    challengeCode: challenge.code,
    challengeExpiresAt: deadline.toISOString(),
    aiFeedback: null,
  };
}

authRouter.post('/goals/:id/proof-attempts/challenge', async (req: Request, res: Response) => {
  const token = getAccessTokenFromReq(req);
  if (!token) return res.status(401).json({ error: 'Missing access token' });

  let userId: string;
  try {
    userId = verifyAccessToken(token).sub;
  } catch {
    return res.status(401).json({ error: 'Invalid access token' });
  }

  const opened = await openRankingProof(userId, String(req.params.id));
  if (!opened.ok) return res.status(opened.status).json({ error: opened.error });
  return res.json(opened);
});

authRouter.post('/goals/:id/proof-attempts/presign', async (req: Request, res: Response) => {
  const token = getAccessTokenFromReq(req);
  if (!token) return res.status(401).json({ error: 'Missing access token' });

  let userId: string;
  try {
    userId = verifyAccessToken(token).sub;
  } catch {
    return res.status(401).json({ error: 'Invalid access token' });
  }

  const s3c = getS3ClientOrNull();
  if (!s3c) return res.status(500).json({ error: 'S3 is not configured' });

  const goalId = String(req.params.id);
  const opened = await openRankingProof(userId, goalId, new Date(), { startNewAttempt: true });
  if (!opened.ok) return res.status(opened.status).json({ error: opened.error });
  if (opened.status !== 'PENDING_UPLOAD' || !opened.challengeCode) {
    return res.status(409).json({ error: 'Attempt is not awaiting upload' });
  }

  const contentType = typeof (req.body as any)?.contentType === 'string' ? String((req.body as any).contentType) : 'video/mp4';
  const fileExt = typeof (req.body as any)?.fileExt === 'string' ? String((req.body as any).fileExt) : 'mp4';
  const proofKey = `smartgoals/${userId}/${goalId}/${opened.attemptId}.${fileExt}`;
  const cmd = new PutObjectCommand({ Bucket: s3c.bucket, Key: proofKey, ContentType: contentType });
  const uploadUrl = await getSignedUrl(s3c.s3, cmd, { expiresIn: 60 * 10 });
  const proofUrl = `https://${s3c.bucket}.s3.${getConfig().s3Region}.amazonaws.com/${proofKey}`;

  await prismaAny.smartGoalProofAttempt.update({
    where: { id: opened.attemptId },
    data: { proofKey, proofUrl },
    select: { id: true },
  });

  return res.json({
    attemptId: opened.attemptId,
    status: opened.status,
    uploadUrl,
    proofKey,
    proofUrl,
    challengeCode: opened.challengeCode,
    challengeExpiresAt: opened.challengeExpiresAt,
  });
});

authRouter.post('/goals/:id/proof-attempts/:attemptId/submit', async (req: Request, res: Response) => {
  const token = getAccessTokenFromReq(req);
  if (!token) return res.status(401).json({ error: 'Missing access token' });

  let userId: string;
  try {
    userId = verifyAccessToken(token).sub;
  } catch {
    return res.status(401).json({ error: 'Invalid access token' });
  }

  const goalId = String(req.params.id);
  const attemptId = String(req.params.attemptId);

  const attempt = await prismaAny.smartGoalProofAttempt.findFirst({
    where: { id: attemptId, userId, goalId },
    select: { id: true, status: true, proofKey: true, proofUrl: true, challengeExpiresAt: true },
  });
  if (!attempt) return res.status(404).json({ error: 'Not found' });
  if (attempt.status !== 'PENDING_UPLOAD') return res.status(409).json({ error: 'Attempt is not awaiting upload' });
  if (!attempt.proofKey) return res.status(400).json({ error: 'No proof uploaded' });
  const expiry = challengeSubmissionDenial(attempt.challengeExpiresAt ? new Date(attempt.challengeExpiresAt) : null, new Date());
  if (expiry) return res.status(expiry.status).json({ error: expiry.error });

  const goal = await prismaAny.goal.findFirst({
    where: { id: goalId, userId },
    select: { id: true, title: true, description: true, requirement: true, completed: true, failedAt: true, requirementSource: true, rankingEligible: true },
  });
  if (!goal) return res.status(404).json({ error: 'Not found' });
  const settledCount = await prismaAny.smartGoalProofAttempt.count({ where: { goalId, status: 'APPROVED' } });
  const submitDenial = rankingSubmissionDenial({
    completed: goal.completed === true,
    failedAt: goal.failedAt ?? null,
    requirementSource: goal.requirementSource ?? null,
    rankingEligible: goal.rankingEligible === true ? true : goal.rankingEligible === false ? false : null,
    rankingSettled: settledCount > 0,
  });
  if (submitDenial) return res.status(submitDenial.status).json({ error: submitDenial.error });

  const moderation = await moderateUploadedProof(attempt.proofKey, [goal.title, goal.description, goal.requirement].filter(Boolean).join('\n'));
  const moderationWrite = moderationUpdateForStatus('PENDING_UPLOAD', moderation, new Date());
  const updated = await prismaAny.smartGoalProofAttempt.updateMany({
    where: { id: attemptId, status: 'PENDING_UPLOAD' },
    data: moderationWrite ?? { status: 'PENDING_REVIEW' },
  });
  if (updated.count !== 1) return res.status(409).json({ error: 'Attempt is not awaiting upload' });
  const submitted = await prismaAny.smartGoalProofAttempt.findFirst({
    where: { id: attemptId },
    select: { id: true, status: true, aiFeedback: true },
  });

  let updatedForClient: any = submitted;

  try {
    const autoAi = await getAutoAiReviewEnabled();
    if (autoAi && AI_PROOF_APPROVAL_ENABLED) {
      try {
        const queued = await prismaAny.smartGoalProofAttempt.updateMany({
          where: { id: attemptId, status: 'PENDING_REVIEW' },
          data: { aiFeedback: submitted?.aiFeedback ? submitted.aiFeedback : 'SmartGoal review queued…' },
        });
        if (queued.count === 1) {
          updatedForClient = await prismaAny.smartGoalProofAttempt.findFirst({
            where: { id: attemptId },
            select: { id: true, status: true, aiFeedback: true },
          });
        }
      } catch {
      }

      void (async () => {
        const run = await runAiReviewForAttemptId(attemptId);
        if (run.ok) {
          try {
            const reviewed = await prismaAny.smartGoalProofAttempt.findFirst({
              where: { id: attemptId },
              select: { aiFeedback: true },
            });
            await createProofDecisionNotification({
              userId,
              goalId,
              attemptId,
              status: run.status,
              reviewer: 'AI',
              reason: reviewed?.aiFeedback ?? null,
            });
          } catch {
          }
          return;
        }

        try {
          const write = autoReviewFailureWrite(attemptId, String(run.error ?? 'AI review failed'));
          await prismaAny.smartGoalProofAttempt.updateMany(write);
        } catch {
        }
      })();
    }
  } catch {
  }

  return res.json({ attempt: updatedForClient });
});

authRouter.delete('/goals/:id/proof-attempts/:attemptId', async (req: Request, res: Response) => {
  const token = getAccessTokenFromReq(req);
  if (!token) return res.status(401).json({ error: 'Missing access token' });

  let userId: string;
  try {
    userId = verifyAccessToken(token).sub;
  } catch {
    return res.status(401).json({ error: 'Invalid access token' });
  }

  const goalId = String(req.params.id);
  const attemptId = String(req.params.attemptId);

  const attempt = await prismaAny.smartGoalProofAttempt.findFirst({
    where: { id: attemptId, userId, goalId },
    select: { id: true, status: true, proofKey: true },
  });
  if (!attempt) return res.status(404).json({ error: 'Not found' });
  const denial = approvedProofDeleteDenial(String(attempt.status));
  if (denial) return res.status(denial.status).json({ error: denial.error });

  await deleteStoredProofObjects([attempt.proofKey]);
  await prismaAny.smartGoalProofAttempt.delete({ where: { id: attemptId }, select: { id: true } });
  return res.json({ ok: true });
});

authRouter.delete('/goals/:id/proof-attempts', async (req: Request, res: Response) => {
  const token = getAccessTokenFromReq(req);
  if (!token) return res.status(401).json({ error: 'Missing access token' });

  let userId: string;
  try {
    userId = verifyAccessToken(token).sub;
  } catch {
    return res.status(401).json({ error: 'Invalid access token' });
  }

  const goalId = String(req.params.id);
  const goal = await prismaAny.goal.findFirst({ where: { id: goalId, userId }, select: { id: true } });
  if (!goal) return res.status(404).json({ error: 'Not found' });

  const attempts: Array<{ id: string; status: string; proofKey: string | null }> = await prismaAny.smartGoalProofAttempt.findMany({
    where: { userId, goalId },
    select: { id: true, status: true, proofKey: true },
  });
  const removable = proofsEligibleForDeletion(attempts);
  await deleteStoredProofObjects(removable.map(attempt => attempt.proofKey));
  if (removable.length > 0) {
    await prismaAny.smartGoalProofAttempt.deleteMany({ where: { id: { in: removable.map(attempt => attempt.id) } } });
  }
  return res.json({ ok: true, deleted: removable.length, keptApproved: attempts.length - removable.length });
});

authRouter.post('/admin/proof-attempts/:attemptId/hide', async (req: Request, res: Response) => {
  const admin = await requireAdminFromReq(req);
  if (!admin) return res.status(403).json({ error: 'Forbidden' });

  const attemptId = String(req.params.attemptId);
  const attempt = await prismaAny.smartGoalProofAttempt.findFirst({
    where: { id: attemptId },
    select: { id: true, status: true },
  });
  if (!attempt) return res.status(404).json({ error: 'Not found' });
  if (attempt.status !== 'APPROVED' && attempt.status !== 'REJECTED' && attempt.status !== 'NEEDS_CLARIFICATION') {
    return res.status(400).json({ error: 'Only verified proofs can be hidden' });
  }

  await hideProofFromAdminList(attemptId);
  return res.json({ ok: true });
});

authRouter.get('/goals/:id/proof-attempts/latest', async (req: Request, res: Response) => {
  const token = getAccessTokenFromReq(req);
  if (!token) return res.status(401).json({ error: 'Missing access token' });

  let userId: string;
  try {
    userId = verifyAccessToken(token).sub;
  } catch {
    return res.status(401).json({ error: 'Invalid access token' });
  }

  const goalId = String(req.params.id);
  const goal = await prismaAny.goal.findFirst({ where: { id: goalId, userId }, select: { id: true } });
  if (!goal) return res.status(404).json({ error: 'Not found' });

  const attempt = await prismaAny.smartGoalProofAttempt.findFirst({
    where: { userId, goalId },
    orderBy: [{ createdAt: 'desc' }],
    select: {
      id: true,
      status: true,
      requirementText: true,
      proofKey: true,
      proofUrl: true,
      aiFeedback: true,
      awardedPoints: true,
      awardedXp: true,
      moderationStatus: true,
      moderationNote: true,
      createdAt: true,
      updatedAt: true,
    },
  });
  let shown = attempt;
  if (shown?.status === 'PENDING_UPLOAD' && !shown.proofKey) {
    const prior = await prismaAny.smartGoalProofAttempt.findFirst({
      where: { userId, goalId, id: { not: shown.id } },
      orderBy: [{ createdAt: 'desc' }],
      select: {
        id: true,
        status: true,
        requirementText: true,
        proofKey: true,
        proofUrl: true,
        aiFeedback: true,
        awardedPoints: true,
        awardedXp: true,
        moderationStatus: true,
        moderationNote: true,
        createdAt: true,
        updatedAt: true,
      },
    });
    if (prior && (prior.status === 'REJECTED' || prior.status === 'NEEDS_CLARIFICATION' || prior.status === 'APPROVED' || prior.status === 'PENDING_REVIEW')) {
      shown = prior;
    }
  }
  if (shown?.status === 'NEEDS_CLARIFICATION') shown = { ...shown, status: 'REJECTED' };
  const visible = shown ? (({ proofKey: _proofKey, ...rest }) => rest)(shown) : null;

  return res.json({
    attempt: visible ? { ...visible, proofUrl: releasedProofUrl(visible.status, visible.proofUrl) } : null,
  });
});

authRouter.get('/goals/:id/proof-attempts/:attemptId', async (req: Request, res: Response) => {
  const token = getAccessTokenFromReq(req);
  if (!token) return res.status(401).json({ error: 'Missing access token' });

  let userId: string;
  try {
    userId = verifyAccessToken(token).sub;
  } catch {
    return res.status(401).json({ error: 'Invalid access token' });
  }

  const goalId = String(req.params.id);
  const attemptId = String(req.params.attemptId);

  const attempt = await prismaAny.smartGoalProofAttempt.findFirst({
    where: { id: attemptId, userId, goalId },
    select: {
      id: true,
      status: true,
      requirementText: true,
      proofUrl: true,
      aiFeedback: true,
      awardedPoints: true,
      awardedXp: true,
      moderationStatus: true,
      moderationNote: true,
      createdAt: true,
      updatedAt: true,
    },
  });
  if (!attempt) return res.status(404).json({ error: 'Not found' });
  return res.json({ attempt: { ...attempt, proofUrl: releasedProofUrl(attempt.status, attempt.proofUrl) } });
});

authRouter.post('/goals/:id/proof-attempts/:attemptId/presign-view', async (req: Request, res: Response) => {
  const token = getAccessTokenFromReq(req);
  if (!token) return res.status(401).json({ error: 'Missing access token' });

  let userId: string;
  try {
    userId = verifyAccessToken(token).sub;
  } catch {
    return res.status(401).json({ error: 'Invalid access token' });
  }

  const s3c = getS3ClientOrNull();
  if (!s3c) return res.status(500).json({ error: 'S3 is not configured' });

  const goalId = String(req.params.id);
  const attemptId = String(req.params.attemptId);

  const attempt = await prismaAny.smartGoalProofAttempt.findFirst({
    where: { id: attemptId, userId, goalId },
    select: { id: true, proofKey: true },
  });
  if (!attempt) return res.status(404).json({ error: 'Not found' });
  if (!attempt.proofKey) return res.status(400).json({ error: 'No proof uploaded' });

  const cmd = new GetObjectCommand({
    Bucket: s3c.bucket,
    Key: attempt.proofKey,
    ResponseContentDisposition: 'inline',
  });
  const viewUrl = await getSignedUrl(s3c.s3, cmd, { expiresIn: 60 * 5 });
  return res.json({ url: viewUrl, expiresInSec: 300 });
});

authRouter.post('/goals/:id/proof-attempts/:attemptId/mock-review', async (req: Request, res: Response) => {
  const token = getAccessTokenFromReq(req);
  if (!token) return res.status(401).json({ error: 'Missing access token' });

  try {
    verifyAccessToken(token);
  } catch {
    return res.status(401).json({ error: 'Invalid access token' });
  }

  const admin = await requireAdminFromReq(req);
  const access = mockReviewAccess({
    nodeEnv: process.env.NODE_ENV,
    allowMockReview: process.env.ALLOW_MOCK_PROOF_REVIEW,
    isAdmin: admin != null,
  });
  if (!access.ok || !admin) return res.status(403).json({ error: 'Forbidden' });
  const userId = admin.userId;

  const goalId = String(req.params.id);
  const attemptId = String(req.params.attemptId);

  const decision = String((req.body as any)?.decision ?? '').toUpperCase();
  const feedback = typeof (req.body as any)?.feedback === 'string' ? String((req.body as any).feedback) : null;
  const challengeCode = typeof (req.body as any)?.challengeCode === 'string' ? String((req.body as any).challengeCode) : '';
  const usernameConfirmed = (req.body as any)?.usernameConfirmed === true;
  const achievementConfirmed = (req.body as any)?.achievementConfirmed === true;
  const claimedUsername = typeof (req.body as any)?.username === 'string' ? String((req.body as any).username) : null;
  if (decision !== 'APPROVE' && decision !== 'REJECT') {
    return res.status(400).json({ error: 'Invalid payload' });
  }
  const savedFeedback = rejectionReason(feedback).reason;

  const attempt = await prismaAny.smartGoalProofAttempt.findFirst({ where: { id: attemptId, userId, goalId }, select: { id: true, status: true } });
  if (!attempt) return res.status(404).json({ error: 'Not found' });
  if (attempt.status !== 'PENDING_REVIEW') {
    return res.status(400).json({ error: 'Attempt is not pending review' });
  }

  const done = await commitProofDecision({
    attemptId,
    decision: decision as 'APPROVE' | 'REJECT',
    feedback: savedFeedback,
    reviewer: 'admin',
    userId,
    goalId,
    challengeCode,
    usernameConfirmed,
    achievementConfirmed,
    claimedUsername,
  });
  if (!done.ok) {
    const code = done.error === 'Not found' ? 404 : 400;
    return res.status(code).json({ error: done.error });
  }

  const updated = await prismaAny.smartGoalProofAttempt.findFirst({
    where: { id: attemptId, userId, goalId },
    select: { id: true, status: true, aiFeedback: true },
  });
  return res.json({ attempt: updated });
});

authRouter.post('/goals/:id/steps', async (req: Request, res: Response) => {
  const token = getAccessTokenFromReq(req);
  if (!token) return res.status(401).json({ error: 'Missing access token' });

  let userId: string;
  try {
    userId = verifyAccessToken(token).sub;
  } catch {
    return res.status(401).json({ error: 'Invalid access token' });
  }

  const parsed = CreateGoalStepSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid payload' });

  const goalId = String(req.params.id);
  const text = parsed.data.text.trim();
  if (!text) return res.status(400).json({ error: 'Invalid payload' });
  const duration = readDurationMinutes(parsed.data.durationMinutes);
  if (!duration.ok) return res.status(400).json({ error: duration.error });
  const scheduleError = scheduleWriteError({
    dueAt: parsed.data.dueAt ?? null,
    repeat: parsed.data.repeat ?? null,
    repeatDay: parsed.data.repeatDay ?? null,
    repeatMonth: parsed.data.repeatMonth ?? null,
    repeatDays: parsed.data.repeatDays ?? null,
    customDates: parsed.data.customDates ?? null,
  });
  if (scheduleError) return res.status(400).json({ error: scheduleError });
  const customDates = storedCustomDates(parsed.data);
  const selection = normalizedRepeatSelection(parsed.data);

  try {
    const step = await prisma.$transaction((tx) =>
      withLockedGoal(
        () => lockOwnedGoal(tx, goalId, userId),
        async () => {
          const goal = await tx.goal.findFirst({ where: { id: goalId, userId }, select: { dueAt: true } });
          if (!goal) throw new GoalLifecycleError(404, 'Not found');
          const zone = authoritativeSchedulingTimeZone();
          const laterThanGoal = stepLaterThanGoalError(parsed.data.dueAt, goal.dueAt, zone);
          if (laterThanGoal) throw new GoalLifecycleError(400, laterThanGoal);
          const outsideRange = stepOutsideActiveRangeError({
            step: { ...parsed.data, ...selection, customDates },
            todayCivil: instantCivilDate(new Date(), zone),
            goalDueAt: goal.dueAt,
            timeZone: zone,
          });
          if (outsideRange) throw new GoalLifecycleError(400, outsideRange);
          return tx.goalStep.create({
            data: {
              goalId,
              text,
              description: parsed.data.description?.trim() ? parsed.data.description.trim() : null,
              order: parsed.data.order ?? 0,
              dueAt: parsed.data.dueAt ? new Date(parsed.data.dueAt) : null,
              repeat: parsed.data.repeat ? String(parsed.data.repeat) : null,
              repeatDay: selection.repeatDay,
              repeatMonth: parsed.data.repeatMonth ?? null,
              repeatDays: selection.repeatDays,
              customDates,
              durationMinutes: duration.minutes,
            },
            select: goalStepSelect,
          });
        },
        'edit'
      )
    );
    return res.status(201).json({ step });
  } catch (error) {
    if (error instanceof GoalLifecycleError) return res.status(error.status).json({ error: error.message });
    throw error;
  }
});

authRouter.put('/goals/:goalId/steps/:stepId', async (req: Request, res: Response) => {
  const token = getAccessTokenFromReq(req);
  if (!token) return res.status(401).json({ error: 'Missing access token' });

  let userId: string;
  try {
    userId = verifyAccessToken(token).sub;
  } catch {
    return res.status(401).json({ error: 'Invalid access token' });
  }

  const parsed = UpdateGoalStepSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid payload' });

  const goalId = String(req.params.goalId);
  const stepId = String(req.params.stepId);

  if (parsed.data.text !== undefined && !parsed.data.text.trim()) return res.status(400).json({ error: 'Invalid payload' });
  const duration = readDurationMinutes(parsed.data.durationMinutes);
  if (!duration.ok) return res.status(400).json({ error: duration.error });

  try {
    const step = await prisma.$transaction((tx) =>
      withLockedGoal(
        () => lockOwnedGoal(tx, goalId, userId),
        async () => {
          const existing = await tx.goalStep.findFirst({ where: { id: stepId, goalId }, select: goalStepSelect });
          if (!existing) throw new GoalLifecycleError(404, 'Not found');
          const changed = immutableFieldChange(existing, {
            ...parsed.data,
            text: parsed.data.text?.trim(),
            description: parsed.data.description === undefined ? undefined : parsed.data.description?.trim() ? parsed.data.description.trim() : null,
            durationMinutes: parsed.data.durationMinutes === undefined ? undefined : duration.minutes,
          });
          if (changed) throw new GoalLifecycleError(409, 'Step definitions are immutable');
          if (parsed.data.order === undefined || parsed.data.order === existing.order) return existing;
          return tx.goalStep.update({
            where: { id: stepId },
            data: { order: parsed.data.order },
            select: goalStepSelect,
          });
        },
        'edit'
      )
    );
    return res.json({ step });
  } catch (error) {
    if (error instanceof GoalLifecycleError) return res.status(error.status).json({ error: error.message });
    throw error;
  }
});

authRouter.delete('/goals/:goalId/steps/:stepId', async (req: Request, res: Response) => {
  const token = getAccessTokenFromReq(req);
  if (!token) return res.status(401).json({ error: 'Missing access token' });

  let userId: string;
  try {
    userId = verifyAccessToken(token).sub;
  } catch {
    return res.status(401).json({ error: 'Invalid access token' });
  }

  const goalId = String(req.params.goalId);
  const stepId = String(req.params.stepId);
  const zone = authoritativeSchedulingTimeZone();

  try {
    const result = await prisma.$transaction((tx) =>
      withLockedGoal(
        () => lockOwnedGoal(tx, goalId, userId),
        async () => {
          const goal = await tx.goal.findFirst({ where: { id: goalId, userId }, select: { createdAt: true, dueAt: true } });
          const existing = await tx.goalStep.findFirst({ where: { id: stepId, goalId }, select: goalStepRecoverySelect });
          if (!goal || !existing) throw new GoalLifecycleError(404, 'Not found');
          const now = new Date();
          const today = instantCivilDate(now, zone);
          assertCanArchiveRecoveryStep(existing, today);
          const scheduledToday = !existing.archivedAt && scheduledOnCivilDate({
            step: existing,
            civil: today,
            goalCreatedAt: goal.createdAt,
            goalDueAt: goal.dueAt,
            legacyTimeZone: zone,
            ignoreArchive: true,
          });
          const decision = archiveDecision({
            archivedAt: existing.archivedAt,
            effectiveUntil: existing.effectiveUntil,
            todayCivil: today,
            scheduledToday,
            now,
          });
          if (!decision.changed) return { ok: true as const, changed: false, step: withMoveMetadata(existing) };
          const until = utcMidnightFromCivil(decision.effectiveUntil);
          const step = await tx.goalStep.update({
            where: { id: stepId },
            data: { archivedAt: decision.archivedAt, effectiveUntil: until },
            select: goalStepSelect,
          });
          return { ok: true as const, changed: true, step };
        },
        'edit'
      )
    );
    return res.json(result);
  } catch (error) {
    if (error instanceof GoalLifecycleError) return res.status(error.status).json({ error: error.message });
    throw error;
  }
});

authRouter.post('/goals/:goalId/steps/:stepId/replace', async (req: Request, res: Response) => {
  const token = getAccessTokenFromReq(req);
  if (!token) return res.status(401).json({ error: 'Missing access token' });

  let userId: string;
  try {
    userId = verifyAccessToken(token).sub;
  } catch {
    return res.status(401).json({ error: 'Invalid access token' });
  }

  const parsed = ReplaceGoalStepSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid payload' });
  const scheduleError = scheduleWriteError({
    dueAt: parsed.data.dueAt ?? null,
    repeat: parsed.data.repeat ?? null,
    repeatDay: parsed.data.repeatDay ?? null,
    repeatMonth: parsed.data.repeatMonth ?? null,
    repeatDays: parsed.data.repeatDays ?? null,
    customDates: parsed.data.customDates ?? null,
  });
  if (scheduleError) return res.status(400).json({ error: scheduleError });
  const customDates = storedCustomDates(parsed.data);
  const selection = normalizedRepeatSelection(parsed.data);

  const goalId = String(req.params.goalId);
  const stepId = String(req.params.stepId);
  const zone = authoritativeSchedulingTimeZone();

  try {
    const result = await prisma.$transaction((tx) =>
      withLockedGoal(
        () => lockOwnedGoal(tx, goalId, userId),
        async () => {
          const goal = await tx.goal.findFirst({ where: { id: goalId, userId }, select: { createdAt: true, dueAt: true } });
          const existing = await tx.goalStep.findFirst({ where: { id: stepId, goalId }, select: goalStepRecoverySelect });
          if (!goal || !existing) throw new GoalLifecycleError(404, 'Not found');
          const laterThanGoal = stepLaterThanGoalError(parsed.data.dueAt, goal.dueAt, zone);
          if (laterThanGoal) throw new GoalLifecycleError(400, laterThanGoal);
          const now = new Date();
          const todayCivil = instantCivilDate(now, zone);
          assertCanArchiveRecoveryStep(existing, todayCivil);
          const outsideRange = stepOutsideActiveRangeError({
            step: { ...parsed.data, ...selection, customDates },
            todayCivil,
            goalDueAt: goal.dueAt,
            timeZone: zone,
          });
          if (outsideRange) throw new GoalLifecycleError(400, outsideRange);
          const scheduledToday = scheduledOnCivilDate({
            step: existing,
            civil: todayCivil,
            goalCreatedAt: goal.createdAt,
            goalDueAt: goal.dueAt,
            legacyTimeZone: zone,
            ignoreArchive: true,
          });
          const plan = planReplacement({
            stepId,
            archivedAt: existing.archivedAt,
            todayCivil,
            scheduledToday,
            now,
            text: parsed.data.text,
            description: parsed.data.description,
            dueAt: parsed.data.dueAt,
            repeat: parsed.data.repeat,
            repeatDay: selection.repeatDay,
            repeatMonth: parsed.data.repeatMonth,
            repeatDays: selection.repeatDays,
            customDates,
            durationMinutes: parsed.data.durationMinutes,
            order: parsed.data.order ?? existing.order,
          });
          if ('error' in plan) throw new GoalLifecycleError(409, plan.error);
          return commitReplacement(
            {
              create: (next) => tx.goalStep.create({
                data: {
                  goalId,
                  text: next.text,
                  description: next.description,
                  order: next.order,
                  dueAt: next.dueAt ? new Date(next.dueAt) : null,
                  repeat: next.repeat,
                  repeatDay: next.repeatDay,
                  repeatMonth: next.repeatMonth,
                  repeatDays: next.repeatDays,
                  customDates: next.customDates,
                  durationMinutes: next.durationMinutes,
                  effectiveFrom: utcMidnightFromCivil(next.effectiveFrom),
                  replacesStepId: next.replacesStepId,
                },
                select: goalStepSelect,
              }),
              archive: async (previous) => {
                await tx.goalStep.update({
                  where: { id: stepId },
                  data: { archivedAt: previous.archivedAt, effectiveUntil: utcMidnightFromCivil(previous.effectiveUntil) },
                  select: { id: true },
                });
              },
            },
            plan
          );
        },
        'edit'
      )
    );
    return res.status(201).json({ step: result, archivedStepId: stepId });
  } catch (error) {
    if (error instanceof GoalLifecycleError) return res.status(error.status).json({ error: error.message });
    throw error;
  }
});

authRouter.get('/goals/:goalId/steps/:stepId/history', async (req: Request, res: Response) => {
  const token = getAccessTokenFromReq(req);
  if (!token) return res.status(401).json({ error: 'Missing access token' });

  let userId: string;
  try {
    userId = verifyAccessToken(token).sub;
  } catch {
    return res.status(401).json({ error: 'Invalid access token' });
  }

  const goalId = String(req.params.goalId);
  const stepId = String(req.params.stepId);
  const goal = await prismaAny.goal.findFirst({
    where: { id: goalId, userId },
    select: { id: true, createdAt: true, dueAt: true, completed: true, failedAt: true },
  });
  const step = goal
    ? await prismaAny.goalStep.findFirst({ where: { id: stepId, goalId }, select: goalStepRecoverySelect })
    : null;
  if (!goal || !step) return res.status(404).json({ error: 'Not found' });
  const zone = step.recoveryMoves.length
    ? authoritativeSchedulingTimeZone()
    : tryTimeZone(String(req.query.timeZone ?? ''));
  const completions = await prismaAny.goalStepCompletion.findMany({
    where: { stepId },
    select: { date: true },
  });
  const history = stepHistory({
    step,
    goalCreatedAt: goal.createdAt,
    goalDueAt: goal.dueAt,
    completions,
    legacyTimeZone: zone,
  });
  return res.json({
    step: withMoveMetadata(step),
    goalEditable: goal.completed !== true && goal.failedAt == null,
    ...history,
    ...(step.recoveryMoves.length ? { movedMisses: step.recoveryMoves.map((move: { missedDate: Date; recoveryDate: Date }) => ({
      missedDate: utcCivilDate(move.missedDate), recoveryDate: utcCivilDate(move.recoveryDate), originalStatus: 'MISSED',
    })) } : {}),
  });
});

authRouter.post('/goals/:goalId/steps/:stepId/completion', async (req: Request, res: Response) => {
  const token = getAccessTokenFromReq(req);
  if (!token) return res.status(401).json({ error: 'Missing access token' });

  let userId: string;
  try {
    userId = verifyAccessToken(token).sub;
  } catch {
    return res.status(401).json({ error: 'Invalid access token' });
  }

  const parsed = ToggleGoalStepCompletionSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid payload' });

  const goalId = String(req.params.goalId);
  const stepId = String(req.params.stepId);

  const rawDate = new Date(parsed.data.date);
  if (!Number.isFinite(rawDate.getTime())) return res.status(400).json({ error: 'Invalid payload' });
  const schedulingZone = authoritativeSchedulingTimeZone();

  try {
    await prisma.$transaction((tx) =>
      withLockedGoal(
        () => lockOwnedGoal(tx, goalId, userId),
        async () => {
          const goal = await tx.goal.findFirst({ where: { id: goalId, userId }, select: { createdAt: true, dueAt: true } });
          const step = await tx.goalStep.findFirst({ where: { id: stepId, goalId }, select: goalStepRecoverySelect });
          if (!goal || !step) throw new GoalLifecycleError(404, 'Not found');
          const decision = completionToggleDecision({
            now: new Date(),
            authoritativeTimeZone: schedulingZone,
            requestedDate: rawDate,
            step,
            goalCreatedAt: goal.createdAt,
            goalDueAt: goal.dueAt,
          });
          if (!decision.ok) throw new GoalLifecycleError(decision.status, decision.error);
          const existing = await tx.goalStepCompletion.findMany({
            where: { stepId },
            select: { id: true, date: true },
          });
          const matches = existing.filter(row => storedInstantCivilDate(new Date(row.date), schedulingZone) === decision.civilToday);
          if (parsed.data.done) {
            if (matches.length === 0) {
              await tx.goalStepCompletion.create({ data: { stepId, date: decision.storedDate }, select: { id: true } });
            }
          } else if (matches.length > 0) {
            await tx.goalStepCompletion.deleteMany({ where: { id: { in: matches.map(row => row.id) } } });
          }
        },
        'edit'
      )
    );
    return res.json({ ok: true });
  } catch (error) {
    if (error instanceof GoalLifecycleError) return res.status(error.status).json({ error: error.message });
    throw error;
  }
});

authRouter.get('/events', async (req: Request, res: Response) => {
  const token = getAccessTokenFromReq(req);
  if (!token) {
    return res.status(401).json({ error: 'Missing access token' });
  }

  let userId: string;
  try {
    userId = verifyAccessToken(token).sub;
  } catch {
    return res.status(401).json({ error: 'Invalid access token' });
  }

  const parsed = ListRangeSchema.safeParse(req.query);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid query' });
  }

  const definitions = await loadEventDefinitions(userId);
  const view = parsed.data.view ?? (parsed.data.from || parsed.data.to ? 'occurrences' : 'definitions');
  if (view === 'definitions') {
    return res.json({ events: definitions.map(presentedDefinition) });
  }

  const from = parsed.data.from ? new Date(parsed.data.from) : null;
  const to = parsed.data.to ? new Date(parsed.data.to) : null;
  let fromCivil = from && Number.isFinite(from.getTime()) ? localCivilDate(from) : null;
  let toCivil = to && Number.isFinite(to.getTime()) ? localCivilDate(to) : null;
  if (fromCivil && !toCivil) toCivil = addCivilDays(fromCivil, 366);
  if (toCivil && !fromCivil) fromCivil = addCivilDays(toCivil, -366);
  if (!fromCivil || !toCivil) {
    return res.json({ events: definitions.map(presentedDefinition) });
  }

  const events = definitions
    .flatMap(definition => occurrencesBetween(definition, fromCivil, toCivil).map(occurrence => publicOccurrence(definition, occurrence)))
    .sort((left, right) => left.startAt.localeCompare(right.startAt))
    .slice(0, 1000);
  return res.json({ events });
});

authRouter.get('/events/:id', async (req: Request, res: Response) => {
  const token = getAccessTokenFromReq(req);
  if (!token) return res.status(401).json({ error: 'Missing access token' });
  let userId: string;
  try {
    userId = verifyAccessToken(token).sub;
  } catch {
    return res.status(401).json({ error: 'Invalid access token' });
  }
  await ensureEventDefinitions(prismaAny, userId);
  const row = await prismaAny.event.findFirst({ where: { id: String(req.params.id), userId } });
  const definition = row ? definitionFromRow(row) : null;
  if (!definition) return res.status(404).json({ error: 'Not found' });
  return res.json({ event: presentedDefinition(definition) });
});

authRouter.post('/goals', async (req: Request, res: Response) => {
  const token = getAccessTokenFromReq(req);
  if (!token) {
    return res.status(401).json({ error: 'Missing access token' });
  }

  let userId: string;
  try {
    userId = verifyAccessToken(token).sub;
  } catch {
    return res.status(401).json({ error: 'Invalid access token' });
  }

  const parsed = CreateGoalSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid payload' });
  }

  const title = parsed.data.title.trim();
  if (!title) {
    return res.status(400).json({ error: 'Invalid payload' });
  }

  let trusted: {
    difficultyScore: number;
    difficultyConfidence: number;
    difficultyReason: string;
    pointsAwarded: number;
    xpAwarded: number;
    rankingEligible: boolean;
    rankingEligibilityReason: string;
  } | null = null;
  let suggestionJti: string | null = null;
  if (parsed.data.suggestionToken) {
    const accepted = acceptAiSuggestion(parsed.data.suggestionToken, getConfig().jwtAccessSecret, userId, { ...parsed.data, title });
    if (!accepted.ok) return res.status(400).json({ error: accepted.error });
    const suggestedDeadline = dateFromYmd(accepted.suggestion.deadline);
    const chosenDeadline = parsed.data.dueAt ? new Date(parsed.data.dueAt) : null;
    const scaled = suggestedDeadline
      ? rewardsAfterDeadlineChange({
          difficultyScore: accepted.suggestion.difficultyScore,
          pointsAwarded: accepted.suggestion.pointsAwarded,
          xpAwarded: accepted.suggestion.xpAwarded,
          fromDeadline: suggestedDeadline,
          toDeadline: chosenDeadline,
        })
      : null;
    const savedEligibility = resolveRankingEligibility({
      modelEligible: accepted.suggestion.rankingEligible,
      difficultyScore: accepted.suggestion.difficultyScore,
      reason: accepted.suggestion.rankingEligibilityReason,
    });
    trusted = {
      ...accepted.suggestion,
      ...(scaled ?? {}),
      ...rankingRewardsForMode(parsed.data.rankingMode, scaled?.pointsAwarded ?? accepted.suggestion.pointsAwarded, savedEligibility),
      difficultyReason: !scaled || scaled.difficultyScore === accepted.suggestion.difficultyScore
        ? accepted.suggestion.difficultyReason
        : `${accepted.suggestion.difficultyReason} Adjusted for the saved deadline.`.trim(),
    };
    suggestionJti = accepted.suggestion.jti;
  }
  const classified = classifyCreatedGoal(trusted);

  let goal;
  try {
    goal = await prisma.$transaction(async tx => {
      if (suggestionJti) {
        await claimSuggestionOnce(
          (jti, ownerId) => tx.usedAiSuggestion.create({ data: { jti, userId: ownerId } }).then(() => undefined),
          suggestionJti,
          userId
        );
      }
      return tx.goal.create({
        data: {
          userId,
          title,
          description: parsed.data.description ?? null,
          requirement: parsed.data.requirement ?? null,
          expectation: parsed.data.expectation?.trim() ? parsed.data.expectation.trim() : null,
          requirementSource: classified.requirementSource,
          rankField: parsed.data.rankField ?? null,
          progressPct: parsed.data.progressPct ?? 0,
          dueAt: parsed.data.dueAt ? new Date(parsed.data.dueAt) : null,
          difficultyScore: classified.difficultyScore,
          difficultyConfidence: classified.difficultyConfidence,
          difficultyReason: classified.difficultyReason,
          pointsAwarded: classified.pointsAwarded,
          xpAwarded: classified.xpAwarded,
          rankingEligible: classified.rankingEligible,
          rankingEligibilityReason: classified.rankingEligibilityReason,
        },
        select: {
          id: true,
          title: true,
          description: true,
          requirement: true,
          expectation: true,
          requirementSource: true,
          rankField: true,
          progressPct: true,
          dueAt: true,
          completed: true,
          difficultyScore: true,
          difficultyConfidence: true,
          difficultyReason: true,
          pointsAwarded: true,
          xpAwarded: true,
          rankingEligible: true,
          rankingEligibilityReason: true,
        },
      });
    });
  } catch (error) {
    if (error instanceof SuggestionAlreadyUsed) return res.status(409).json({ error: 'Suggestion already used' });
    throw error;
  }

  return res.status(201).json({ goal });
});

authRouter.get('/goals', async (req: Request, res: Response) => {
  const token = getAccessTokenFromReq(req);
  if (!token) {
    return res.status(401).json({ error: 'Missing access token' });
  }

  let userId: string;
  try {
    userId = verifyAccessToken(token).sub;
  } catch {
    return res.status(401).json({ error: 'Invalid access token' });
  }

  const includeDeleted = String((req.query as any).includeDeleted ?? '') === '1';
  const includeFailed = String((req.query as any).includeFailed ?? '') === '1';
  const where: any = { userId };
  if (!includeDeleted) where.deletedAt = null;
  if (!includeFailed) where.failedAt = null;

  const goals = await prismaAny.goal.findMany({
    where,
    orderBy: [{ createdAt: 'desc' }],
    select: {
      id: true,
      title: true,
      description: true,
      requirement: true,
      expectation: true,
      requirementSource: true,
      rankField: true,
      progressPct: true,
      dueAt: true,
      completed: true,
      deletedAt: true,
      failedAt: true,
      failedReason: true,
      createdAt: true,
      difficultyScore: true,
      pointsAwarded: true,
      xpAwarded: true,
      rankingEligible: true,
      rankingEligibilityReason: true,
    },
    take: 200,
  });

  const goalIds = goals.map((goal: { id: string }) => goal.id);
  const steps: Array<{
    id: string;
    goalId: string;
    text: string;
    recoveryMoves: Array<{ missedDate: Date; recoveryDate: Date }>;
    dueAt: Date | null;
    repeat: string | null;
    repeatDay: number | null;
    repeatMonth: number | null;
    createdAt: Date;
    archivedAt: Date | null;
    effectiveFrom: Date | null;
    effectiveUntil: Date | null;
  }> = goalIds.length
    ? await prismaAny.goalStep.findMany({
        where: { goalId: { in: goalIds } },
        select: { id: true, goalId: true, text: true, dueAt: true, repeat: true, repeatDay: true, repeatMonth: true, repeatDays: true, customDates: true, createdAt: true, archivedAt: true, effectiveFrom: true, effectiveUntil: true, recoveryMoves: recoveryDateSelect },
      })
    : [];
  const stepIds = steps.map(step => step.id);
  const completions: Array<{ stepId: string; date: Date }> = stepIds.length
    ? await prismaAny.goalStepCompletion.findMany({
        where: { stepId: { in: stepIds } },
        select: { stepId: true, date: true },
      })
    : [];
  const stepsByGoal = new Map<string, typeof steps>();
  for (const step of steps) {
    const rows = stepsByGoal.get(step.goalId) ?? [];
    rows.push(step);
    stepsByGoal.set(step.goalId, rows);
  }
  const goalIdByStep = new Map(steps.map((step: { id: string; goalId: string }) => [step.id, step.goalId]));
  const completionsByGoal = new Map<string, Array<{ stepId: string; date: Date }>>();
  for (const row of completions) {
    const goalId = goalIdByStep.get(row.stepId);
    if (!goalId) continue;
    const rows = completionsByGoal.get(goalId) ?? [];
    rows.push(row);
    completionsByGoal.set(goalId, rows);
  }
  const listTimeZone = tryTimeZone(String((req.query as { timeZone?: unknown }).timeZone ?? ''));
  const goalsWithProgress = goals.map((goal: { id: string; createdAt: Date; dueAt: Date | null }) => {
    const goalSteps = stepsByGoal.get(goal.id) ?? [];
    const goalCompletions = completionsByGoal.get(goal.id) ?? [];
    const progressZone = goalSteps.some(step => step.recoveryMoves.length) ? authoritativeSchedulingTimeZone() : listTimeZone;
    const completionKeys = new Set(goalCompletions.map(row => row.stepId + '@' + storedInstantCivilDate(row.date, progressZone)));
    const recoveryOccurrences = goalSteps.flatMap(step => step.recoveryMoves.map(move => {
      const recoveryDate = move.recoveryDate.toISOString().slice(0, 10);
      return {
        stepId: step.id, text: step.text, missedDate: move.missedDate.toISOString().slice(0, 10),
        recoveryDate, done: completionKeys.has(step.id + '@' + recoveryDate), archived: !!step.archivedAt,
      };
    })).sort((a, b) => a.recoveryDate.localeCompare(b.recoveryDate) || a.stepId.localeCompare(b.stepId));
    return {
      ...goal,
      ...(recoveryOccurrences.length && { recoveryOccurrences }),
      progressPct: dashboardProgressPercent({
        steps: goalSteps, completions: goalCompletions,
        goalCreatedAt: goal.createdAt, goalDueAt: goal.dueAt, legacyTimeZone: progressZone,
      }),
    };
  });

  return res.json({ goals: goalsWithProgress });
});

authRouter.get('/goals/:id', async (req: Request, res: Response) => {
  const token = getAccessTokenFromReq(req);
  if (!token) {
    return res.status(401).json({ error: 'Missing access token' });
  }

  let userId: string;
  try {
    userId = verifyAccessToken(token).sub;
  } catch {
    return res.status(401).json({ error: 'Invalid access token' });
  }

  const id = String(req.params.id);
  const goal = await prismaAny.goal.findFirst({
    where: { id, userId },
    select: {
      id: true,
      title: true,
      description: true,
      requirement: true,
      expectation: true,
      requirementSource: true,
      rankField: true,
      progressPct: true,
      dueAt: true,
      completed: true,
      pointsAwarded: true,
      xpAwarded: true,
      difficultyScore: true,
      rankingEligible: true,
      rankingEligibilityReason: true,
      deletedAt: true,
      failedAt: true,
      failedReason: true,
      completedAt: true,
      createdAt: true,
    },
  });

  if (!goal) {
    return res.status(404).json({ error: 'Not found' });
  }

  const detailSteps = await allGoalSteps({
    where: { goalId: id },
    select: { id: true, dueAt: true, repeat: true, repeatDay: true, repeatMonth: true, repeatDays: true, customDates: true, createdAt: true, archivedAt: true, effectiveFrom: true, effectiveUntil: true, recoveryMoves: recoveryDateSelect },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
  });
  const detailCompletions = detailSteps.length
    ? await prismaAny.goalStepCompletion.findMany({
        where: { stepId: { in: detailSteps.map((step: { id: string }) => step.id) } },
        select: { stepId: true, date: true },
      })
    : [];
  const detailZone = tryTimeZone(String((req.query as { timeZone?: unknown }).timeZone ?? ''));

  return res.json({
    goal: {
      ...goal,
      progressPct: dashboardProgressPercent({
        steps: detailSteps,
        completions: detailCompletions,
        goalCreatedAt: goal.createdAt,
        goalDueAt: goal.dueAt,
        legacyTimeZone: detailSteps.some((step: { recoveryMoves?: unknown[] }) => step.recoveryMoves?.length)
          ? authoritativeSchedulingTimeZone() : detailZone,
      }),
    },
  });
});

authRouter.put('/goals/:id', async (req: Request, res: Response) => {
  const token = getAccessTokenFromReq(req);
  if (!token) {
    return res.status(401).json({ error: 'Missing access token' });
  }

  let userId: string;
  try {
    userId = verifyAccessToken(token).sub;
  } catch {
    return res.status(401).json({ error: 'Invalid access token' });
  }

  const parsed = UpdateGoalSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid payload' });
  }

  const id = String(req.params.id);
  const existing = await prismaAny.goal.findFirst({
    where: { id, userId },
    select: {
      id: true,
      title: true,
      requirement: true,
      description: true,
      rankField: true,
      rankingEligible: true,
      completed: true,
      failedAt: true,
      requirementSource: true,
      difficultyScore: true,
      pointsAwarded: true,
      xpAwarded: true,
      dueAt: true,
    },
  });
  if (!existing) {
    return res.status(404).json({ error: 'Not found' });
  }
  const editDenial = denialForGoalEdit(existing);
  if (editDenial) return res.status(editDenial.status).json({ error: editDenial.error });

  let rewardsApplied: { points: number; xp: number } | null = null;
  const completion = userCompletionDecision(existing, parsed.data.completed);
  if (typeof completion !== 'string') return res.status(completion.status).json({ error: completion.error });

  const data: any = {};
  if (parsed.data.title !== undefined) data.title = parsed.data.title.trim();
  if (parsed.data.description !== undefined) data.description = parsed.data.description;
  if (parsed.data.requirement !== undefined) {
    data.requirement = parsed.data.requirement;
    if (existing.requirementSource !== 'AI') data.requirementSource = 'USER';
  }
  if ((parsed.data as any).rankField !== undefined) data.rankField = (parsed.data as any).rankField;
  if (parsed.data.progressPct !== undefined) data.progressPct = parsed.data.progressPct;
  if (parsed.data.dueAt !== undefined) data.dueAt = parsed.data.dueAt ? new Date(parsed.data.dueAt) : null;
  if (
    existing.requirementSource === 'AI' &&
    data.dueAt !== undefined &&
    typeof existing.difficultyScore === 'number'
  ) {
    const scaled = rewardsAfterDeadlineChange({
      difficultyScore: existing.difficultyScore,
      pointsAwarded: Number(existing.pointsAwarded ?? 0),
      xpAwarded: Number(existing.xpAwarded ?? 0),
      fromDeadline: existing.dueAt ? new Date(existing.dueAt) : null,
      toDeadline: data.dueAt,
    });
    data.difficultyScore = scaled.difficultyScore;
    data.pointsAwarded = scaled.pointsAwarded;
    data.xpAwarded = scaled.xpAwarded;
  }
  const invalidation = rankingInvalidationPatch({
    requirementSource: existing.requirementSource,
    titleChanged: data.title !== undefined && data.title !== existing.title,
    descriptionChanged: data.description !== undefined && data.description !== existing.description,
    requirementChanged: data.requirement !== undefined && data.requirement !== existing.requirement,
    rankFieldChanged: data.rankField !== undefined && data.rankField !== existing.rankField,
  });
  if (invalidation) Object.assign(data, invalidation);
  if (completion === 'complete') data.completed = true;

  if (data.rankField === undefined && !existing.rankField) {
    const inferred = inferRankFieldFromDescription(existing.description);
    if (inferred) data.rankField = inferred;
  }

  if (data.title !== undefined && !data.title) {
    return res.status(400).json({ error: 'Invalid payload' });
  }

  if (Object.keys(data).length === 0) {
    const goal = await prismaAny.goal.findFirst({
      where: { id, userId },
      select: {
        id: true,
        title: true,
        description: true,
        requirement: true,
        requirementSource: true,
        rankField: true,
        progressPct: true,
        dueAt: true,
        completed: true,
        deletedAt: true,
        failedAt: true,
        failedReason: true,
      },
    });
    return res.json({ goal });
  }

  if (completion === 'complete') {
    const patch: CustomCompletionPatch = {};
    if (data.title !== undefined) patch.title = data.title;
    if (data.description !== undefined) patch.description = data.description;
    if (data.requirement !== undefined) patch.requirement = data.requirement;
    if (data.requirementSource !== undefined) patch.requirementSource = data.requirementSource;
    if (data.rankField !== undefined) patch.rankField = data.rankField;
    if (data.progressPct !== undefined) patch.progressPct = data.progressPct;
    if (data.dueAt !== undefined) patch.dueAt = data.dueAt;
    try {
      const settled = await settleApprovalRewards({
        maxAttempts: 3,
        load: async () => {
          const goal = await prismaAny.goal.findFirst({
            where: { id, userId },
            select: {
              id: true,
              title: true,
              description: true,
              requirementSource: true,
              rankField: true,
              difficultyScore: true,
              pointsAwarded: true,
              xpAwarded: true,
              completed: true,
              failedAt: true,
            },
          });
          if (!goal || userCompletionDecision(goal, true) !== 'complete') return null;
          const subject = rewardSubject(goal, patch);
          const recent = await listRecentAntiFarmGoals(prismaAny, userId, subject);
          return { goal: subject, recent };
        },
        decide: decideRewardsOutsideLock,
        commit: (rewards, fingerprint) =>
          prisma.$transaction(
            tx => applyCustomCompletion(customCompletionDb(tx), { userId, goalId: id, patch, rewards, fingerprint }),
            { maxWait: 5000, timeout: 20000 }
          ),
      });
      if (!settled.ok) return res.status(settled.status).json({ error: settled.error });
      rewardsApplied = { points: settled.awardedPoints, xp: settled.awardedXp };
      if (settled.awardedPoints > 0 && settled.rankField) await refreshLeaderboardTop(settled.rankField);
    } catch (error) {
      if (error instanceof AntiFarmStale) return res.status(409).json({ error: 'Reward check changed, try again' });
      throw error;
    }
  } else {
    let claimed: { count: number };
    try {
      claimed = await prisma.$transaction((tx) =>
        withLockedGoal(
          () => lockOwnedGoal(tx, id, userId),
          async () => {
            await assertRecoveryDeadline(tx, id, data.dueAt);
            return tx.goal.updateMany({ where: activeGoalFilter(id, userId), data });
          },
          'edit'
        )
      );
    } catch (error) {
      if (error instanceof GoalLifecycleError) return res.status(error.status).json({ error: error.message });
      throw error;
    }
    if (claimed.count !== 1) return res.status(409).json({ error: 'Goal can no longer be edited' });
  }
  const goal = await prismaAny.goal.findFirst({
    where: { id, userId },
    select: {
      id: true,
      title: true,
      description: true,
      requirement: true,
      requirementSource: true,
      rankField: true,
      progressPct: true,
      dueAt: true,
      completed: true,
      deletedAt: true,
      failedAt: true,
      failedReason: true,
    },
  });

  return res.json({ goal, rewardsApplied });
});

authRouter.post('/goals/:id/fail', async (req: Request, res: Response) => {
  const token = getAccessTokenFromReq(req);
  if (!token) return res.status(401).json({ error: 'Missing access token' });

  let userId: string;
  try {
    userId = verifyAccessToken(token).sub;
  } catch {
    return res.status(401).json({ error: 'Invalid access token' });
  }

  const id = String(req.params.id);
  const reason = String((req.body as any)?.reason ?? '').toUpperCase();
  if (reason !== 'EXPIRED' && reason !== 'GAVE_UP') {
    return res.status(400).json({ error: 'Invalid payload' });
  }

  const failedAt = new Date();
  try {
    await prisma.$transaction((tx) =>
      withLockedGoal(
        () => lockOwnedGoal(tx, id, userId),
        async () => {
          const claimed = await tx.goal.updateMany({
            where: { ...activeGoalFilter(id, userId), deletedAt: null },
            data: { failedAt, failedReason: reason },
          });
          if (claimed.count !== 1) throw new GoalLifecycleError(409, 'Goal can no longer be edited');
          await tx.user.update({ where: { id: userId }, data: clearedGoalStreak(), select: { id: true } });
        },
        'fail'
      )
    );
  } catch (error) {
    if (error instanceof GoalLifecycleError) return res.status(error.status).json({ error: error.message });
    throw error;
  }

  const goal = await prismaAny.goal.findFirst({
    where: { id, userId },
    select: { id: true, failedAt: true, failedReason: true },
  });

  return res.json({ goal });
});

authRouter.get('/leaderboard', async (req: Request, res: Response) => {
  const token = getAccessTokenFromReq(req);
  if (!token) {
    return res.status(401).json({ error: 'Missing access token' });
  }

  let userId: string;
  try {
    userId = verifyAccessToken(token).sub;
  } catch {
    return res.status(401).json({ error: 'Invalid access token' });
  }

  const fields: Array<'Sport' | 'Academy' | 'Entertainment'> = ['Sport', 'Academy', 'Entertainment'];

  await Promise.all(fields.map(f => refreshLeaderboardTop(f)));

  const leaderboards = await Promise.all(
    fields.map(async field => {
      const scoreField = scoreFieldForRankField(field);

      const top = await prismaAny.user.findMany({
        where: { [scoreField]: { gt: 0 } },
        orderBy: [{ [scoreField]: 'desc' }, { updatedAt: 'asc' }],
        select: { id: true, name: true, [scoreField]: true },
        take: 10,
      });

      const leaders = top.map((u: any, idx: number) => ({
        userId: String(u.id),
        name: u.name ?? 'Unknown',
        points: Number(u[scoreField] ?? 0),
        rank: idx + 1,
      }));

      const me = await prismaAny.user.findUnique({
        where: { id: userId },
        select: { id: true, name: true, [scoreField]: true },
      });

      const myPoints = Number(me?.[scoreField] ?? 0);
      const myRank =
        myPoints > 0
          ? (await prismaAny.user.count({
              where: { [scoreField]: { gt: myPoints } },
            })) + 1
          : null;

      const topRow = await prismaAny.leaderboardTop.findUnique({ where: { field } });

      return {
        field,
        topUser: topRow?.userName ?? (leaders[0]?.name ?? null),
        leaders,
        me: {
          userId,
          name: me?.name ?? 'You',
          points: myPoints,
          rank: myRank,
        },
      };
    })
  );

  return res.json({ leaderboards });
});

authRouter.get('/leaderboard/field', async (req: Request, res: Response) => {
  const token = getAccessTokenFromReq(req);
  if (!token) {
    return res.status(401).json({ error: 'Missing access token' });
  }

  let userId: string;
  try {
    userId = verifyAccessToken(token).sub;
  } catch {
    return res.status(401).json({ error: 'Invalid access token' });
  }

  const parsed = LeaderboardFieldQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid query' });
  }

  const field = parsed.data.field;
  const limit = parsed.data.limit ?? 50;
  const offset = parsed.data.offset ?? 0;

  await refreshLeaderboardTop(field);

  const scoreField = scoreFieldForRankField(field);

  const total = await prismaAny.user.count({
    where: { [scoreField]: { gt: 0 } },
  });

  const rows = await prismaAny.user.findMany({
    where: { [scoreField]: { gt: 0 } },
    orderBy: [{ [scoreField]: 'desc' }, { updatedAt: 'asc' }],
    select: { id: true, name: true, [scoreField]: true },
    skip: offset,
    take: limit,
  });

  const leaders = rows.map((u: any, idx: number) => ({
    userId: String(u.id),
    name: u.name ?? 'Unknown',
    points: Number(u[scoreField] ?? 0),
    rank: offset + idx + 1,
  }));

  const me = await prismaAny.user.findUnique({
    where: { id: userId },
    select: { id: true, name: true, [scoreField]: true },
  });

  const myPoints = Number(me?.[scoreField] ?? 0);
  const myRank =
    myPoints > 0
      ? (await prismaAny.user.count({
          where: { [scoreField]: { gt: myPoints } },
        })) + 1
      : null;

  const topRow = await prismaAny.leaderboardTop.findUnique({ where: { field } });

  return res.json({
    field,
    topUser: topRow?.userName ?? (leaders[0]?.name ?? null),
    total,
    limit,
    offset,
    leaders,
    me: {
      userId,
      name: me?.name ?? 'You',
      points: myPoints,
      rank: myRank,
    },
  });
});

authRouter.get('/leaderboard/users/:userId/proved-goals', async (req: Request, res: Response) => {
  const token = getAccessTokenFromReq(req);
  if (!token) return res.status(401).json({ error: 'Missing access token' });
  try {
    verifyAccessToken(token);
  } catch {
    return res.status(401).json({ error: 'Invalid access token' });
  }

  const targetId = String(req.params.userId);
  const user = await prismaAny.user.findUnique({ where: { id: targetId }, select: { id: true, name: true } });
  if (!user) return res.status(404).json({ error: 'Not found' });

  const attempts = await prismaAny.smartGoalProofAttempt.findMany({
    where: { userId: targetId, status: 'APPROVED' },
    orderBy: [{ updatedAt: 'desc' }],
    select: {
      goalId: true,
      goal: { select: { title: true, rankField: true } },
    },
  });

  const seen = new Set<string>();
  const goals: Array<{ goalId: string; title: string; rankField: string | null }> = [];
  for (const attempt of attempts) {
    const goalId = String(attempt.goalId);
    if (seen.has(goalId) || !attempt.goal) continue;
    seen.add(goalId);
    goals.push({
      goalId,
      title: String(attempt.goal.title ?? '').trim() || 'Untitled goal',
      rankField: attempt.goal.rankField ? String(attempt.goal.rankField) : null,
    });
  }

  return res.json({ userId: user.id, name: user.name ?? 'Unknown', goals });
});

authRouter.delete('/goals/:id', async (req: Request, res: Response) => {
  const token = getAccessTokenFromReq(req);
  if (!token) {
    return res.status(401).json({ error: 'Missing access token' });
  }

  let userId: string;
  try {
    userId = verifyAccessToken(token).sub;
  } catch {
    return res.status(401).json({ error: 'Invalid access token' });
  }

  const id = String(req.params.id);
  const existing = await prismaAny.goal.findFirst({ where: { id, userId }, select: { id: true, deletedAt: true } });
  if (!existing) {
    return res.status(404).json({ error: 'Not found' });
  }

  if (existing.deletedAt) {
    return res.json({ ok: true });
  }

  await prismaAny.goal.update({ where: { id }, data: { deletedAt: new Date() }, select: { id: true } });
  return res.json({ ok: true });
});

authRouter.post('/events', async (req: Request, res: Response) => {
  const token = getAccessTokenFromReq(req);
  if (!token) {
    return res.status(401).json({ error: 'Missing access token' });
  }

  let userId: string;
  try {
    userId = verifyAccessToken(token).sub;
  } catch {
    return res.status(401).json({ error: 'Invalid access token' });
  }

  await ensureEventDefinitions(prismaAny, userId);
  const normalized = normalizeIncomingEvent(req.body, null);
  if (!normalized.ok) return res.status(400).json({ error: normalized.error });
  const created = await prismaAny.event.create({ data: eventRowData(userId, normalized) });
  const definition = definitionFromRow(created);
  if (!definition) return res.status(500).json({ error: 'Invalid payload' });
  return res.status(201).json({ event: presentedDefinition(definition), createdCount: 1 });
});

authRouter.put('/events/:id', async (req: Request, res: Response) => {
  const token = getAccessTokenFromReq(req);
  if (!token) {
    return res.status(401).json({ error: 'Missing access token' });
  }

  let userId: string;
  try {
    userId = verifyAccessToken(token).sub;
  } catch {
    return res.status(401).json({ error: 'Invalid access token' });
  }

  await ensureEventDefinitions(prismaAny, userId);
  const id = String(req.params.id);
  const existingRow = await prismaAny.event.findFirst({ where: { id, userId } });
  const existing = existingRow ? definitionFromRow(existingRow) : null;
  if (!existing) return res.status(404).json({ error: 'Not found' });

  const normalized = normalizeIncomingEvent(req.body, existing);
  if (!normalized.ok) return res.status(400).json({ error: normalized.error });
  const { userId: _owner, ...data } = eventRowData(userId, normalized);
  const updated = await prismaAny.event.update({ where: { id }, data });
  const definition = definitionFromRow(updated);
  if (!definition) return res.status(500).json({ error: 'Invalid payload' });
  return res.json({ event: presentedDefinition(definition) });
});

authRouter.delete('/events', async (req: Request, res: Response) => {
  const token = getAccessTokenFromReq(req);
  if (!token) {
    return res.status(401).json({ error: 'Missing access token' });
  }

  let userId: string;
  try {
    userId = verifyAccessToken(token).sub;
  } catch {
    return res.status(401).json({ error: 'Invalid access token' });
  }

  const confirm = String((req.query as any).confirm ?? '');
  if (confirm !== 'YES_DELETE_MY_EVENTS') {
    return res.status(400).json({ error: 'Missing confirmation' });
  }

  const result = await prismaAny.event.deleteMany({ where: { userId } });
  await prismaAny.eventArchive.deleteMany({ where: { userId } });
  return res.json({ ok: true, deletedCount: result.count });
});

authRouter.delete('/events/:id', async (req: Request, res: Response) => {
  const token = getAccessTokenFromReq(req);
  if (!token) {
    return res.status(401).json({ error: 'Missing access token' });
  }

  let userId: string;
  try {
    userId = verifyAccessToken(token).sub;
  } catch {
    return res.status(401).json({ error: 'Invalid access token' });
  }

  await ensureEventDefinitions(prismaAny, userId);
  const id = String(req.params.id);
  const existingRow = await prismaAny.event.findFirst({ where: { id, userId } });
  const existing = existingRow ? definitionFromRow(existingRow) : null;
  if (!existing) return res.status(404).json({ error: 'Not found' });

  const scope = String((req.query as any).scope ?? '').trim().toLowerCase();
  const date = String((req.query as any).date ?? '').trim();
  if (scope === 'single' && date) {
    const excluded = excludeOccurrence(existing, date);
    if (!excluded.ok) return res.status(400).json({ error: excluded.error });
    const { userId: _owner, ...data } = eventRowData(userId, excluded);
    const updated = await prismaAny.event.update({ where: { id }, data });
    const definition = definitionFromRow(updated);
    return res.json({ ok: true, event: definition ? presentedDefinition(definition) : null });
  }

  await prismaAny.event.delete({ where: { id } });
  return res.json({ ok: true });
});
