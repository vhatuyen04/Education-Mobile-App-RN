import assert from 'node:assert/strict';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';

import { createHybridPlanner } from '../src/research/hybridRecovery.js';
import type { LlmCompletionRequest } from '../src/research/llm/llmClient.js';
import { runLlmRecovery } from '../src/research/llm/llmRecoveryLoop.js';
import { mergeRecoveryAssignments } from '../src/research/llm/mergeRecoveryAssignments.js';
import { mapRecoveryItems } from '../src/research/llm/parseRecoveryPlan.js';
import { buildInitialMessages } from '../src/research/llm/recoveryPrompt.js';
import { createResearchService, type ResearchToolResult } from '../src/research/mcp/service.js';

const service = createResearchService();
const run = createHybridPlanner(service);
const caseId = 'C01';
const response = (dates: string[], feasibility = 'FEASIBLE') => JSON.stringify({
  feasibility, assignments: dates.map((date, index) => ({ itemId: 'R' + (index + 1), recoveryDate: '2026-11-' + date })),
});
const early = response(['21', '22']);
const late = response(['26', '27']);
const noPlan = response([], 'INFEASIBLE');

function model(...replies: Array<string | Error>) {
  const calls: LlmCompletionRequest[] = [];
  return {
    calls, provider: 'offline', model: 'mock',
    async complete(request: LlmCompletionRequest) {
      const reply = replies[calls.length];
      calls.push(request);
      if (reply instanceof Error) throw reply;
      assert.equal(typeof reply, 'string', 'Unexpected inference call');
      return { text: reply, inputTokens: 10, outputTokens: 5, estimatedCostUsd: null };
    },
  };
}

test('Hybrid chooses improved workload balance before deadline buffer and preserves the original record', async () => {
  const client = model(response(['21', '21']), response(['21', '22']));
  const result = await run({ caseId: 'C18', client });
  assert.equal(result.outcome, 'VERIFIED_FULL_RECOVERY');
  assert.equal(result.bestVerifiedOriginal, 'A');
  assert.equal(result.selectedVerified, 'C');
  assert.equal(result.provisional, null);
  assert.equal(result.selectionReason, 'consolidation_improved_quality');
  assert.deepEqual(result.candidates.A.quality, { minRemainingMinutes: 0, deadlineBufferDays: 1 });
  assert.deepEqual(result.candidates.C.quality, { minRemainingMinutes: 20, deadlineBufferDays: 0 });
  assert.equal(result.apiCalls, 2);
  assert.equal(result.inputTokens, 20);
  assert.equal(result.outputTokens, 10);
  assert.deepEqual(client.calls[0].messages, client.calls[1].messages.slice(0, 2));
  assert.doesNotMatch(JSON.stringify(client.calls), /expectedFeasibility|referenceSolutions|limit-50-shared-day|Learn Java/i);
});

test('Hybrid uses deadline buffer on equal workload and retains A on an exact tie', async () => {
  const result = await run({ caseId, client: model(early, late) });
  assert.equal(result.bestVerifiedOriginal, 'A');
  assert.equal(result.selectedVerified, 'A');
  assert.equal(result.candidates.B.verdict, 'PASS');
  assert.equal(result.candidates.C.verdict, 'PASS');
  assert.equal(result.candidates.A.quality?.minRemainingMinutes, result.candidates.C.quality?.minRemainingMinutes);
  assert.ok(result.candidates.A.quality!.deadlineBufferDays! > result.candidates.C.quality!.deadlineBufferDays!);

  const tied = await run({ caseId, client: model(early, early) });
  assert.equal(tied.selectedVerified, 'A');
});

test('Hybrid retains a verified original after malformed, invalid, failed, or infeasible-claim consolidation', async () => {
  const invalidItem = JSON.stringify({ feasibility: 'FEASIBLE', assignments: [{ itemId: 'R48', recoveryDate: '2026-11-21' }] });
  for (const [reply, status] of [
    ['bad JSON', 'invalid_response'], [invalidItem, 'invalid_response'],
    [new Error('provider failed'), 'provider_error'], [noPlan, 'no_candidate'],
  ] as const) {
    const result = await run({ caseId, client: model(late, reply) });
    assert.equal(result.selectedVerified, 'A');
    assert.equal(result.candidates.C.status, status);
    assert.equal(result.candidates.C.apiCalls, 1);
    assert.equal(result.apiCalls, 2);
    if (reply instanceof Error) assert.equal(result.inputTokens, null);
  }
  const bFailure = await run({ caseId, client: model(new Error('provider failed'), early) });
  assert.equal(bFailure.candidates.B.status, 'provider_error');
  assert.equal(bFailure.apiCalls, 2);
  assert.equal(bFailure.selectedVerified, 'A');
});

test('Hybrid records a consolidation rescue and gives verified B priority on a B/C tie', async () => {
  const dispatch: NonNullable<Parameters<typeof run>[0]['dispatch']> = (name, args) =>
    name === 'generate_rule_recovery_plan'
      ? { ok: false, error: { code: 'INTERNAL_ERROR', message: 'Research tool failed.' } }
      : service.dispatch(name, args);
  const rescue = await run({ caseId, client: model(response(['21']), early), dispatch });
  assert.equal(rescue.bestVerifiedOriginal, null);
  assert.equal(rescue.candidates.B.verdict, 'FAIL');
  assert.deepEqual(rescue.candidates.B.rawCoverage, { covered: 1, required: 2 });
  assert.deepEqual(rescue.candidates.B.verifiedCoverage, { covered: 0, required: 2 });
  assert.equal(rescue.selectedVerified, 'C');
  assert.equal(rescue.selectionReason, 'consolidation_rescued_recovery');

  const tied = await run({ caseId, client: model(early, early), dispatch });
  assert.equal(tied.bestVerifiedOriginal, 'B');
  assert.equal(tied.selectedVerified, 'B');
});

test('complete violation-free UNKNOWN stays provisional with zero verified coverage', async () => {
  const result = await run({ caseId: 'C29', client: model(early, early) });
  assert.equal(result.outcome, 'INSUFFICIENT_INFORMATION');
  assert.equal(result.provisional, 'B');
  assert.equal(result.selectedVerified, null);
  assert.equal(result.bestVerifiedOriginal, null);
  assert.equal(result.selectionReason, 'provisional_only');
  assert.equal(result.candidates.B.verdict, 'UNKNOWN');
  assert.deepEqual(result.candidates.B.violationCodes, []);
  assert.ok(result.candidates.B.notEvaluated.includes('WORKLOAD'));
  assert.deepEqual(result.candidates.B.rawCoverage, { covered: 2, required: 2 });
  assert.deepEqual(result.candidates.B.verifiedCoverage, { covered: 0, required: 2 });
  assert.equal(result.candidates.B.quality?.minRemainingMinutes, null);

  const task = service.getDirectTask('C29')!;
  const mapped = mapRecoveryItems(task.requiredRecovery, result.candidates.B.assignments!);
  assert.ok(mapped.ok);
  const merged = mergeRecoveryAssignments({ ...task, goalId: task.snapshot.goal.id, assignments: mapped.assignments });
  assert.ok(merged.ok);
  const done = task.snapshot.occurrences.filter(occurrence => occurrence.status === 'DONE');
  assert.ok(done.length);
  assert.ok(done.every(occurrence => merged.plan.activities.some(activity =>
    activity.stepId === occurrence.stepId && activity.date === occurrence.date)));
  assert.equal(merged.plan.activities.find(activity => activity.date === '2026-11-21')?.durationMinutes, 30);
  assert.equal(merged.plan.activities.find(activity => activity.date === '2026-11-22')?.durationMinutes, undefined);
});

test('a complete C proposal survives an incomplete original, while FAIL and incomplete candidates cannot be provisional', async () => {
  const incomplete = response(['21']);
  const failed = response(['19', '22']);
  const rescue = await run({ caseId: 'C29', client: model(incomplete, early) });
  assert.equal(rescue.provisional, 'C');
  assert.equal(rescue.selectedVerified, null);
  const rejected = await run({ caseId: 'C29', client: model(incomplete, failed) });
  assert.equal(rejected.provisional, null);
  assert.equal(rejected.selectedVerified, null);
  assert.equal(rejected.candidates.C.verdict, 'FAIL');
});

test('a fully verified candidate always outranks a provisional one', async () => {
  const dispatch: NonNullable<Parameters<typeof run>[0]['dispatch']> = (name, args) => {
    const result = service.dispatch(name, args);
    if (name !== 'verify_recovery_plan' || args.assignments?.[0]?.recoveryDate !== '2026-11-21' ||
        !result.ok || !('dateVerdict' in result.data)) return result;
    return {
      ok: true, data: { ...result.data, dateVerdict: 'UNKNOWN', notEvaluated: ['WORKLOAD'], violationCodes: [],
        verifiedCoverage: { ...result.data.verifiedCoverage, covered: 0 } },
    };
  };
  const result = await run({ caseId, client: model(early, late), dispatch });
  assert.equal(result.candidates.B.verdict, 'UNKNOWN');
  assert.equal(result.selectedVerified, 'A');
  assert.equal(result.provisional, null);
});

test('Hybrid distinguishes deterministic proofs, search limits, and model claims', async () => {
  const proven = await run({ caseId: 'C24', client: model() });
  assert.equal(proven.outcome, 'INFEASIBLE');
  assert.ok(proven.proof);
  assert.equal(proven.apiCalls, 0);
  assert.equal(proven.candidates.B.reason, 'proven_infeasible');
  assert.equal(proven.candidates.C.reason, 'proven_infeasible');

  const exhausted = await run({ caseId: 'C37', client: model(noPlan) });
  assert.equal(exhausted.outcome, 'SEARCH_FAILED');
  assert.equal(exhausted.proof, null);
  assert.equal(exhausted.candidates.B.feasibilityClaim, 'INFEASIBLE');
  assert.equal(exhausted.candidates.C.reason, 'no_original_candidate');
  assert.equal(exhausted.apiCalls, 1);
});

test('a verified empty Rule candidate skips both model requests', async () => {
  const empty = { covered: 0, required: 0 };
  const dispatch: NonNullable<Parameters<typeof run>[0]['dispatch']> = (name, args) =>
    name === 'generate_rule_recovery_plan' ? {
      ok: true, data: {
        outcome: 'PLAN_GENERATED', reasons: [], searchNodes: 0, searchNodeLimit: 256, candidate: [], assignments: [],
        verification: { dateVerdict: 'PASS', violationCodes: [], notEvaluated: [], rawCoverage: empty, verifiedCoverage: empty },
      },
    } : service.dispatch(name, args);
  const result = await run({ caseId: 'C12', client: model(), dispatch });
  assert.equal(result.outcome, 'NOT_REQUIRED');
  assert.equal(result.apiCalls, 0);
  assert.equal(result.candidates.B.reason, 'verified_empty_recovery');
  assert.equal(result.candidates.C.reason, 'verified_empty_recovery');
});

test('model-supplied duration estimates do not convert an UNKNOWN proposal to PASS', async () => {
  const proposal = JSON.parse(early);
  proposal.assignments[1].durationMinutes = 1;
  const result = await run({ caseId: 'C29', client: model(early, JSON.stringify(proposal)) });
  assert.equal(result.candidates.C.verdict, 'UNKNOWN');
  assert.deepEqual(result.candidates.C.assignments, JSON.parse(early).assignments);
  assert.equal(result.selectedVerified, null);
  assert.equal(result.provisional, 'B');
});

test('the independent Direct LLM baseline still uses the original v8 messages', async () => {
  const task = service.getDirectTask(caseId)!;
  const client = model(early);
  const result = await runLlmRecovery({ task, client, method: 'DIRECT_CONTEXT_LLM' });
  assert.equal(result.promptVersion, 'tdk-recovery-prompt-v8');
  assert.deepEqual(client.calls[0].messages, buildInitialMessages(task));
  assert.equal(client.calls.length, 1);
});

test('Hybrid direct and real MCP stdio dispatch give identical decisions and records', { timeout: 15_000 }, async () => {
  const client = new Client({ name: 'smartgoal-hybrid-test', version: '1.0.0' });
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: ['--import', 'tsx', fileURLToPath(new URL('../src/research/mcp/server.ts', import.meta.url))],
    cwd: fileURLToPath(new URL('../', import.meta.url)),
  });
  const withoutTiming = (result: Awaited<ReturnType<typeof run>>) =>
    JSON.parse(JSON.stringify(result, (key, value) => key === 'latencyMs' ? undefined : value));
  try {
    await client.connect(transport);
    for (const caseId of ['C18', 'C29']) {
      const directModel = model(early, late);
      const mcpModel = model(early, late);
      const direct = await run({ caseId, client: directModel });
      const remote = await run({ caseId, client: mcpModel, dispatch: async (name, args) => {
        const { content } = await client.callTool({ name, arguments: args });
        const first = content[0];
        assert.equal(first.type, 'text');
        return JSON.parse(first.text) as ResearchToolResult;
      } });
      assert.deepEqual(withoutTiming(remote), withoutTiming(direct));
      assert.deepEqual(mcpModel.calls, directModel.calls);
    }
  } finally {
    await client.close();
  }
});
