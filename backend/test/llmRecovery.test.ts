import assert from 'node:assert/strict';
import test from 'node:test';

import { buildProgressSnapshot, type ProgressSnapshot } from '../src/goals/progressSnapshot.ts';
import { LlmProviderError, type LlmClient, type LlmCompletion, type LlmMessage } from '../src/research/llm/llmClient.ts';
import { mergeRecoveryAssignments } from '../src/research/llm/mergeRecoveryAssignments.ts';
import { runLlmRecovery, runPairedLlmMethods } from '../src/research/llm/llmRecoveryLoop.ts';
import { mapRecoveryItems, parseRecoveryPlan } from '../src/research/llm/parseRecoveryPlan.ts';
import { buildInitialMessages, type RecoveryTaskView } from '../src/research/llm/recoveryPrompt.ts';
import { buildSchedulingContext } from '../src/research/llm/schedulingContext.ts';

const TWO = [
  { stepId: 'step-study', missedDate: '2026-11-19' },
  { stepId: 'step-study', missedDate: '2026-11-20' },
];

function studySnapshot(deadline: string | null = '2026-11-28', duration: number | null = 30): ProgressSnapshot {
  return buildProgressSnapshot({
    goal: {
      id: 'goal-study',
      title: 'Study',
      createdAt: '2026-11-16',
      deadline,
      completed: false,
      failedAt: null,
    },
    steps: [
      {
        id: 'step-study',
        order: 0,
        text: 'Study',
        description: 'Read the chapter',
        dueAt: null,
        repeat: 'daily',
        repeatDay: null,
        repeatMonth: null,
        durationMinutes: duration,
      },
    ],
    completions: [
      { stepId: 'step-study', date: '2026-11-16' },
      { stepId: 'step-study', date: '2026-11-17' },
      { stepId: 'step-study', date: '2026-11-18' },
    ],
    asOf: '2026-11-21',
  });
}

function task(input?: {
  constraints?: RecoveryTaskView['constraints'];
  required?: RecoveryTaskView['requiredRecovery'];
  deadline?: string | null;
  duration?: number | null;
}): RecoveryTaskView {
  return {
    scenarioId: 'unit-study',
    snapshot: studySnapshot(input?.deadline, input?.duration === undefined ? 30 : input.duration),
    constraints: input?.constraints ?? { dailyWorkloadLimitMinutes: 60 },
    requiredRecovery: input?.required ?? TWO,
  };
}

function assigned(rows: Array<[string, string]>, feasibility: 'FEASIBLE' | 'INFEASIBLE' | 'NOT_EVALUABLE' = 'FEASIBLE') {
  return {
    feasibility,
    assignments: rows.map(([missedDate, recoveryDate]) => ({ itemId: missedDate === '2026-11-20' ? 'R2' : 'R1', recoveryDate })),
  };
}

function reply(value: unknown, tokens?: { input: number; output: number }): LlmCompletion {
  return {
    text: typeof value === 'string' ? value : JSON.stringify(value),
    inputTokens: tokens?.input ?? null,
    outputTokens: tokens?.output ?? null,
    estimatedCostUsd: null,
  };
}

function scripted(responses: Array<LlmCompletion | Error>): LlmClient & { calls: LlmMessage[][] } {
  const calls: LlmMessage[][] = [];
  return {
    provider: 'mock',
    model: 'scripted',
    calls,
    async complete({ messages }) {
      calls.push(messages);
      const next = responses.shift();
      if (!next) throw new Error('scripted client exhausted');
      if (next instanceof Error) throw next;
      return next;
    },
  };
}

const full = assigned([
  ['2026-11-19', '2026-11-21'],
  ['2026-11-20', '2026-11-22'],
]);
const partial = assigned([['2026-11-19', '2026-11-21']]);
const past = (date: string, feasibility: 'FEASIBLE' | 'INFEASIBLE' | 'NOT_EVALUABLE' = 'FEASIBLE') =>
  assigned([['2026-11-19', date], ['2026-11-20', '2026-11-21']], feasibility);
const none = assigned([]);

test('a valid plan is accepted on the first attempt', async () => {
  const client = scripted([reply(full, { input: 10, output: 4 })]);
  const result = await runLlmRecovery({ task: task(), client, method: 'DIRECT_CONTEXT_LLM_VERIFIED' });
  assert.equal(client.calls.length, 1);
  assert.equal(result.generations, 1);
  assert.deepEqual(result.attempts.map(item => item.attempt), [1]);
  assert.equal(result.finalOutcome, 'VERIFIED_FULL_RECOVERY');
  assert.equal(result.initialVerifierVerdict, 'PASS');
  assert.equal(result.finalVerifierVerdict, 'PASS');
  assert.equal(result.verifiedCovered, 2);
  assert.equal(result.rawCovered, 2);
  assert.equal(result.inputTokens, 10);
  assert.equal(result.outputTokens, 4);
  assert.equal(result.estimatedCostUsd, null);
  const prompt = JSON.stringify(client.calls[0]);
  assert.match(prompt, /step-study/);
  assert.match(prompt, /Read the chapter/);
  assert.doesNotMatch(prompt, /sk-/);
  assert.doesNotMatch(prompt, /expectedVerdict/);
});

test('a failed plan can be revised into a verified plan', async () => {
  const client = scripted([reply(past('2026-11-19')), reply(full)]);
  const result = await runLlmRecovery({ task: task(), client, method: 'DIRECT_CONTEXT_LLM_VERIFIED' });
  assert.equal(result.generations, 2);
  assert.equal(result.attempts[0]?.verifierVerdict, 'FAIL');
  assert.deepEqual(result.attempts[0]?.violationCodes, ['PAST_DATE']);
  assert.equal(result.finalOutcome, 'VERIFIED_FULL_RECOVERY');
  assert.equal(result.finalVerifierVerdict, 'PASS');
  assert.match(JSON.stringify(client.calls[1]), /PAST_DATE/);
  assert.match(JSON.stringify(client.calls[1]), /violationCodes/);
});

test('three different failed plans stop at the generation budget', async () => {
  const client = scripted([reply(past('2026-11-19')), reply(past('2026-11-15')), reply(past('2026-11-14'))]);
  const result = await runLlmRecovery({ task: task(), client, method: 'DIRECT_CONTEXT_LLM_VERIFIED' });
  assert.equal(client.calls.length, 3);
  assert.deepEqual(result.attempts.map(item => item.attempt), [1, 2, 3]);
  assert.equal(result.finalOutcome, 'NO_VERIFIED_PLAN');
  assert.notEqual(result.finalOutcome, 'INFEASIBLE');
  assert.equal(result.verifiedCovered, 0);
  assert.equal(result.recommendedPlan, null);
  assert.equal(result.rawCovered, 1);
  assert.equal(result.stopReason, 'attempt_budget');
});

test('missing workload information stops as insufficient without another generation', async () => {
  const open = assigned([['2026-11-19', '2026-11-21']]);
  const client = scripted([reply(open), reply(full), reply(full)]);
  const result = await runLlmRecovery({
    task: task({ constraints: {}, duration: null }),
    client,
    method: 'DIRECT_CONTEXT_LLM_VERIFIED',
  });
  assert.equal(client.calls.length, 1);
  assert.equal(result.generations, 1);
  assert.equal(result.initialVerifierVerdict, 'UNKNOWN');
  assert.ok(result.attempts[0]?.notEvaluated.includes('WORKLOAD'));
  assert.equal(result.finalOutcome, 'INSUFFICIENT_INFORMATION');
  assert.equal(result.verifiedCovered, 0);
  assert.equal(result.stopReason, 'insufficient_information');
});

test('a missing step duration is reported and not invented', async () => {
  const open = assigned([['2026-11-19', '2026-11-21']]);
  const client = scripted([reply(open), reply(open), reply(open)]);
  const result = await runLlmRecovery({
    task: task({ duration: null }),
    client,
    method: 'DIRECT_CONTEXT_LLM_VERIFIED',
  });
  assert.equal(client.calls.length, 2);
  assert.equal(result.stopReason, 'stagnation');
  assert.equal(result.attempts[0]?.verifierVerdict, 'UNKNOWN');
  assert.ok(result.attempts[0]?.notEvaluated.includes('WORKLOAD'));
  assert.match(JSON.stringify(client.calls[1]), /no durationMinutes/);
  assert.equal(result.recommendedPlan, null);
  assert.equal(result.attempts[0]?.parsedPlan?.activities.every(item => item.durationMinutes == null), true);
});

test('malformed JSON is recorded as a parse error and can be corrected', async () => {
  assert.equal(
    parseRecoveryPlan('{"feasibility":"FEASIBLE","assignments":[{"itemId":"R1","recoveryDate":"2026-13-01"}]}').ok,
    false
  );
  assert.equal(parseRecoveryPlan('{"feasibility":"FEASIBLE","assignments":[]}').ok, true);
  const client = scripted([reply('nope'), reply(full)]);
  const result = await runLlmRecovery({ task: task(), client, method: 'DIRECT_CONTEXT_LLM_VERIFIED' });
  assert.equal(result.generations, 2);
  assert.deepEqual(result.attempts[0]?.parseErrors, ['invalid_json']);
  assert.equal(result.attempts[0]?.verifierVerdict, null);
  assert.equal(result.finalOutcome, 'VERIFIED_FULL_RECOVERY');
  assert.match(JSON.stringify(client.calls[1]), /invalid_json/);
});

test('an identical invalid response stops before the third generation', async () => {
  const client = scripted([reply('nope'), reply('nope'), reply(full)]);
  const result = await runLlmRecovery({ task: task(), client, method: 'DIRECT_CONTEXT_LLM_VERIFIED' });
  assert.equal(client.calls.length, 2);
  assert.equal(result.generations, 2);
  assert.equal(result.stopReason, 'stagnation');
  assert.equal(result.finalOutcome, 'NO_VERIFIED_PLAN');
  assert.equal(result.verifiedCovered, 0);
});

test('a passing plan that covers only part of the missed work stays partial', async () => {
  const client = scripted([reply(partial)]);
  const result = await runLlmRecovery({ task: task(), client, method: 'DIRECT_CONTEXT_LLM' });
  assert.equal(client.calls.length, 1);
  assert.equal(result.finalVerifierVerdict, 'PASS');
  assert.equal(result.finalOutcome, 'VERIFIED_PARTIAL_RECOVERY');
  assert.equal(result.verifiedCovered, 1);
  assert.equal(result.required, 2);
});

test('a passing plan with no recovered misses is not successful recovery', async () => {
  const client = scripted([reply(none)]);
  const result = await runLlmRecovery({ task: task(), client, method: 'DIRECT_CONTEXT_LLM' });
  assert.equal(result.finalVerifierVerdict, 'PASS');
  assert.equal(result.rawCovered, 0);
  assert.equal(result.verifiedCovered, 0);
  assert.equal(result.finalOutcome, 'NO_RECOVERY');
  assert.notEqual(result.finalOutcome, 'VERIFIED_FULL_RECOVERY');
});

test('a later empty pass does not replace an earlier verified partial plan', async () => {
  const client = scripted([reply(partial), reply(past('2026-11-15')), reply(none)]);
  const result = await runLlmRecovery({ task: task(), client, method: 'DIRECT_CONTEXT_LLM_VERIFIED' });
  assert.equal(result.generations, 3);
  assert.equal(result.finalOutcome, 'VERIFIED_PARTIAL_RECOVERY');
  assert.equal(result.verifiedCovered, 1);
  assert.equal(result.rawCovered, 1);
  assert.equal(result.finalVerifierVerdict, 'PASS');
  assert.deepEqual(
    result.recommendedPlan?.activities.map(item => item.date).sort(),
    ['2026-11-16', '2026-11-17', '2026-11-18', '2026-11-21']
  );
});

test('a provider failure counts as one attempt and does not retry', async () => {
  const client = scripted([new LlmProviderError('sk-testkey rejected'), reply(full)]);
  const result = await runLlmRecovery({ task: task(), client, method: 'DIRECT_CONTEXT_LLM_VERIFIED' });
  assert.equal(client.calls.length, 1);
  assert.equal(result.generations, 1);
  assert.equal(result.stopReason, 'provider_error');
  assert.equal(result.finalOutcome, 'NO_VERIFIED_PLAN');
  assert.equal(result.verifiedCovered, 0);
  assert.equal(result.tokensComplete, false);
  assert.doesNotMatch(result.attempts[0]?.providerError ?? '', /sk-testkey/);
});

test('one-shot and verified modes share the first generation and then diverge', async () => {
  const client = scripted([reply(past('2026-11-19')), reply(full)]);
  const paired = await runPairedLlmMethods({ task: task(), client });
  assert.equal(client.calls.length, 2);
  assert.equal(paired.oneShot.method, 'DIRECT_CONTEXT_LLM');
  assert.equal(paired.oneShot.generations, 1);
  assert.equal(paired.oneShot.finalVerifierVerdict, 'FAIL');
  assert.equal(paired.oneShot.verifiedCovered, 0);
  assert.equal(paired.verified.method, 'DIRECT_CONTEXT_LLM_VERIFIED');
  assert.equal(paired.verified.generations, 2);
  assert.equal(paired.verified.initialVerifierVerdict, 'FAIL');
  assert.equal(paired.verified.finalVerifierVerdict, 'PASS');
  assert.equal(paired.verified.finalOutcome, 'VERIFIED_FULL_RECOVERY');
  assert.equal(paired.oneShot.firstGenerationReused, true);
  assert.equal(paired.verified.firstGenerationReused, true);
  assert.equal(paired.oneShot.attempts[0]?.rawResponse, paired.verified.attempts[0]?.rawResponse);
  assert.equal(paired.oneShot.attempts.length, 1);
  assert.deepEqual(paired.verified.attempts.map(item => item.attempt), [1, 2]);
});

test('a deadline before asOf with required work is infeasible before any model call', async () => {
  const client = scripted([reply(full)]);
  const result = await runLlmRecovery({
    task: task({ deadline: '2026-11-01' }),
    client,
    method: 'DIRECT_CONTEXT_LLM_VERIFIED',
  });
  assert.equal(client.calls.length, 0);
  assert.equal(result.generations, 0);
  assert.equal(result.finalOutcome, 'INFEASIBLE');
  assert.equal(result.feasibility, 'INFEASIBLE');
  assert.equal(result.stopReason, 'infeasible_deadline');
});

test('zero required misses are not counted as a recovery success', async () => {
  const client = scripted([reply(none)]);
  const result = await runLlmRecovery({
    task: task({ required: [] }),
    client,
    method: 'DIRECT_CONTEXT_LLM',
  });
  assert.equal(result.finalVerifierVerdict, 'PASS');
  assert.equal(result.finalOutcome, 'NOT_REQUIRED');
  assert.equal(result.required, 0);
  assert.equal(result.verifiedCovered, 0);
});

test('one mocked date-level response is verified without a second call', async () => {
  const classified = full;
  const client = scripted([reply(classified)]);
  const result = await runLlmRecovery({ task: task(), client, method: 'DIRECT_CONTEXT_LLM' });
  assert.equal(client.calls.length, 1);
  assert.equal(result.generations, 1);
  assert.equal(result.attempts[0]?.feasibility, 'FEASIBLE');
  assert.equal(result.finalVerifierVerdict, 'PASS');
  assert.equal(result.finalOutcome, 'VERIFIED_FULL_RECOVERY');
  assert.equal(result.recommendedPlan?.activities.some(item => item.startMinuteOfDay != null), false);
  assert.deepEqual(
    result.recommendedPlan?.activities.filter(item => item.activityId.startsWith('preserve:')).map(item => item.date).sort(),
    ['2026-11-16', '2026-11-17', '2026-11-18']
  );

  const withheld = { feasibility: 'NOT_EVALUABLE' as const, assignments: [] };
  const second = scripted([reply(withheld)]);
  const missing = await runLlmRecovery({
    task: task({ constraints: { dailyWorkloadLimitMinutes: null, availability: null } }),
    client: second,
    method: 'DIRECT_CONTEXT_LLM',
  });
  assert.equal(second.calls.length, 1);
  assert.equal(missing.attempts[0]?.feasibility, 'NOT_EVALUABLE');
  assert.equal(missing.finalVerifierVerdict, null);
  assert.equal(missing.attempts[0]?.parsedPlan, null);
  assert.equal(missing.finalOutcome, 'INSUFFICIENT_INFORMATION');
  assert.equal(missing.recommendedPlan, null);
});

test('empty infeasible and not-evaluable replies keep the label and skip verification', async () => {
  const refused = await runLlmRecovery({
    task: task(),
    client: scripted([reply(assigned([], 'INFEASIBLE'))]),
    method: 'DIRECT_CONTEXT_LLM',
  });
  assert.equal(refused.feasibility, 'INFEASIBLE');
  assert.equal(refused.finalOutcome, 'INFEASIBLE');
  assert.equal(refused.finalVerifierVerdict, null);
  assert.equal(refused.lastParsedPlan, null);
  assert.equal(refused.recommendedPlan, null);

  const feasibleEmpty = await runLlmRecovery({
    task: task({ constraints: { dailyWorkloadLimitMinutes: 60, requiredRecovery: TWO } }),
    client: scripted([reply(assigned([]))]),
    method: 'DIRECT_CONTEXT_LLM',
  });
  assert.equal(feasibleEmpty.feasibility, 'FEASIBLE');
  assert.equal(feasibleEmpty.finalVerifierVerdict, 'FAIL');
  assert.ok(feasibleEmpty.attempts[0]?.violationCodes.includes('REQUIRED_MISSING'));
  assert.equal(feasibleEmpty.lastParsedPlan == null, false);

  const contradictory = await runLlmRecovery({
    task: task({ constraints: { dailyWorkloadLimitMinutes: 60, requiredRecovery: TWO } }),
    client: scripted([reply(past('2026-11-19', 'INFEASIBLE'))]),
    method: 'DIRECT_CONTEXT_LLM',
  });
  assert.equal(contradictory.feasibility, 'INFEASIBLE');
  assert.equal(contradictory.finalVerifierVerdict, 'FAIL');
  assert.ok(contradictory.attempts[0]?.violationCodes.includes('PAST_DATE'));
  assert.equal(contradictory.lastParsedPlan == null, false);
});

test('the initial prompt labels a missing workload limit as unknown', () => {
  const messages = buildInitialMessages(task({ constraints: {} }));
  const user = messages.find(message => message.role === 'user')?.content ?? '';
  const system = messages.find(message => message.role === 'system')?.content ?? '';
  assert.match(system, /JSON/);
  const context = JSON.parse(user);
  assert.equal(context.constraints.dailyWorkloadLimitMinutes, null);
  assert.equal('availability' in context.constraints, false);
  assert.equal('occurrencesByStatus' in context, false);
  assert.equal('stepDurations' in context, false);
  assert.equal('requiredRecovery' in context, false);
  assert.deepEqual(context.schedulingContext.required.map((item: { itemId: string }) => item.itemId), ['R1', 'R2']);
  assert.equal(context.snapshot.goal.id, 'goal-study');
  assert.match(system, /omitted availability field is not unspecified/);
  assert.match(system, /ambiguous/);
  assert.match(system, /cannot occur twice on one date/);
  assert.match(user, /tdk-recovery-prompt-v8/);
  assert.equal(context.schedulingContext.candidateDates[0].remainingMinutes, null);
  assert.equal(context.schedulingContext.required[0].eligibleDates.includes('2026-11-22'), true);
  assert.match(user, /step-study/);
  assert.doesNotMatch(user, /expectedVerdict/);
  assert.doesNotMatch(`${system}\n${user}`, /sk-/);

  const explicit = buildInitialMessages(task({ constraints: { dailyWorkloadLimitMinutes: 60, availability: null } }));
  const explicitUser = explicit.find(message => message.role === 'user')?.content ?? '';
  const explicitContext = JSON.parse(explicitUser);
  assert.equal(explicitContext.constraints.availability, null);
  assert.equal(explicitContext.schedulingContext.candidateDates, null);
  assert.equal(explicitContext.schedulingContext.required[0].eligibleDates, null);
});

test('scheduling context lists open dates and leftover minutes without choosing one', () => {
  const snapshot = buildProgressSnapshot({
    goal: { id: 'goal-study', title: 'Study', createdAt: '2026-11-16', deadline: '2026-11-23', completed: false, failedAt: null },
    steps: [
      { id: 'step-study', order: 0, text: 'Study', description: null, dueAt: null, repeat: 'daily', repeatDay: null, repeatMonth: null, durationMinutes: 30 },
      { id: 'step-anchor', order: 1, text: 'Anchor', description: null, dueAt: '2026-11-22', repeat: 'once', repeatDay: null, repeatMonth: null, durationMinutes: 30 },
    ],
    completions: [{ stepId: 'step-study', date: '2026-11-16' }],
    asOf: '2026-11-21',
  });
  const context = buildSchedulingContext({
    snapshot,
    constraints: {
      dailyWorkloadLimitMinutes: 60,
      availability: { unavailableWeekdays: [6], unavailableDates: [], workload: { status: 'UNRESTRICTED' } },
    },
    requiredRecovery: [{ stepId: 'step-study', missedDate: '2026-11-19' }],
  });
  assert.equal(context.required[0]?.itemId, 'R1');
  assert.deepEqual(context.required[0]?.eligibleDates, ['2026-11-22', '2026-11-23']);
  assert.deepEqual(context.candidateDates, [
    { date: '2026-11-22', remainingMinutes: 30 },
    { date: '2026-11-23', remainingMinutes: 60 },
  ]);
  const undated = buildSchedulingContext({
    snapshot: { ...snapshot, goal: { ...snapshot.goal, deadline: null } },
    constraints: { dailyWorkloadLimitMinutes: 60 },
    requiredRecovery: [{ stepId: 'step-study', missedDate: '2026-11-19' }],
  });
  assert.equal(undated.candidateDates, null);
  assert.equal(undated.required[0]?.eligibleDates, null);
});

test('merge keeps completed history and unaffected activities', () => {
  const snapshot = buildProgressSnapshot({
    goal: { id: 'goal-study', title: 'Study', createdAt: '2026-11-16', deadline: '2026-11-28', completed: false, failedAt: null },
    steps: [
      { id: 'step-study', order: 0, text: 'Study', description: null, dueAt: null, repeat: 'daily', repeatDay: null, repeatMonth: null, durationMinutes: 30 },
      { id: 'step-anchor', order: 1, text: 'Anchor', description: null, dueAt: '2026-11-22', repeat: null, repeatDay: null, repeatMonth: null, durationMinutes: 10 },
    ],
    completions: [
      { stepId: 'step-study', date: '2026-11-16' },
      { stepId: 'step-study', date: '2026-11-17' },
      { stepId: 'step-study', date: '2026-11-18' },
    ],
    asOf: '2026-11-21',
  });
  const merged = mergeRecoveryAssignments({
    goalId: snapshot.goal.id,
    snapshot,
    requiredRecovery: TWO,
    assignments: [{ stepId: 'step-study', missedDate: '2026-11-19', recoveryDate: '2026-11-21' }],
  });
  assert.equal(merged.ok, true);
  if (!merged.ok) return;
  const dates = merged.plan.activities.map(item => `${item.stepId}:${item.date}`);
  assert.ok(dates.includes('step-study:2026-11-16'));
  assert.ok(dates.includes('step-study:2026-11-21'));
  assert.equal(dates.includes('step-study:2026-11-22'), false);
  assert.ok(dates.includes('step-anchor:2026-11-22'));

  const duplicate = parseRecoveryPlan(JSON.stringify(assigned([['2026-11-19', '2026-11-21'], ['2026-11-19', '2026-11-22']])));
  assert.equal(duplicate.ok, false);
  const parsed = parseRecoveryPlan('{"feasibility":"FEASIBLE","assignments":[{"itemId":"R1","recoveryDate":"2026-11-21"},{"itemId":"R9","recoveryDate":"2026-11-22"}]}');
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const mapped = mapRecoveryItems(TWO, parsed.assignments);
  assert.equal(mapped.ok, false);
  if (!mapped.ok) assert.deepEqual(mapped.errors, ['unknown_item:R9']);
  const unknown = mergeRecoveryAssignments({
    goalId: snapshot.goal.id,
    snapshot,
    requiredRecovery: TWO,
    assignments: [{ stepId: 'missing-step', missedDate: '2026-11-19', recoveryDate: '2026-11-21' }],
  });
  assert.equal(unknown.ok, false);
  if (!unknown.ok) assert.deepEqual(unknown.errors, ['unknown_step:missing-step']);
});
