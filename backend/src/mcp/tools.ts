import type { PrismaClient } from '@prisma/client';
import { z } from 'zod/v4';

import { GoalLifecycleError } from '../goals/goalCriticalSection.js';
import { loadRecoveryContext, occurrenceKey, publicRecoveryContext, resolveRecoveryScope, type RecoveryContext, type RecoveryMove } from '../goals/recoveryContext.js';
import { recoveryPlanner, verifyRecoveryMoves, type RecoveryLimits } from '../goals/recoveryPlanning.js';
import { searchPartialRecovery } from '../goals/partialRecovery.js';
import { recoveryMoveSchema, recoveryPlanRequestSchema } from '../routes/recovery.js';
import { RULE_SEARCH_NODE_LIMIT } from '../research/rulePlanner.js';
import { issuePreparedApplication, ProposalLimitError, storeRecoveryConfirmation } from './confirmations.js';
import { RECOVERY_CARD_URI } from './card.js';
import type { McpScope } from './tokens.js';
import { withPlannerSlot } from './plannerSlot.js';
import { getConfig } from '../utils/config.js';

const CONTEXT_BYTE_LIMIT = 256 * 1024;
const listInput = z.strictObject({
  limit: z.number().int().min(1).max(50).optional(),
  status: z.enum(['active', 'completed', 'failed', 'all']).optional(),
});
const goalInput = z.strictObject({ goalId: z.string().uuid() });
const movesInput = z.strictObject({ moves: z.array(recoveryMoveSchema).min(1).max(100) });

const errors = {
  UNKNOWN_TOOL: 'Unknown tool.',
  INVALID_INPUT: 'Invalid tool arguments.',
  NOT_FOUND: 'Not found.',
  INSUFFICIENT_SCOPE: 'This token cannot call that tool.',
  GOAL_BEYOND_HORIZON: 'Goal deadline exceeds the recovery planning horizon.',
  TOO_MANY_MISSES: 'The selection has more misses than the recovery limit.',
  CONTEXT_TOO_LARGE: 'Recovery context is too large.',
  PLANNER_BUSY: 'A recovery plan for this user is already running.',
  PROPOSAL_LIMIT: 'Too many recovery proposals are waiting for confirmation.',
  INTERNAL_ERROR: 'Tool failed.',
} as const;

function failure(code: keyof typeof errors) {
  return { ok: false as const, error: { code, message: errors[code] } };
}

type Access = { tokenId: string; userId: string; scopes: readonly McpScope[] };
type ToolResult = { ok: true; data: unknown } | ReturnType<typeof failure>;

function hasScope(access: Access, scope: McpScope) {
  return access.scopes.includes(scope);
}

function itemId(eligible: RecoveryContext['eligible'], move: { stepId: string; missedDate: string }) {
  const index = eligible.findIndex(item => item.stepId === move.stepId && item.missedDate === move.missedDate);
  return index === -1 ? null : 'R' + (index + 1);
}

export type RecoveryReport = {
  dateVerdict: 'PASS' | 'FAIL' | 'UNKNOWN';
  violationCodes: string[];
  notEvaluated: string[];
  requestedCount: number;
  verifiedRecoverableCount: number;
  remainingMissedCount: number;
  coversRequestedScope: boolean;
  fullRecovery: boolean;
  recoveryKind: 'full' | 'selective' | 'partial' | 'unknown' | 'rejected';
  moves: Array<RecoveryMove & { itemId: string | null }>;
};

export function reportRecovery(
  eligibleCount: number,
  requestedCount: number,
  moves: RecoveryMove[],
  dateVerdict: 'PASS' | 'FAIL' | 'UNKNOWN',
  violationCodes: string[],
  notEvaluated: string[],
  eligible: RecoveryContext['eligible'],
): RecoveryReport {
  const verifiedRecoverableCount = dateVerdict === 'PASS' ? moves.length : 0;
  const remainingMissedCount = Math.max(0, eligibleCount - verifiedRecoverableCount);
  const coversRequestedScope = dateVerdict === 'PASS' && requestedCount > 0 && verifiedRecoverableCount === requestedCount;
  const fullRecovery = dateVerdict === 'PASS' && eligibleCount > 0 && verifiedRecoverableCount === eligibleCount && remainingMissedCount === 0;
  const recoveryKind = dateVerdict === 'UNKNOWN' ? 'unknown'
    : dateVerdict === 'FAIL' ? 'rejected'
    : fullRecovery ? 'full'
    : coversRequestedScope ? 'selective'
    : verifiedRecoverableCount > 0 ? 'partial'
    : 'rejected';
  return {
    dateVerdict, violationCodes, notEvaluated, requestedCount, verifiedRecoverableCount, remainingMissedCount,
    coversRequestedScope, fullRecovery, recoveryKind,
    moves: moves.map(move => ({ ...move, itemId: itemId(eligible, move) })),
  };
}

export function inspectProposedMoves(context: RecoveryContext, requested: RecoveryContext['eligible'], moves: RecoveryMove[]) {
  const stepIds = new Set(context.snapshot.steps.map(step => step.id));
  const eligibleKeys = new Set(context.eligible.map(item => occurrenceKey(item.stepId, item.missedDate)));
  const selectedKeys = new Set(requested.map(item => occurrenceKey(item.stepId, item.missedDate)));
  const seen = new Set<string>();
  const violationCodes: string[] = [];
  for (const move of moves) {
    const key = occurrenceKey(move.stepId, move.missedDate);
    if (seen.has(key)) violationCodes.push('DUPLICATE_OCCURRENCE');
    seen.add(key);
    if (!stepIds.has(move.stepId)) violationCodes.push('FOREIGN_OCCURRENCE');
    else if (!eligibleKeys.has(key)) violationCodes.push('INELIGIBLE_OCCURRENCE');
    else if (!selectedKeys.has(key)) violationCodes.push('OUT_OF_SELECTION');
  }
  return [...new Set(violationCodes)];
}

export function verifyOwnedMoves(context: RecoveryContext, limits: RecoveryLimits, requested: RecoveryContext['eligible'], moves: RecoveryMove[]) {
  const rejected = inspectProposedMoves(context, requested, moves);
  if (rejected.length || !moves.length) {
    return reportRecovery(context.eligible.length, requested.length, [], 'FAIL', rejected.length ? rejected : ['INVALID_MOVES'], [], context.eligible);
  }
  const checked = verifyRecoveryMoves(context, limits, requested, moves, 'recovery_dates');
  if (!checked) {
    return reportRecovery(context.eligible.length, requested.length, [], 'FAIL', ['INVALID_MOVES'], [], context.eligible);
  }
  return reportRecovery(
    context.eligible.length, requested.length, checked.moves, checked.verification.dateVerdict,
    checked.verification.violationCodes, checked.verification.notEvaluated, context.eligible,
  );
}

function limitsOf(value: { availability?: RecoveryLimits['availability']; dailyWorkloadLimitMinutes?: number | null; unrestrictedWorkload?: true }): RecoveryLimits {
  return {
    ...(value.availability !== undefined && { availability: value.availability }),
    ...(value.dailyWorkloadLimitMinutes !== undefined && { dailyWorkloadLimitMinutes: value.dailyWorkloadLimitMinutes }),
    ...(value.unrestrictedWorkload && { unrestrictedWorkload: true }),
  };
}

async function ownedContext(db: PrismaClient, userId: string, goalId: string, now: Date) {
  return db.$transaction(tx => loadRecoveryContext(tx, userId, goalId, now), { isolationLevel: 'RepeatableRead' });
}

function requiredItems(context: RecoveryContext) {
  return context.eligible.map((item, index) => ({ itemId: 'R' + (index + 1), ...item }));
}

function objectSchema(schema: z.ZodType, extra?: { properties: Record<string, unknown>; required: string[] }) {
  const generated = z.toJSONSchema(schema) as { properties?: Record<string, unknown>; required?: string[] };
  return {
    ...generated,
    type: 'object' as const,
    properties: { ...(extra?.properties ?? {}), ...(generated.properties ?? {}) },
    required: [...(extra?.required ?? []), ...(generated.required ?? [])],
  };
}

const goalProperty = { goalId: { type: 'string', format: 'uuid', description: 'Owned goal id.' } };
const movesProperty = {
  moves: {
    type: 'array',
    maxItems: 100,
    minItems: 1,
    description: 'Proposed occurrence moves. Each move is verified independently and is not applied.',
    items: { type: 'object', additionalProperties: false, required: ['stepId', 'missedDate', 'recoveryDate'], properties: {
      stepId: { type: 'string' }, missedDate: { type: 'string' }, recoveryDate: { type: 'string' },
    } },
  },
};

const toolDefinitions = [
  {
    name: 'list_goals',
    description: 'List goals owned by the authenticated user. This does not change any goal.',
    inputSchema: objectSchema(listInput),
    annotations: { readOnlyHint: true },
  },
  {
    name: 'get_recovery_context',
    description: 'Read recovery context for one owned goal. This does not change the goal or issue an apply token.',
    inputSchema: objectSchema(goalInput),
    annotations: { readOnlyHint: true },
  },
  {
    name: 'generate_rule_recovery_plan',
    description: 'Compute a read-only rule recovery plan under version 3 recovery-date workload limits. A partial plan is not full recovery. Nothing is saved.',
    inputSchema: objectSchema(recoveryPlanRequestSchema, { properties: goalProperty, required: ['goalId'] }),
    annotations: { readOnlyHint: true },
  },
  {
    name: 'verify_recovery_plan',
    description: 'Independently verify a proposed recovery plan for an owned goal. UNKNOWN stays distinct from FAIL. Nothing is saved.',
    inputSchema: objectSchema(recoveryPlanRequestSchema, { properties: { ...goalProperty, ...movesProperty }, required: ['goalId', 'moves'] }),
    annotations: { readOnlyHint: true },
  },
  {
    name: 'prepare_recovery_application',
    description: 'Prepare a verified recovery proposal for the owner to confirm in SmartGoal. This does not change the goal, and it does not issue an apply token.',
    inputSchema: objectSchema(recoveryPlanRequestSchema, { properties: { ...goalProperty, ...movesProperty }, required: ['goalId', 'moves'] }),
    annotations: { readOnlyHint: false },
    _meta: { ui: { resourceUri: RECOVERY_CARD_URI } },
  },
];

function parsePlan(input: unknown) {
  if (!input || typeof input !== 'object' || Array.isArray(input) || !('goalId' in input)) return null;
  const { goalId, ...rest } = input;
  const id = goalInput.shape.goalId.safeParse(goalId);
  const limits = recoveryPlanRequestSchema.safeParse(rest);
  if (!id.success || !limits.success) return null;
  return { goalId: id.data, ...limits.data };
}

export function createProductTools(db: PrismaClient, now: () => Date) {
  async function dispatch(access: Access, name: string, input: unknown, confirmOrigin = 'http://127.0.0.1:' + getConfig().port): Promise<ToolResult> {
    try {
      if (name === 'list_goals') {
        if (!hasScope(access, 'goals:read')) return failure('INSUFFICIENT_SCOPE');
        const parsed = listInput.safeParse(input ?? {});
        if (!parsed.success) return failure('INVALID_INPUT');
        const status = parsed.data.status ?? 'active';
        const goals = await db.goal.findMany({
          where: {
            userId: access.userId,
            deletedAt: null,
            ...(status === 'active' ? { completed: false, failedAt: null } : {}),
            ...(status === 'completed' ? { completed: true } : {}),
            ...(status === 'failed' ? { failedAt: { not: null } } : {}),
          },
          orderBy: { updatedAt: 'desc' },
          take: parsed.data.limit ?? 20,
          select: { id: true, title: true, dueAt: true, completed: true, failedAt: true, failedReason: true },
        });
        return { ok: true, data: { goals } };
      }

      if (name === 'get_recovery_context') {
        if (!hasScope(access, 'goals:read')) return failure('INSUFFICIENT_SCOPE');
        const parsed = goalInput.safeParse(input ?? {});
        if (!parsed.success) return failure('INVALID_INPUT');
        const context = await ownedContext(db, access.userId, parsed.data.goalId, now());
        const data = { ...publicRecoveryContext(context), required: requiredItems(context) };
        if (Buffer.byteLength(JSON.stringify(data)) > CONTEXT_BYTE_LIMIT) return failure('CONTEXT_TOO_LARGE');
        return { ok: true, data };
      }

      if (name === 'generate_rule_recovery_plan') {
        if (!hasScope(access, 'recovery:compute')) return failure('INSUFFICIENT_SCOPE');
        const parsed = parsePlan(input ?? {});
        if (!parsed) return failure('INVALID_INPUT');
        const context = await ownedContext(db, access.userId, parsed.goalId, now());
        if (context.snapshot.goal.deadline && context.snapshot.window.truncatedFuture) return failure('GOAL_BEYOND_HORIZON');
        const selected = resolveRecoveryScope(context, parsed.selectedStepIds);
        const limits = limitsOf(parsed);
        if (!selected.length) {
          return { ok: true, data: {
            outcome: 'NO_ELIGIBLE_MISSES', fullRecovery: false, requestedCount: 0, verifiedRecoverableCount: 0,
            remainingMissedCount: context.eligible.length, candidates: [],
          } };
        }
        const planned = await withPlannerSlot(access.userId, async () => {
          const planner = recoveryPlanner(context, limits, selected);
          const probed = planner.probe(RULE_SEARCH_NODE_LIMIT);
          const base = {
            ruleOutcome: probed.outcome, ruleReasons: probed.reasons, searchNodes: probed.searchNodes,
            requestedCount: selected.length,
          };
          if (probed.verified) {
            const report = verifyOwnedMoves(context, limits, selected, probed.verified.moves);
            if (report.dateVerdict === 'UNKNOWN') {
              return {
                ...base, outcome: 'UNKNOWN', fullRecovery: false, verifiedRecoverableCount: 0,
                remainingMissedCount: context.eligible.length, candidates: [report],
              };
            }
            if (report.dateVerdict === 'PASS' && report.coversRequestedScope) {
              return {
                ...base, outcome: report.fullRecovery ? 'VERIFIED_FULL_RECOVERY' : 'VERIFIED_SELECTIVE_RECOVERY',
                fullRecovery: report.fullRecovery, verifiedRecoverableCount: report.verifiedRecoverableCount,
                remainingMissedCount: report.remainingMissedCount, candidates: [report],
              };
            }
          }
          if (probed.outcome === 'INFEASIBLE') {
            const partial = searchPartialRecovery(context, limits, selected, planner.dateShortfalls);
            const candidates = partial.candidates.flatMap(candidate => {
              const report = verifyOwnedMoves(context, limits, selected, candidate.moves);
              return report.dateVerdict === 'PASS' && !report.fullRecovery ? [report] : [];
            });
            const verifiedRecoverableCount = candidates[0]?.verifiedRecoverableCount ?? 0;
            return {
              ...base,
              outcome: candidates.length ? 'VERIFIED_PARTIAL_RECOVERY' : partial.provenZero ? 'INFEASIBLE' : 'SEARCH_FAILED',
              fullRecovery: false,
              verifiedRecoverableCount,
              remainingMissedCount: context.eligible.length - verifiedRecoverableCount,
              candidates,
              partialSearch: { probes: partial.probes, searchNodes: partial.searchNodes, budgetReached: partial.budgetReached },
            };
          }
          return {
            ...base, outcome: probed.outcome, fullRecovery: false, verifiedRecoverableCount: 0, candidates: [],
          };
        });
        if (!planned) return failure('PLANNER_BUSY');
        return { ok: true, data: planned };
      }

      if (name === 'verify_recovery_plan') {
        if (!hasScope(access, 'recovery:compute')) return failure('INSUFFICIENT_SCOPE');
        if (!input || typeof input !== 'object' || Array.isArray(input)) return failure('INVALID_INPUT');
        const id = goalInput.safeParse({ goalId: (input as { goalId?: unknown }).goalId });
        const proposed = movesInput.safeParse({ moves: (input as { moves?: unknown }).moves });
        const { goalId: _goalId, moves: _moves, ...rest } = input as Record<string, unknown>;
        const limitsParsed = recoveryPlanRequestSchema.safeParse(rest);
        if (!id.success || !proposed.success || !limitsParsed.success) return failure('INVALID_INPUT');
        const context = await ownedContext(db, access.userId, id.data.goalId, now());
        const selected = resolveRecoveryScope(context, limitsParsed.data.selectedStepIds);
        const report = verifyOwnedMoves(context, limitsOf(limitsParsed.data), selected, proposed.data.moves);
        return { ok: true, data: { ...report, outcome: report.dateVerdict, fullRecovery: report.fullRecovery } };
      }

      if (name === 'prepare_recovery_application') {
        if (!hasScope(access, 'recovery:write')) return failure('INSUFFICIENT_SCOPE');
        if (!input || typeof input !== 'object' || Array.isArray(input)) return failure('INVALID_INPUT');
        const id = goalInput.safeParse({ goalId: (input as { goalId?: unknown }).goalId });
        const proposed = movesInput.safeParse({ moves: (input as { moves?: unknown }).moves });
        const { goalId: _goalId, moves: _moves, ...rest } = input as Record<string, unknown>;
        const limitsParsed = recoveryPlanRequestSchema.safeParse(rest);
        if (!id.success || !proposed.success || !limitsParsed.success) return failure('INVALID_INPUT');
        const context = await ownedContext(db, access.userId, id.data.goalId, now());
        const selected = resolveRecoveryScope(context, limitsParsed.data.selectedStepIds);
        const report = verifyOwnedMoves(context, limitsOf(limitsParsed.data), selected, proposed.data.moves);
        if (report.dateVerdict !== 'PASS') {
          return { ok: true, data: { ...report, outcome: report.dateVerdict, prepared: false, fullRecovery: false } };
        }
        const prepared = issuePreparedApplication({
          userId: access.userId,
          goalId: id.data.goalId,
          fingerprint: context.fingerprint,
          selected,
          ...(limitsParsed.data.selectedStepIds ? { selectedStepIds: limitsParsed.data.selectedStepIds } : {}),
          limits: limitsOf(limitsParsed.data),
          moves: report.moves.map(({ stepId, missedDate, recoveryDate }) => ({ stepId, missedDate, recoveryDate })),
          secret: getConfig().jwtAccessSecret,
          now: now(),
        });
        const stored = await storeRecoveryConfirmation({
          db, userId: access.userId, goalId: id.data.goalId, authId: access.tokenId,
          applicationToken: prepared.applicationToken, now: now(),
        });
        return { ok: true, data: {
          prepared: true,
          confirmationId: stored.id,
          confirmUrl: confirmOrigin + '/recovery-confirmations/' + stored.id,
          expiresAt: stored.expiresAt,
          outcome: report.fullRecovery ? 'VERIFIED_FULL_RECOVERY' : 'VERIFIED_PARTIAL_RECOVERY',
          fullRecovery: report.fullRecovery,
          requestedCount: report.requestedCount,
          verifiedRecoverableCount: report.verifiedRecoverableCount,
          remainingMissedCount: report.remainingMissedCount,
          moves: report.moves.map(({ stepId, missedDate, recoveryDate }) => ({ stepId, missedDate, recoveryDate })),
        } };
      }

      return failure('UNKNOWN_TOOL');
    } catch (error) {
      if (error instanceof ProposalLimitError) return failure('PROPOSAL_LIMIT');
      if (error instanceof GoalLifecycleError) {
        if (error.status === 404) return failure('NOT_FOUND');
        if (error.message.includes('at most')) return failure('TOO_MANY_MISSES');
        return failure('INVALID_INPUT');
      }
      return failure('INTERNAL_ERROR');
    }
  }

  return { toolDefinitions, dispatch };
}
