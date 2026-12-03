import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import type { Prisma, PrismaClient } from '@prisma/client';
import { Router, type Request, type Response } from 'express';
import { z } from 'zod/v4';
import { GoalLifecycleError, withLockedGoal } from '../goals/goalCriticalSection.js';
import { loadRecoveryContext, occurrenceKey, publicRecoveryContext, RECOVERY_ITEM_LIMIT, resolveRecoveryScope } from '../goals/recoveryContext.js';
import { recoveryPlanner, verifyRecoveryMoves } from '../goals/recoveryPlanning.js';
import { canonicalMoves, searchPartialRecovery } from '../goals/partialRecovery.js';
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
const limitFields = {
  availability: availability.nullish(), dailyWorkloadLimitMinutes: minutes.nullish(),
  unrestrictedWorkload: z.literal(true).optional(),
};
const consistentLimits = (value: { unrestrictedWorkload?: true; availability?: unknown; dailyWorkloadLimitMinutes?: number | null }) =>
  !value.unrestrictedWorkload || (value.availability === null && value.dailyWorkloadLimitMinutes == null);
const limitsSchema = z.strictObject(limitFields).refine(consistentLimits);
const selectedSteps = z.array(z.string().trim().min(1).max(128)).min(1)
  .refine(ids => new Set(ids).size === ids.length);
const plansSchema = z.strictObject({ ...limitFields, selectedStepIds: selectedSteps.optional() }).refine(consistentLimits);
const assignment = z.strictObject({ itemId: z.string().regex(/^R(?:[1-9][0-9]?|100)$/), recoveryDate: civilDate });
const commonClaims = {
  userId: z.string(), goalId: z.string(), fingerprint: z.string().regex(/^[a-f0-9]{64}$/),
  expiresAt: z.number().int(), limits: limitsSchema,
  selectedStepIds: selectedSteps.max(RECOVERY_ITEM_LIMIT).optional(),
};
const move = z.strictObject({ stepId: z.string().min(1).max(128), missedDate: civilDate, recoveryDate: civilDate });
const scopedClaims = z.strictObject({
  ...commonClaims, version: z.union([z.literal(2), z.literal(3)]), requestedScopeHash: z.string().regex(/^[a-f0-9]{64}$/),
  moves: z.array(move).min(1).max(RECOVERY_ITEM_LIMIT),
});
const claimsSchema = z.union([scopedClaims, z.strictObject({
  ...commonClaims, assignments: z.array(assignment).min(1).max(RECOVERY_ITEM_LIMIT),
})]);
// A 100-item token can also carry 100 selected step IDs and 366 unavailable dates.
const applySchema = z.strictObject({ applyToken: z.string().max(48_000).regex(/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/) });
type Claims = z.infer<typeof claimsSchema>;

export { limitsSchema as recoveryLimitsSchema, plansSchema as recoveryPlanRequestSchema, move as recoveryMoveSchema };

export function recoveryScopeHash(scope: Array<{ stepId: string; missedDate: string }>) {
  return createHash('sha256').update(JSON.stringify(scope.map(item => occurrenceKey(item.stepId, item.missedDate)).sort())).digest('hex');
}

function scopeHash(scope: Array<{ stepId: string; missedDate: string }>) {
  return recoveryScopeHash(scope);
}

function parse<T>(schema: z.ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value);
  if (!result.success) throw new GoalLifecycleError(400, 'Invalid recovery input');
  return result.data;
}

function mac(payload: string, secret: string) {
  return createHmac('sha256', secret).update('smartgoal:recovery-apply:v1\0').update(payload).digest();
}

export const RECOVERY_APPLICATION_TTL_MS = 15 * 60_000;

export function issueRecoveryApplication(claims: Claims, secret: string) {
  const payload = Buffer.from(JSON.stringify(claims)).toString('base64url');
  return payload + '.' + mac(payload, secret).toString('base64url');
}

function issue(claims: Claims, secret: string) {
  return issueRecoveryApplication(claims, secret);
}

export function openRecoveryApplication(token: string, secret: string) {
  const [payload, signature] = token.split('.');
  if (!payload || !signature || token.split('.').length !== 2) throw new GoalLifecycleError(400, 'Invalid apply token');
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

function open(token: string, secret: string) {
  return openRecoveryApplication(token, secret);
}

export async function commitRecoveryApplication(input: {
  tx: Prisma.TransactionClient;
  userId: string;
  goalId: string;
  applicationToken: string;
  secret: string;
  now: Date;
  lockOwnedGoal: (tx: Prisma.TransactionClient, goalId: string, userId: string) =>
    Promise<{ completed: boolean; failedAt: Date | null; deletedAt: Date | null } | null>;
}) {
  const claims = open(input.applicationToken, input.secret);
  if (claims.userId !== input.userId || claims.goalId !== input.goalId) throw new GoalLifecycleError(400, 'Invalid apply token');
  if (claims.expiresAt <= input.now.getTime()) throw new GoalLifecycleError(409, 'Recovery plan expired');
  return withLockedGoal(async () => {
    const owned = await input.lockOwnedGoal(input.tx, input.goalId, input.userId);
    return owned && !owned.deletedAt ? owned : null;
  }, async () => {
    const context = await loadRecoveryContext(input.tx, input.userId, input.goalId, input.now);
    if (claims.fingerprint !== context.fingerprint) throw new GoalLifecycleError(409, 'Recovery context changed');
    const selected = resolveRecoveryScope(context, claims.selectedStepIds);
    if ('version' in claims && claims.requestedScopeHash !== scopeHash(selected)) {
      throw new GoalLifecycleError(409, 'Recovery scope changed');
    }
    const checked = 'version' in claims
      ? verifyRecoveryMoves(context, claims.limits, selected, claims.moves, claims.version === 3 ? 'recovery_dates' : 'all_dates')
      : recoveryPlanner(context, claims.limits, selected, 'all_dates').check(claims.assignments);
    const expected = 'version' in claims ? claims.moves.length : selected.length;
    if (!checked || checked.verification.dateVerdict !== 'PASS' || checked.verification.verifiedCoverage.covered !== expected ||
        checked.moves.length !== expected || !expected) {
      throw new GoalLifecycleError(409, 'Recovery plan is no longer applicable');
    }
    const moves = canonicalMoves(checked.moves);
    await input.tx.goalRecoveryMove.createMany({
      data: moves.map(({ stepId, missedDate, recoveryDate }) => ({
        goalId: input.goalId, stepId, missedDate: utcMidnightFromCivil(missedDate)!, recoveryDate: utcMidnightFromCivil(recoveryDate)!,
      })),
    });
    return { moves, context: publicRecoveryContext(await loadRecoveryContext(input.tx, input.userId, input.goalId, input.now)) };
  });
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
    const { selectedStepIds, ...limits } = parse(plansSchema, req.body ?? {});
    const context = await withActiveGoal(goalId, userId, tx => loadRecoveryContext(tx, userId, goalId, now()));
    const selected = resolveRecoveryScope(context, selectedStepIds);
    if (context.snapshot.goal.deadline && context.snapshot.window.truncatedFuture) {
      throw new GoalLifecycleError(409, 'Goal deadline exceeds the recovery planning horizon');
    }
    const base = { ...publicRecoveryContext(context), limits, selected };
    if (!selected.length) {
      res.json({ ...base, outcome: 'NO_ELIGIBLE_MISSES', candidates: [], provisional: [], recommendedCandidateId: null });
      return;
    }
    const planner = recoveryPlanner(context, limits, selected);
    const result = await planner.generate((options.model ?? recoveryModel)());
    const diagnostics = Object.values(result.candidates).map(({ source, status, reason, verdict, violationCodes, notEvaluated }) =>
      ({ source, status, reason, verdict, violationCodes, notEvaluated }));
    const fullDiagnostics = {
      ruleReasons: result.ruleReasons,
      ...(planner.dateShortfalls.length > 0 && { dateShortfalls: planner.dateShortfalls }),
      diagnostics,
    };
    const requestedScopeHash = scopeHash(selected);
    function withApplyToken<T extends { moves: z.infer<typeof move>[] }>(candidate: T) {
      const expiresAt = now().getTime() + 15 * 60_000;
      return { ...candidate, expiresAt, applyToken: issue({
        version: 3, userId, goalId, fingerprint: context.fingerprint, expiresAt, limits, selectedStepIds,
        requestedScopeHash, moves: candidate.moves,
      }, options.secret()) };
    }

    if (result.outcome === 'INFEASIBLE') {
      const partial = searchPartialRecovery(context, limits, selected, planner.dateShortfalls);
      // For a one-item request, the full proof already rules out every nonempty subset.
      const provenZero = selected.length === 1 || partial.provenZero;
      const candidates = partial.candidates.map(candidate => withApplyToken({
        ...candidate, source: 'A' as const, id: createHash('sha256').update(JSON.stringify(candidate.moves)).digest('hex'),
      }));
      res.json({
        ...base, ...fullDiagnostics,
        outcome: candidates.length ? 'VERIFIED_PARTIAL_WINDOW_RECOVERY' : provenZero ? 'INFEASIBLE' : 'SEARCH_FAILED',
        fullRecoveryInfeasible: true, candidates, provisional: [], recommendedCandidateId: candidates[0]?.id ?? null,
        partialSearch: { probes: partial.probes, searchNodes: partial.searchNodes, budgetReached: partial.budgetReached, excluded: partial.excluded },
      });
      return;
    }
    const seen = new Set<string>();
    const candidates = [];
    const provisional = [];
    let recommendedCandidateId: string | null = null;
    for (const source of ['A', 'B', 'C'] as const) {
      const candidate = result.candidates[source];
      if (!candidate.assignments || candidate.assignments.length !== selected.length) continue;
      const { moves, verification } = planner.check(candidate.assignments);
      const full = verification.rawCoverage.covered === selected.length;
      const pass = verification.dateVerdict === 'PASS' && verification.verifiedCoverage.covered === selected.length;
      const unknown = verification.dateVerdict === 'UNKNOWN' && full && !verification.violationCodes.length;
      if (!pass && !unknown) continue;
      const canonical = canonicalMoves(moves);
      const id = createHash('sha256').update(JSON.stringify(canonical)).digest('hex');
      if (source === result.selectedVerified && pass) recommendedCandidateId = id;
      if (seen.has(id)) continue;
      seen.add(id);
      const view = { id, source, moves: canonical, quality: candidate.quality, verification };
      if (unknown) provisional.push(view);
      else candidates.push(withApplyToken(view));
    }
    res.json({
      ...base, outcome: result.outcome === 'VERIFIED_FULL_RECOVERY' ? 'VERIFIED_WINDOW_RECOVERY' : result.outcome,
      ...fullDiagnostics, candidates, provisional, recommendedCandidateId,
    });
  }));

  router.post('/apply', handle(async (req, res, goalId, userId) => {
    const { applyToken } = parse(applySchema, req.body);
    const applied = await options.db.$transaction(tx => commitRecoveryApplication({
      tx, userId, goalId, applicationToken: applyToken, secret: options.secret(), now: now(), lockOwnedGoal: options.lockOwnedGoal,
    }));
    res.status(201).json(applied);
  }));

  return router;
}
