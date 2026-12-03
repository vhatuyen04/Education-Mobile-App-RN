import { performance } from 'node:perf_hooks';
import type { RecoveryWorkloadScope } from '../goals/verifyRecoveryPlan.js';
import { LLM_MAX_OUTPUT_TOKENS, LLM_TEMPERATURE, type LlmClient, type LlmMessage } from './llm/llmClient.js';
import { runLlmRecovery } from './llm/llmRecoveryLoop.js';
import { parseRecoveryPlan, type ItemAssignment, type PlanFeasibility } from './llm/parseRecoveryPlan.js';
import { RECOVERY_SYSTEM_PROMPT } from './llm/recoveryPrompt.js';
import { createResearchService, type ResearchToolResult } from './mcp/service.js';

export const HYBRID_PROMPT_VERSION = 'tdk-hybrid-v1';
type ToolData = Extract<ResearchToolResult, { ok: true }>['data'];
type Context = Extract<ToolData, { candidateDates: unknown }>;
type Verification = Extract<ToolData, { dateVerdict: unknown }>;
type CaseArgs = { caseId: string; assignments?: ItemAssignment[] };
type Dispatch = (name: string, args: CaseArgs) => ResearchToolResult | Promise<ResearchToolResult>;
type Source = 'A' | 'B' | 'C';
type Coverage = { covered: number; required: number };
type Quality = { minRemainingMinutes: number | null; deadlineBufferDays: number | null };
type HybridCandidate = {
  source: Source;
  status: 'candidate' | 'no_candidate' | 'invalid_response' | 'provider_error' | 'tool_error' | 'skipped';
  reason: string | null;
  assignments: ItemAssignment[] | null;
  verdict: Verification['dateVerdict'] | null;
  violationCodes: string[];
  notEvaluated: string[];
  rawCoverage: Coverage;
  verifiedCoverage: Coverage;
  quality: Quality | null;
  feasibilityClaim: PlanFeasibility | null;
  latencyMs: number;
  apiCalls: number;
  inputTokens: number | null;
  outputTokens: number | null;
};

export function makeScorer(context: Pick<Context, 'required' | 'candidateDates' | 'deadline'> & {
  steps: Array<Pick<Context['steps'][number], 'stepId' | 'durationMinutes'>>;
}, workloadScope?: RecoveryWorkloadScope) {
  const minutesByStep = new Map(context.steps.map(step => [step.stepId, step.durationMinutes]));
  const minutesByItem = new Map(context.required.map(item => [item.itemId, minutesByStep.get(item.stepId) ?? null]));
  const horizon = context.candidateDates;
  const measurableLoad = !!horizon?.length && horizon.every(day => day.remainingMinutes != null) &&
    [...minutesByItem.values()].every(duration => duration != null);
  return (assignments: ItemAssignment[]): Quality => {
    let minRemainingMinutes: number | null = null;
    const touched = workloadScope === 'recovery_dates' ? new Set(assignments.map(item => item.recoveryDate)) : null;
    if (horizon && (touched ? touched.size > 0 : measurableLoad)) {
      const capacity = new Map(horizon.filter(day => !touched || touched.has(day.date)).map(day => [day.date, day.remainingMinutes]));
      for (const { itemId, recoveryDate } of assignments) {
        const remaining = capacity.get(recoveryDate);
        const duration = minutesByItem.get(itemId);
        if (remaining == null || duration == null) return { minRemainingMinutes: null, deadlineBufferDays: buffer(assignments) };
        capacity.set(recoveryDate, remaining - duration);
      }
      minRemainingMinutes = Math.min(...[...capacity.values()].map(minutes => minutes!));
    }
    return { minRemainingMinutes, deadlineBufferDays: buffer(assignments) };
  };

  function buffer(assignments: ItemAssignment[]) {
    const latest = assignments.reduce((max, assignment) => assignment.recoveryDate > max ? assignment.recoveryDate : max, '');
    return latest && context.deadline ? (Date.parse(context.deadline) - Date.parse(latest)) / 86_400_000 : null;
  }
}

function bestCandidate(candidates: HybridCandidate[]) {
  // Candidates arrive in A, B, C order. A metric is enabled for the whole comparison or omitted for everyone.
  const metrics = (['minRemainingMinutes', 'deadlineBufferDays'] as const)
    .filter(metric => candidates.every(candidate => candidate.quality?.[metric] != null));
  return candidates.reduce<HybridCandidate | null>((best, candidate) => {
    if (!best) return candidate;
    for (const metric of metrics) {
      const difference = candidate.quality![metric]! - best.quality![metric]!;
      if (difference) return difference > 0 ? candidate : best;
    }
    return best;
  }, null);
}

function isComplete(candidate: HybridCandidate) {
  return candidate.assignments?.length === candidate.rawCoverage.required &&
    candidate.rawCoverage.covered === candidate.rawCoverage.required;
}

function isVerified(candidate: HybridCandidate) {
  return candidate.verdict === 'PASS' && isComplete(candidate) &&
    candidate.verifiedCoverage.covered === candidate.verifiedCoverage.required;
}

export function createHybridPlanner(service = createResearchService()) {
  return async function runHybridRecovery(input: {
    caseId: string;
    client: LlmClient;
    dispatch?: Dispatch;
    formatContext?: (context: Context) => string;
    workloadScope?: RecoveryWorkloadScope;
  }) {
    const started = performance.now();
    const { caseId, client, dispatch = service.dispatch } = input;
    const task = service.getDirectTask(caseId);
    if (!task) throw new Error('Unknown research case.');
    const contextResult = await tool('get_recovery_context', { caseId });
    if (!contextResult || !('candidateDates' in contextResult)) throw new Error('Recovery context unavailable.');
    const context = contextResult;
    const { required, candidateDates, ...progress } = context;
    const score = makeScorer(context, input.workloadScope);
    const messages: LlmMessage[] = [
      { role: 'system', content: RECOVERY_SYSTEM_PROMPT },
      { role: 'user', content: input.formatContext?.(context) ??
        JSON.stringify({ caseId, ...progress, schedulingContext: { required, candidateDates } }) },
    ];
    const candidates = { A: blank('A'), B: blank('B'), C: blank('C') };

    const ruleStarted = performance.now();
    const ruleResult = await tool('generate_rule_recovery_plan', { caseId });
    const rule = ruleResult && 'outcome' in ruleResult ? ruleResult : null;
    const a = candidates.A;
    a.status = rule ? 'no_candidate' : 'tool_error';
    a.reason = rule?.outcome ?? 'rule_tool_unavailable';
    if (rule?.assignments && rule.verification) applyVerification(a, rule.assignments, rule.verification);
    a.latencyMs = performance.now() - ruleStarted;

    let proof = rule?.outcome === 'INFEASIBLE' ? rule.reasons.join(', ') : null;
    const stop = proof !== null ? 'proven_infeasible' : !required.length && isVerified(a) ? 'verified_empty_recovery' : null;
    if (stop) {
      candidates.B.reason = stop;
      candidates.C.reason = stop;
    } else {
      proof = await runDirect(candidates.B);
    }
    const originals = [candidates.A, candidates.B].filter(isVerified);
    const bestVerifiedOriginal = bestCandidate(originals)?.source ?? null;

    if (!stop) {
      if (proof !== null) candidates.C.reason = 'proven_infeasible';
      else if (!required.length && bestVerifiedOriginal) candidates.C.reason = 'verified_empty_recovery';
      else if (!candidates.A.assignments && !candidates.B.assignments) candidates.C.reason = 'no_original_candidate';
      else await consolidate(candidates.C);
    }

    const all = [candidates.A, candidates.B, candidates.C];
    const verified = all.filter(isVerified);
    const selected = bestCandidate(verified);
    const provisional = selected || proof !== null ? null : bestCandidate(all.filter(candidate =>
      candidate.verdict === 'UNKNOWN' && candidate.violationCodes.length === 0 && isComplete(candidate)
    ));
    const outcome = selected ? (required.length ? 'VERIFIED_FULL_RECOVERY' : 'NOT_REQUIRED')
      : proof !== null ? 'INFEASIBLE'
      : rule?.outcome === 'SEARCH_FAILED' ? 'SEARCH_FAILED'
      : rule?.outcome === 'INSUFFICIENT_INFORMATION' || provisional ? 'INSUFFICIENT_INFORMATION' : 'NO_VERIFIED_PLAN';
    const selectionReason = selected?.source === 'C'
      ? bestVerifiedOriginal ? 'consolidation_improved_quality' : 'consolidation_rescued_recovery'
      : selected ? 'verified_original_retained' : provisional ? 'provisional_only' : 'no_eligible_candidate';
    const apiCalls = candidates.B.apiCalls + candidates.C.apiCalls;
    const called = [candidates.B, candidates.C].filter(candidate => candidate.apiCalls > 0);
    return {
      caseId, promptVersion: HYBRID_PROMPT_VERSION, model: client.model, provider: client.provider,
      outcome, selectionReason, proof, ruleOutcome: rule?.outcome ?? null,
      ruleReasons: rule?.reasons ?? [], ruleSearchNodes: rule?.searchNodes ?? null,
      candidates, bestVerifiedOriginal, selectedVerified: selected?.source ?? null,
      provisional: provisional?.source ?? null, latencyMs: performance.now() - started, apiCalls,
      inputTokens: totalTokens(called, 'inputTokens'), outputTokens: totalTokens(called, 'outputTokens'),
    };

    function blank(source: Source): HybridCandidate {
      return {
        source, status: 'skipped', reason: null, assignments: null, verdict: null,
        violationCodes: [], notEvaluated: [],
        rawCoverage: { covered: 0, required: required.length }, verifiedCoverage: { covered: 0, required: required.length },
        quality: null, feasibilityClaim: null, latencyMs: 0, apiCalls: 0, inputTokens: null, outputTokens: null,
      };
    }

    async function tool(name: string, args: CaseArgs): Promise<ToolData | null> {
      try {
        const result = await dispatch(name, args);
        return result.ok ? result.data : null;
      } catch {
        return null;
      }
    }

    function applyVerification(candidate: HybridCandidate, assignments: ItemAssignment[], verification: Verification) {
      candidate.status = 'candidate';
      candidate.assignments = assignments;
      candidate.verdict = verification.dateVerdict;
      candidate.violationCodes = verification.violationCodes;
      candidate.notEvaluated = verification.notEvaluated;
      candidate.rawCoverage = verification.rawCoverage;
      candidate.verifiedCoverage = verification.verifiedCoverage;
      if (candidate.verdict !== 'FAIL' && isComplete(candidate)) candidate.quality = score(assignments);
    }

    async function verify(candidate: HybridCandidate, assignments: ItemAssignment[]) {
      candidate.assignments = assignments;
      try {
        const result = await dispatch('verify_recovery_plan', { caseId, assignments });
        if (result.ok && 'dateVerdict' in result.data) {
          applyVerification(candidate, assignments, result.data);
          return;
        }
        if (!result.ok && (result.error.code === 'INVALID_INPUT' || result.error.code === 'INVALID_ASSIGNMENTS')) {
          candidate.status = 'invalid_response';
          candidate.reason = 'invalid_recovery_assignments';
          return;
        }
      } catch {
        // Keep the unverified candidate record and allow verified originals to remain eligible.
      }
      candidate.status = 'tool_error';
      candidate.reason = 'candidate_verification_unavailable';
    }

    async function runDirect(candidate: HybridCandidate) {
      const start = performance.now();
      const countedClient = {
        provider: client.provider, model: client.model,
        complete(request: Parameters<LlmClient['complete']>[0]) {
          candidate.apiCalls++;
          return client.complete(request);
        },
      };
      const direct = await runLlmRecovery({ task: task!, client: countedClient, method: 'DIRECT_CONTEXT_LLM', initialMessages: messages });
      candidate.reason = direct.stopReason;
      candidate.feasibilityClaim = candidate.apiCalls ? direct.feasibility : null;
      candidate.inputTokens = direct.inputTokens;
      candidate.outputTokens = direct.outputTokens;
      const attempt = direct.attempts[0];
      candidate.status = !candidate.apiCalls ? 'skipped'
        : attempt?.providerError != null ? 'provider_error' : attempt?.parseErrors.length ? 'invalid_response' : 'no_candidate';
      if (attempt?.parsedPlan && attempt.rawResponse) {
        const parsed = parseRecoveryPlan(attempt.rawResponse);
        if (parsed.ok) await verify(candidate, parsed.assignments);
        else candidate.status = 'invalid_response';
      }
      candidate.latencyMs = performance.now() - start;
      return !candidate.apiCalls && direct.finalOutcome === 'INFEASIBLE' ? direct.stopReason : null;
    }

    async function consolidate(candidate: HybridCandidate) {
      const start = performance.now();
      const originalPlans = [candidates.A, candidates.B].map(({ source, assignments, verdict }) => ({ source, assignments, verdict }));
      try {
        candidate.apiCalls++;
        let completion;
        try {
          completion = await client.complete({
            messages: [...messages, {
              role: 'user',
              content: JSON.stringify({
                instruction: 'Consolidate the original candidates into one full recovery assignment. Correct invalid assignments. Keep the same scope and constraints. Return only the specified date assignment JSON.',
                originalPlans,
              }),
            }],
            temperature: LLM_TEMPERATURE, maxOutputTokens: LLM_MAX_OUTPUT_TOKENS, jsonObject: true,
          });
        } catch {
          candidate.status = 'provider_error';
          candidate.reason = 'provider_error';
          return;
        }
        candidate.inputTokens = completion.inputTokens;
        candidate.outputTokens = completion.outputTokens;
        const parsed = parseRecoveryPlan(completion.text);
        if (!parsed.ok) {
          candidate.status = 'invalid_response';
          candidate.reason = 'invalid_consolidation_response';
          return;
        }
        candidate.feasibilityClaim = parsed.feasibility;
        if (parsed.feasibility !== 'FEASIBLE' && !parsed.assignments.length) {
          candidate.status = 'no_candidate';
          candidate.reason = 'claim_without_assignments';
          return;
        }
        await verify(candidate, parsed.assignments);
      } finally {
        candidate.latencyMs = performance.now() - start;
      }
    }
  };
}

function totalTokens(candidates: HybridCandidate[], field: 'inputTokens' | 'outputTokens') {
  if (candidates.some(candidate => candidate[field] == null)) return null;
  return candidates.reduce((sum, candidate) => sum + (candidate[field] ?? 0), 0);
}
