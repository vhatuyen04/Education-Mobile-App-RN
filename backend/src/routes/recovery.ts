import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import type { Prisma, PrismaClient } from '@prisma/client';
import { Router, type Request, type Response } from 'express';
import { z } from 'zod/v4';
import { GoalLifecycleError, withLockedGoal } from '../goals/goalCriticalSection.js';
import { loadRecoveryContext, publicRecoveryContext, RECOVERY_ITEM_LIMIT } from '../goals/recoveryContext.js';
import { recoveryPlanner } from '../goals/recoveryPlanning.js';
import { isRealCivilDate, utcMidnightFromCivil } from '../goals/recurrenceSchedule.js';
import { createOpenAiRecoveryClient, type LlmClient } from '../research/llm/llmClient.js';

const minutes = z.number().int().min(0).max(1440);
const civilDate = z.string().refine(isRealCivilDate);
const availability = z.strictObject({
  unavailableWeekdays: z.array(z.number().int().min(0).max(6)).max(7),
  unavailableDates: z.array(civilDate).max(366),
  workload: z.discriminatedUnion('status', [
    z.strictObject({ status: z.literal('UNRESTRICTED') }),
    z.strictObject({ status: z.literal('UNSPECIFIED') }),
    z.strictObject({ status: z.literal('LIMITED'), minutes }),
  ]),
}).refine(value =>
  new Set(value.unavailableWeekdays).size === value.unavailableWeekdays.length &&
  new Set(value.unavailableDates).size === value.unavailableDates.length);
const limitsSchema = z.strictObject({
  availability: availability.nullish(), dailyWorkloadLimitMinutes: minutes.nullish(),
  unrestrictedWorkload: z.literal(true).optional(),
}).refine(value => !value.unrestrictedWorkload || (value.availability === null && value.dailyWorkloadLimitMinutes == null));
const assignment = z.strictObject({ itemId: z.string().regex(/^R[1-9][0-9]?$/), recoveryDate: civilDate });
const claimsSchema = z.strictObject({
  userId: z.string(), goalId: z.string(), fingerprint: z.string().regex(/^[a-f0-9]{64}$/),
  expiresAt: z.number().int(), assignments: z.array(assignment).min(1).max(RECOVERY_ITEM_LIMIT), limits: limitsSchema,
});
const applySchema = z.strictObject({ applyToken: z.string().max(16_384).regex(/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/) });
type Claims = z.infer<typeof claimsSchema>;

function parse<T>(schema: z.ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value);
  if (!result.success) throw new GoalLifecycleError(400, 'Invalid recovery input');
  return result.data;
}

function mac(payload: string, secret: string) {
  return createHmac('sha256', secret).update('smartgoal:recovery-apply:v1\0').update(payload).digest();
}

function issue(claims: Claims, secret: string) {
  const payload = Buffer.from(JSON.stringify(claims)).toString('base64url');
  return payload + '.' + mac(payload, secret).toString('base64url');
}

function open(token: string, secret: string) {
  const [payload, signature] = token.split('.');
  const actual = Buffer.from(signature, 'base64url');
  const expected = mac(payload, secret);
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected) || actual.toString('base64url') !== signature) {
    throw new GoalLifecycleError(400, 'Invalid apply token');
  }
  let value: unknown;
  try {
    value = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
  } catch {
    throw new GoalLifecycleError(400, 'Invalid apply token');
  }
  return parse(claimsSchema, value);
}

function recoveryModel(): LlmClient {
  const model = process.env.RECOVERY_OPENAI_MODEL?.trim() || 'gpt-4o-mini-2024-07-18';
  const apiKey = (process.env.RECOVERY_OPENAI_API_KEY ?? process.env.OPENAI_API_KEY)?.trim();
  if (apiKey) return createOpenAiRecoveryClient({ apiKey, model });
  return { provider: 'unconfigured', model, async complete() { throw new Error('Recovery model unavailable'); } };
}

type Options = {
  db: PrismaClient;
  authenticate: (req: Request) => string | null;
  lockOwnedGoal: (tx: Prisma.TransactionClient, goalId: string, userId: string) =>
    Promise<{ completed: boolean; failedAt: Date | null; deletedAt: Date | null } | null>;
  secret: () => string;
  model?: () => LlmClient;
  now?: () => Date;
};

export function createRecoveryRouter(options: Options) {
  const router = Router({ mergeParams: true });
  const now = options.now ?? (() => new Date());
  type Handler = (req: Request, res: Response, goalId: string, userId: string) => Promise<void>;
  const handle = (run: Handler): import('express').RequestHandler => async (req, res) => {
    const userId = options.authenticate(req);
    if (!userId) {
      res.status(401).json({ error: 'Invalid access token' });
      return;
    }
    try {
      await run(req, res, String(req.params.goalId), userId);
    } catch (error) {
      if (error instanceof GoalLifecycleError) res.status(error.status).json({ error: error.message });
      else if (error && typeof error === 'object' && 'code' in error && ['P2002', 'P2034'].includes(String(error.code))) {
        res.status(409).json({ error: 'Recovery context changed' });
      } else {
        res.status(500).json({ error: 'Recovery operation failed' });
      }
    }
  };

  function withActiveGoal<T>(goalId: string, userId: string, run: (tx: Prisma.TransactionClient) => Promise<T>) {
    return options.db.$transaction(tx => withLockedGoal(async () => {
      const owned = await options.lockOwnedGoal(tx, goalId, userId);
      return owned && !owned.deletedAt ? owned : null;
    }, () => run(tx)));
  }

  router.get('/context', handle(async (_req, res, goalId, userId) => {
    const context = await options.db.$transaction(tx => loadRecoveryContext(tx, userId, goalId, now()),
      { isolationLevel: 'RepeatableRead' });
    res.json(publicRecoveryContext(context));
  }));

  router.post('/plans', handle(async (req, res, goalId, userId) => {
    const limits = parse(limitsSchema, req.body ?? {});
    const context = await withActiveGoal(goalId, userId, tx => loadRecoveryContext(tx, userId, goalId, now()));
    if (context.eligible.length > RECOVERY_ITEM_LIMIT) throw new GoalLifecycleError(409, 'Recovery scope exceeds 48 occurrences');
    if (context.snapshot.goal.deadline && context.snapshot.window.truncatedFuture) {
      throw new GoalLifecycleError(409, 'Goal deadline exceeds the recovery planning horizon');
    }
    const base = { ...publicRecoveryContext(context), limits };
    if (!context.eligible.length) {
      res.json({ ...base, outcome: 'NO_ELIGIBLE_MISSES', candidates: [], provisional: [], recommendedCandidateId: null });
      return;
    }
    const planner = recoveryPlanner(context, limits);
    const result = await planner.generate((options.model ?? recoveryModel)());
    const seen = new Set<string>();
    const candidates = [];
    const provisional = [];
    let recommendedCandidateId: string | null = null;
    for (const source of ['A', 'B', 'C'] as const) {
      const candidate = result.candidates[source];
      if (!candidate.assignments || candidate.assignments.length !== context.eligible.length) continue;
      const { moves, verification } = planner.check(candidate.assignments);
      const full = verification.rawCoverage.covered === context.eligible.length;
      const pass = verification.dateVerdict === 'PASS' && verification.verifiedCoverage.covered === context.eligible.length;
      const unknown = verification.dateVerdict === 'UNKNOWN' && full && !verification.violationCodes.length;
      if (!pass && !unknown) continue;
      const canonical = [...moves].sort((a, b) => a.stepId.localeCompare(b.stepId) || a.missedDate.localeCompare(b.missedDate));
      const id = createHash('sha256').update(JSON.stringify(canonical)).digest('hex');
      if (source === result.selectedVerified && pass) recommendedCandidateId = id;
      if (seen.has(id)) continue;
      seen.add(id);
      const view = { id, source, moves: canonical, quality: candidate.quality, verification };
      if (unknown) provisional.push(view);
      else {
        const expiresAt = now().getTime() + 15 * 60_000;
        candidates.push({ ...view, expiresAt, applyToken: issue({
          userId, goalId, fingerprint: context.fingerprint, expiresAt, limits, assignments: candidate.assignments,
        }, options.secret()) });
      }
    }
    res.json({
      ...base, outcome: result.outcome === 'VERIFIED_FULL_RECOVERY' ? 'VERIFIED_WINDOW_RECOVERY' : result.outcome,
      candidates, provisional, recommendedCandidateId,
      diagnostics: Object.values(result.candidates).map(({ source, status, verdict, violationCodes, notEvaluated }) =>
        ({ source, status, verdict, violationCodes, notEvaluated })),
    });
  }));

  router.post('/apply', handle(async (req, res, goalId, userId) => {
    const { applyToken } = parse(applySchema, req.body);
    const applied = await withActiveGoal(goalId, userId, async tx => {
      const claims = open(applyToken, options.secret());
      if (claims.userId !== userId || claims.goalId !== goalId) throw new GoalLifecycleError(400, 'Invalid apply token');
      const currentTime = now();
      if (claims.expiresAt <= currentTime.getTime()) throw new GoalLifecycleError(409, 'Recovery plan expired');
      const context = await loadRecoveryContext(tx, userId, goalId, currentTime);
      if (claims.fingerprint !== context.fingerprint) throw new GoalLifecycleError(409, 'Recovery context changed');
      const { moves, verification } = recoveryPlanner(context, claims.limits).check(claims.assignments);
      if (verification.dateVerdict !== 'PASS' || verification.verifiedCoverage.covered !== context.eligible.length ||
          moves.length !== context.eligible.length || !moves.length) {
        throw new GoalLifecycleError(409, 'Recovery plan is no longer applicable');
      }
      await tx.goalRecoveryMove.createMany({
        data: moves.map(({ stepId, missedDate, recoveryDate }) => ({
          goalId, stepId, missedDate: utcMidnightFromCivil(missedDate)!, recoveryDate: utcMidnightFromCivil(recoveryDate)!,
        })),
      });
      return { moves, context: publicRecoveryContext(await loadRecoveryContext(tx, userId, goalId, currentTime)) };
    });
    res.status(201).json(applied);
  }));

  return router;
}
