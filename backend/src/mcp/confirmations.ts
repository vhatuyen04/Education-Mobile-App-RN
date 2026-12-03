import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { Prisma, type PrismaClient } from '@prisma/client';
import bcrypt from 'bcrypt';

import { GoalLifecycleError } from '../goals/goalCriticalSection.js';
import { loadRecoveryContext, type RecoveryMove } from '../goals/recoveryContext.js';
import {
  commitRecoveryApplication, issueRecoveryApplication, openRecoveryApplication, RECOVERY_APPLICATION_TTL_MS, recoveryScopeHash,
} from '../routes/recovery.js';
import { MCP_AUTH_KIND, MCP_WRITE_SCOPE } from './tokens.js';

export const PENDING_CONFIRMATION_LIMIT = 10;
export const CONFIRMATION_AUTH_KIND = MCP_AUTH_KIND;
const PASSWORD_FAILURE_LIMIT = 5;
const PASSWORD_FAILURE_WINDOW_MS = 15 * 60_000;
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const DUMMY_PASSWORD_HASH = bcrypt.hashSync('smartgoal-confirmation-placeholder', 4);

export class ProposalLimitError extends Error {
  constructor() {
    super('Active recovery proposal limit reached');
  }
}

type TokenDb = PrismaClient | Prisma.TransactionClient;
type Lock = (tx: Prisma.TransactionClient, goalId: string, userId: string) =>
  Promise<{ completed: boolean; failedAt: Date | null; deletedAt: Date | null } | null>;

const passwordFailures = new Map<string, { count: number; resetAt: number }>();

export function confirmationPasswordBlocked(key: string, now = Date.now()) {
  const row = passwordFailures.get(key);
  return Boolean(row && row.resetAt > now && row.count >= PASSWORD_FAILURE_LIMIT);
}

export function recordConfirmationPasswordFailure(key: string, now = Date.now()) {
  const row = passwordFailures.get(key);
  if (!row || row.resetAt <= now) {
    passwordFailures.set(key, { count: 1, resetAt: now + PASSWORD_FAILURE_WINDOW_MS });
    return false;
  }
  row.count += 1;
  return row.count >= PASSWORD_FAILURE_LIMIT;
}

export function purgeExpiredConfirmations(db: TokenDb, now = new Date()) {
  return db.recoveryConfirmation.deleteMany({ where: { expiresAt: { lt: now } } });
}

export function invalidateConfirmationsForUser(db: TokenDb, userId: string, now = new Date()) {
  return db.recoveryConfirmation.updateMany({
    where: { userId, consumedAt: null, invalidatedAt: null },
    data: { invalidatedAt: now },
  });
}

export function invalidateConfirmationsForAuth(db: TokenDb, authKind: string, authId: string, now = new Date()) {
  return db.recoveryConfirmation.updateMany({
    where: { authKind, authId, consumedAt: null, invalidatedAt: null },
    data: { invalidatedAt: now },
  });
}

export async function lockOwnedGoal(tx: Prisma.TransactionClient, goalId: string, userId: string) {
  const rows = await tx.$queryRaw<Array<{ completed: boolean; failedAt: Date | null; deletedAt: Date | null }>>(
    Prisma.sql`SELECT completed, "failedAt", "deletedAt" FROM "Goal" WHERE id = ${goalId} AND "userId" = ${userId} FOR UPDATE`
  );
  return rows[0] ?? null;
}

async function authorisationStillAllowsWrite(tx: Prisma.TransactionClient, row: { userId: string; authKind: string; authId: string }, now: Date) {
  if (row.authKind !== CONFIRMATION_AUTH_KIND) return false;
  const credential = await tx.mcpAccessToken.findUnique({
    where: { id: row.authId },
    select: { userId: true, scopes: true, expiresAt: true, revokedAt: true },
  });
  return Boolean(
    credential && credential.userId === row.userId && !credential.revokedAt &&
    credential.expiresAt.getTime() > now.getTime() && credential.scopes.includes(MCP_WRITE_SCOPE)
  );
}

export async function storeRecoveryConfirmation(input: {
  db: PrismaClient;
  userId: string;
  goalId: string;
  authId: string;
  applicationToken: string;
  now?: Date;
}) {
  const now = input.now ?? new Date();
  return input.db.$transaction(async tx => {
    await tx.$queryRaw(Prisma.sql`SELECT id FROM "User" WHERE id = ${input.userId} FOR UPDATE`);
    await purgeExpiredConfirmations(tx, now);
    const active = await tx.recoveryConfirmation.count({
      where: { userId: input.userId, consumedAt: null, invalidatedAt: null, expiresAt: { gt: now } },
    });
    if (active >= PENDING_CONFIRMATION_LIMIT) throw new ProposalLimitError();
    return tx.recoveryConfirmation.create({
      data: {
        userId: input.userId,
        goalId: input.goalId,
        authKind: CONFIRMATION_AUTH_KIND,
        authId: input.authId,
        applicationToken: input.applicationToken,
        expiresAt: new Date(now.getTime() + RECOVERY_APPLICATION_TTL_MS),
      },
      select: { id: true, expiresAt: true },
    });
  });
}

export async function applyOwnedConfirmation(input: {
  db: PrismaClient;
  id: string;
  userId: string;
  secret: string;
  now?: Date;
  lock?: Lock;
}) {
  const now = input.now ?? new Date();
  const lock = input.lock ?? lockOwnedGoal;
  return input.db.$transaction(async tx => {
    const locked = await tx.$queryRaw<Array<{ id: string }>>(
      Prisma.sql`SELECT id FROM "RecoveryConfirmation" WHERE id = ${input.id} AND "userId" = ${input.userId} FOR UPDATE`
    );
    if (!locked.length) throw new GoalLifecycleError(404, 'Not found');
    const row = await tx.recoveryConfirmation.findUnique({ where: { id: input.id } });
    if (!row || row.userId !== input.userId) throw new GoalLifecycleError(404, 'Not found');
    if (row.invalidatedAt || row.consumedAt || row.expiresAt.getTime() <= now.getTime()) {
      throw new GoalLifecycleError(409, 'Recovery proposal is no longer applicable');
    }
    if (!await authorisationStillAllowsWrite(tx, row, now)) {
      throw new GoalLifecycleError(409, 'Recovery proposal is no longer authorised');
    }
    const claims = openRecoveryApplication(row.applicationToken, input.secret);
    if (claims.userId !== input.userId || claims.goalId !== row.goalId) throw new GoalLifecycleError(400, 'Invalid apply token');
    const applied = await commitRecoveryApplication({
      tx, userId: input.userId, goalId: row.goalId, applicationToken: row.applicationToken,
      secret: input.secret, now, lockOwnedGoal: lock,
    });
    const consumed = await tx.recoveryConfirmation.updateMany({
      where: { id: row.id, consumedAt: null, invalidatedAt: null },
      data: { consumedAt: now },
    });
    if (consumed.count !== 1) throw new GoalLifecycleError(409, 'Recovery proposal is no longer applicable');
    return applied;
  });
}

export async function readOwnedConfirmation(db: PrismaClient, id: string, userId: string, secret: string, now = new Date()) {
  const row = await db.recoveryConfirmation.findFirst({
    where: { id, userId, consumedAt: null, invalidatedAt: null, expiresAt: { gt: now } },
    select: { id: true, goalId: true, applicationToken: true, expiresAt: true },
  });
  if (!row) return null;
  try {
    return await describeConfirmation(db, row, secret, now);
  } catch {
    return { id: row.id, goalId: row.goalId, goalTitle: '', expiresAt: row.expiresAt, readable: false as const, fullRecovery: false, moves: [] as ConfirmationMove[] };
  }
}

export async function listOwnedConfirmations(db: PrismaClient, userId: string, secret: string, now = new Date()) {
  await purgeExpiredConfirmations(db, now);
  const rows = await db.recoveryConfirmation.findMany({
    where: { userId, consumedAt: null, invalidatedAt: null, expiresAt: { gt: now } },
    orderBy: { createdAt: 'desc' },
    select: { id: true, goalId: true, applicationToken: true, expiresAt: true },
  });
  const proposals = [];
  for (const row of rows) {
    try {
      proposals.push(await describeConfirmation(db, row, secret, now));
    } catch {
      proposals.push({ id: row.id, goalId: row.goalId, goalTitle: '', expiresAt: row.expiresAt, readable: false, moves: [] as ConfirmationMove[] });
    }
  }
  return proposals;
}

type ConfirmationMove = { stepId: string; stepText: string; missedDate: string; recoveryDate: string };

async function describeConfirmation(
  db: PrismaClient,
  row: { id: string; goalId: string; applicationToken: string; expiresAt: Date },
  secret: string,
  now: Date,
) {
  const claims = openRecoveryApplication(row.applicationToken, secret);
  const goal = await db.goal.findFirst({
    where: { id: row.goalId, userId: claims.userId, deletedAt: null },
    select: { title: true, steps: { select: { id: true, text: true } } },
  });
  const names = new Map((goal?.steps ?? []).map(step => [step.id, step.text]));
  let fullRecovery = false;
  try {
    const context = await db.$transaction(tx => loadRecoveryContext(tx, claims.userId, row.goalId, now), { isolationLevel: 'RepeatableRead' });
    const moves = 'moves' in claims ? claims.moves : [];
    fullRecovery = context.eligible.length > 0 && moves.length === context.eligible.length;
  } catch {
    fullRecovery = false;
  }
  const moves: ConfirmationMove[] = 'moves' in claims
    ? claims.moves.map(move => ({ ...move, stepText: names.get(move.stepId) ?? 'Step' }))
    : [];
  return { id: row.id, goalId: row.goalId, goalTitle: goal?.title ?? '', expiresAt: row.expiresAt, readable: true, fullRecovery, moves };
}

export const BROWSER_SESSION_TTL_MS = SESSION_TTL_MS;

export function revokeBrowserSessions(db: TokenDb, userId: string) {
  return db.user.update({ where: { id: userId }, data: { browserSessionVersion: { increment: 1 } } });
}

export async function authenticateConfirmationOwner(db: PrismaClient, email: string, password: string) {
  const user = await db.user.findUnique({
    where: { email }, select: { id: true, passwordHash: true, browserSessionVersion: true },
  });
  const hash = user?.passwordHash ?? DUMMY_PASSWORD_HASH;
  const matches = await bcrypt.compare(password, hash);
  if (!user || !matches) return null;
  return { id: user.id, sessionVersion: user.browserSessionVersion };
}

export async function browserSessionUserId(
  db: TokenDb,
  session: { userId: string | null; sessionVersion: number } | null,
) {
  if (!session?.userId) return null;
  const user = await db.user.findUnique({ where: { id: session.userId }, select: { browserSessionVersion: true } });
  if (!user || user.browserSessionVersion !== session.sessionVersion) return null;
  return session.userId;
}

export function sealConfirmationSession(payload: { csrf: string; userId: string | null; sessionVersion: number; exp: number }, secret: string) {
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const signature = createHmac('sha256', secret).update('smartgoal:confirm-session:v1\0').update(body).digest('base64url');
  return body + '.' + signature;
}

export function openConfirmationSession(token: string, secret: string, now = Date.now()) {
  const [body, signature] = token.split('.');
  if (!body || !signature) return null;
  const expected = createHmac('sha256', secret).update('smartgoal:confirm-session:v1\0').update(body).digest('base64url');
  const actual = Buffer.from(signature);
  const wanted = Buffer.from(expected);
  if (actual.length !== wanted.length || !timingSafeEqual(actual, wanted)) return null;
  try {
    const value = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as {
      csrf?: string; userId?: string | null; sessionVersion?: number; exp?: number;
    };
    if (!value.csrf || typeof value.exp !== 'number' || value.exp <= now) return null;
    if (value.userId !== null && typeof value.userId !== 'string') return null;
    if (value.userId && (typeof value.sessionVersion !== 'number' || !Number.isInteger(value.sessionVersion) || value.sessionVersion < 0)) return null;
    return {
      csrf: value.csrf,
      userId: value.userId ?? null,
      sessionVersion: typeof value.sessionVersion === 'number' ? value.sessionVersion : 0,
      exp: value.exp,
    };
  } catch {
    return null;
  }
}

export function newConfirmationCsrf() {
  return randomBytes(32).toString('base64url');
}

export function csrfMatches(left: string, right: string) {
  const actual = Buffer.from(left);
  const expected = Buffer.from(right);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export function issuePreparedApplication(input: {
  userId: string;
  goalId: string;
  fingerprint: string;
  selected: Array<{ stepId: string; missedDate: string }>;
  selectedStepIds?: string[];
  limits: { availability?: unknown; dailyWorkloadLimitMinutes?: number | null; unrestrictedWorkload?: true };
  moves: RecoveryMove[];
  secret: string;
  now?: Date;
}) {
  const now = input.now ?? new Date();
  const expiresAt = now.getTime() + RECOVERY_APPLICATION_TTL_MS;
  return {
    expiresAt,
    applicationToken: issueRecoveryApplication({
      version: 3,
      userId: input.userId,
      goalId: input.goalId,
      fingerprint: input.fingerprint,
      expiresAt,
      limits: input.limits as never,
      ...(input.selectedStepIds ? { selectedStepIds: input.selectedStepIds } : {}),
      requestedScopeHash: recoveryScopeHash(input.selected),
      moves: input.moves,
    }, input.secret),
  };
}
