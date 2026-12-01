import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { closeSync, existsSync, fsyncSync, mkdirSync, openSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';

import { createHybridPlanner, HYBRID_PROMPT_VERSION } from './hybridRecovery.js';
import { createOpenAiRecoveryClient, redactSecrets, type LlmClient, type LlmCompletion, type LlmCompletionRequest } from './llm/llmClient.js';
import { runLlmRecovery } from './llm/llmRecoveryLoop.js';
import { parseRecoveryPlan } from './llm/parseRecoveryPlan.js';
import { buildInitialMessages, PROMPT_VERSION } from './llm/recoveryPrompt.js';
import { createResearchService, type ResearchToolResult } from './mcp/service.js';

const model = 'gpt-4o-mini-2024-07-18';
const provider = 'openai';
const maxAttempts = 72;
const pilot = 'research-output/task37/pilot-v1';
const out = 'research-output/task37/full-v1';
type PilotManifest = {
  selection: Array<{ caseId: string; rationale: string }>;
  inputSha256: Record<string, string>;
  settings: unknown;
};
const pilotManifest = jsonRead<PilotManifest>(join(pilot, 'manifest.json'));
const pilotIds = new Set(pilotManifest.selection.map(item => item.caseId));
const selection = Array.from({ length: 42 }, (_, index) => {
  const caseId = 'C' + String(index + 1).padStart(2, '0');
  return {
    caseId,
    phase: index < 30 ? 'phase3e' as const : 'phase3f' as const,
    rationale: pilotManifest.selection.find(item => item.caseId === caseId)?.rationale ?? 'Frozen full evaluation case',
  };
});
const phases = ['phase3e', 'phase3f'];
const taskPaths = phases.map(phase => 'research-output/' + phase + '/' + phase + '-scenarios.tasks.json');
const archivePaths = phases.map(phase => 'research-output/' + phase + '/' + phase + '-llm-v8-gpt-4o-mini.results.jsonl');
const implementationPaths = [
  'src/research/hybridRecovery.ts', 'src/research/llm/llmRecoveryLoop.ts', 'src/research/llm/recoveryPrompt.ts',
  'src/research/llm/llmClient.ts', 'src/research/llm/schedulingContext.ts', 'src/research/llm/parseRecoveryPlan.ts',
  'src/research/llm/mergeRecoveryAssignments.ts', 'src/research/mcp/service.ts', 'src/research/mcp/server.ts',
  'src/research/rulePlanner.ts', 'src/goals/verifyRecoveryPlan.ts', 'package-lock.json',
];
const pricing = {
  inputPerMillionUsd: 0.15, outputPerMillionUsd: 0.60, cachedInputPerMillionUsd: 0.075,
  source: 'https://developers.openai.com/api/docs/models/gpt-4o-mini',
};
const settings = { model, endpoint: 'chat/completions', temperature: 0, jsonObject: true, maxOutputTokens: 2000, retries: 0 };
type Stage = 'B' | 'C';
type CaseId = typeof selection[number]['caseId'];
type Dispatch = NonNullable<Parameters<ReturnType<typeof createHybridPlanner>>[0]['dispatch']>;
type ToolData = Extract<ResearchToolResult, { ok: true }>['data'];
type Context = Extract<ToolData, { candidateDates: unknown }>;
type RawHybrid = Awaited<ReturnType<ReturnType<typeof createHybridPlanner>>>;
type HybridCandidate = RawHybrid['candidates']['A'];
type Exchange = (id: CaseId, stage: Stage, request: LlmCompletionRequest) => Promise<LlmCompletion>;
type Requested = { requestHash: string; utc: string };
type Finished = {
  requestHash: string; elapsedMs: number; completion: LlmCompletion | null; error: string | null;
  httpStatus?: number; reportedModel?: string; providerCode?: string; cachedInputTokens?: number;
};

function jsonRead<T>(path: string): T {
  return JSON.parse(readFileSync(path, 'utf8')) as T;
}

function sha(value: string | Buffer) {
  return createHash('sha256').update(value).digest('hex');
}

function hashes(paths: string[]) {
  return Object.fromEntries(paths.map(path => [path, sha(readFileSync(path))]));
}

function writeJson(path: string, value: unknown, replace = false) {
  writeDurably(path, JSON.stringify(value, null, 2) + '\n', replace);
}

function writeDurably(path: string, content: string, replace: boolean) {
  if (!replace && existsSync(path)) throw new Error('Artifact already exists: ' + path);
  const temporary = path + '.' + process.pid + '.tmp';
  const descriptor = openSync(temporary, 'wx');
  try {
    writeFileSync(descriptor, content);
    fsyncSync(descriptor);
  } finally {
    closeSync(descriptor);
  }
  renameSync(temporary, path);
}

function git(...args: string[]) {
  return execFileSync('git', args, { encoding: 'utf8' }).trim();
}

function assertIsolation() {
  assert.equal(git('branch', '--show-current'), 'research/tdk');
  assert.equal(git('rev-parse', '--short', 'thesis/finalization'), '80116b9');
  assert.equal(git('rev-parse', '--short', 'origin/thesis/finalization'), '80116b9');
}

function freeze() {
  assertIsolation();
  const pilotFiles = [
    join(pilot, 'manifest.json'), join(pilot, 'summary.json'), join(pilot, 'report.md'), join(pilot, 'mcp-parity.json'),
    ...['cases', 'calls'].flatMap(dir => readdirSync(join(pilot, dir)).map(file => join(pilot, dir, file))),
  ];
  const inputSha256 = hashes([...taskPaths, ...archivePaths, ...implementationPaths, ...pilotFiles,
    'src/research/runTask37.ts', 'src/research/runTask37Full.ts']);
  mkdirSync('research-output/task37', { recursive: true });
  mkdirSync(out);
  mkdirSync(join(out, 'calls'));
  mkdirSync(join(out, 'cases'));
  writeJson(join(out, 'manifest.json'), {
    frozenAt: new Date().toISOString(), selection, settings, hybridPrompt: HYBRID_PROMPT_VERSION,
    independentPrompt: 'v8-system+hybrid-v1-projected-context', historicalPrompt: PROMPT_VERSION,
    pricing, maxAttempts, ruleSearchNodeLimit: 256, branch: 'research/tdk', sourceCommit: git('rev-parse', 'HEAD'),
    thesisCommit: '80116b9', inputSha256, coldStarts: 5, warmPairedReplaysPerCase: 20,
    pilotOrigin: pilot, pilotCases: [...pilotIds], additionalCases: selection.filter(item => !pilotIds.has(item.caseId)).length,
  });
  console.log('Frozen full evaluation: 42 cases, including 10 replay-only pilot cases.');
}

function checkManifest() {
  assertIsolation();
  const saved = jsonRead<{ selection: typeof selection; inputSha256: Record<string, string>; settings: typeof settings }>(join(out, 'manifest.json'));
  assert.deepEqual(saved.selection, selection);
  assert.deepEqual(saved.settings, settings);
  for (const [path, digest] of Object.entries(saved.inputSha256)) assert.equal(sha(readFileSync(path)), digest, path + ' changed since freeze');
}

const service = createResearchService();
const runHybrid = createHybridPlanner(service);
function requestHash(request: LlmCompletionRequest) {
  assert.equal(request.temperature, settings.temperature);
  assert.equal(request.jsonObject, settings.jsonObject);
  assert.equal(request.maxOutputTokens, settings.maxOutputTokens);
  const messages = JSON.stringify(request.messages);
  assert.doesNotMatch(messages, /"(?:expectedFeasibility|referenceSolutions|impossibilityEvidence|scenarioId)"|"backtrack-41"|"overflow-28"|"daily-feasible"/i);
  return sha(JSON.stringify({ settings, messages: request.messages }));
}

async function execute(caseId: CaseId, dispatch: Dispatch, exchange: Exchange) {
  const traces: Array<{ name: string; args: unknown; result: ResearchToolResult }> = [];
  const traced: Dispatch = async (name, args) => {
    const result = await dispatch(name, args);
    traces.push({ name, args, result });
    return result;
  };
  const task = service.getDirectTask(caseId)!;
  const contextReply = await traced('get_recovery_context', { caseId });
  if (!contextReply.ok || !('candidateDates' in contextReply.data)) throw new Error('Pilot context unavailable.');
  const context: Context = contextReply.data;
  const { required, candidateDates, ...progress } = context;
  const started = performance.now();
  let standaloneHash: string | null = null;
  let reusedB = false;
  let hashError: unknown;
  const clientFor = (complete: LlmClient['complete']): LlmClient => ({
    provider, model, async complete(request) {
      try { return await complete(request); }
      catch (error) {
        if (error instanceof assert.AssertionError) hashError = error;
        throw error;
      }
    },
  });
  const direct = await runLlmRecovery({
    task, method: 'DIRECT_CONTEXT_LLM',
    initialMessages: [
      buildInitialMessages(task)[0],
      { role: 'user', content: JSON.stringify({ caseId, ...progress, schedulingContext: { required, candidateDates } }) },
    ],
    client: clientFor(request => {
      standaloneHash = requestHash(request);
      return exchange(caseId, 'B', request);
    }),
  });
  if (hashError) throw hashError;
  const independentLatencyMs = performance.now() - started;
  let hybridHash: string | null = null;
  const hybrid = await runHybrid({
    caseId, dispatch: traced, client: clientFor(request => {
      const digest = requestHash(request);
      if (request.messages.length === 2) {
        assert.equal(digest, standaloneHash, 'Hybrid B request drifted from independent B.');
        reusedB = true;
        return exchange(caseId, 'B', request);
      }
      assert.equal(request.messages.length, 3, 'Unexpected consolidation prompt length.');
      assert.equal(hybridHash, null, 'More than one C attempt.');
      hybridHash = digest;
      return exchange(caseId, 'C', request);
    }),
  });
  if (hashError) throw hashError;
  const attempt = direct.attempts[0];
  const parsed = attempt?.rawResponse ? parseRecoveryPlan(attempt.rawResponse) : null;
  const independent = {
    assignments: attempt?.parsedPlan && parsed?.ok ? parsed.assignments : null,
    returnedAssignments: parsed?.ok ? parsed.assignments : null,
    verdict: direct.finalVerifierVerdict, violationCodes: attempt?.violationCodes ?? [],
    notEvaluated: attempt?.notEvaluated ?? [], parseErrors: attempt?.parseErrors ?? [],
    feasibilityClaim: direct.generations ? direct.feasibility : null,
    classification: direct.feasibility ?? 'UNCLASSIFIED',
    deterministicPrecheck: !direct.generations && direct.finalOutcome === 'INFEASIBLE',
    rawCoverage: { covered: direct.rawCovered, required: direct.required },
    verifiedCoverage: { covered: direct.verifiedCovered, required: direct.required },
    reason: direct.stopReason, quality: reusedB ? hybrid.candidates.B.quality : null,
    latencyMs: independentLatencyMs, modelLatencyMs: direct.planningLatencyMs, verificationLatencyMs: direct.verificationLatencyMs,
    apiCalls: direct.generations, inputTokens: direct.inputTokens, outputTokens: direct.outputTokens,
  };
  if (reusedB && hybrid.candidates.B.verdict !== null) {
    assert.equal(hybrid.candidates.B.verdict, independent.verdict);
    assert.deepEqual(hybrid.candidates.B.rawCoverage, independent.rawCoverage);
    assert.deepEqual(hybrid.candidates.B.verifiedCoverage, independent.verifiedCoverage);
  }
  return { caseId, context, independent, hybrid, hashes: { B: standaloneHash, C: hybridHash }, reusedB, traces };
}

type Evaluation = Awaited<ReturnType<typeof execute>>;
const meaningful = (result: Evaluation) => JSON.parse(JSON.stringify(result, (key, value) =>
  ['latencyMs', 'modelLatencyMs', 'verificationLatencyMs'].includes(key) ? undefined : value));

async function openMcp() {
  const began = performance.now();
  const client = new Client({ name: 'smartgoal-task37-pilot', version: '1.0.0' });
  try {
    await client.connect(new StdioClientTransport({
      command: process.execPath, args: ['--import', 'tsx', fileURLToPath(new URL('./mcp/server.ts', import.meta.url))],
      cwd: fileURLToPath(new URL('../../', import.meta.url)),
    }));
    const listed = await client.listTools();
    assert.deepEqual(listed.tools.map(tool => tool.name), service.toolDefinitions.map(tool => tool.name));
  } catch (error) {
    await client.close();
    throw error;
  }
  const startupMs = performance.now() - began;
  const dispatch: Dispatch = async (name, args) => {
    const result = await client.callTool({ name, arguments: args });
    const text = result.content[0];
    assert.equal(text.type, 'text');
    return JSON.parse(text.text) as ResearchToolResult;
  };
  return { dispatch, startupMs, close: () => client.close() };
}

function callFile(caseId: CaseId, stage: Stage, kind: 'started' | 'finished', root = out) {
  return join(root, 'calls', caseId + '-' + stage + '-' + kind + '.json');
}

function startedAttempts() {
  return readdirSync(join(out, 'calls')).filter(name => name.endsWith('-started.json')).length;
}

function getRecorded(caseId: CaseId, stage: Stage, digest: string, root = out) {
  const startPath = callFile(caseId, stage, 'started', root);
  assert.ok(existsSync(startPath), 'Replay request absent: ' + caseId + '/' + stage);
  const start = jsonRead<Requested>(startPath);
  assert.equal(start.requestHash, digest, 'Recorded request hash mismatch.');
  const finishPath = callFile(caseId, stage, 'finished', root);
  if (!existsSync(finishPath)) return { requestHash: digest, completion: null, error: 'Interrupted attempt; no retry.', elapsedMs: 0 } satisfies Finished;
  const result = jsonRead<Finished>(finishPath);
  assert.equal(result.requestHash, digest, 'Response request hash mismatch.');
  return result;
}

const replay: Exchange = async (id, stage, request) => {
  const result = getRecorded(id, stage, requestHash(request));
  if (!result.completion) throw new Error(result.error ?? 'Recorded provider failure.');
  return result.completion;
};

function cost(result: Finished) {
  const { completion, cachedInputTokens } = result;
  if (completion?.inputTokens == null || completion.outputTokens == null) return null;
  const cached = cachedInputTokens ?? 0;
  return ((completion.inputTokens - cached) * pricing.inputPerMillionUsd + cached * pricing.cachedInputPerMillionUsd +
    completion.outputTokens * pricing.outputPerMillionUsd) / 1e6;
}

async function capture() {
  checkManifest();
  assert.ok(existsSync(join(out, 'offline-validation.json')), 'Offline validation must pass before capture.');
  assert.ok(existsSync(join(out, 'pilot-reuse.json')) && [...pilotIds].every(caseId => existsSync(caseFile(caseId))), 'Pilot replay and import required before capture.');
  const validation = jsonRead<{ validatedAt: string; manifestSha256: string }>(join(out, 'offline-validation.json'));
  assert.equal(validation.manifestSha256, sha(readFileSync(join(out, 'manifest.json'))));
  await import('dotenv/config');
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) throw new Error('Research OpenAI credential unavailable.');
  let fatal: string | null = null;
  let meta: Partial<Finished> = {};
  const newlyAttempted = new Set<string>();
  const live = createOpenAiRecoveryClient({
    apiKey, model,
    async fetchImpl(input, init) {
      const response = await fetch(input, init);
      meta.httpStatus = response.status;
      const body = await response.clone().json().catch(() => null);
      if (typeof body?.model === 'string') meta.reportedModel = body.model;
      if (typeof body?.error?.code === 'string') meta.providerCode = body.error.code;
      if (Number.isInteger(body?.usage?.prompt_tokens_details?.cached_tokens)) {
        meta.cachedInputTokens = body.usage.prompt_tokens_details.cached_tokens;
      }
      if ([401, 403, 404].includes(response.status) || meta.providerCode === 'insufficient_quota') fatal = 'Provider access or quota blocked.';
      return response;
    },
  });
  const record: Exchange = async (caseId, stage, request) => {
    const requestDigest = requestHash(request);
    const startPath = callFile(caseId, stage, 'started');
    if (existsSync(startPath)) return replay(caseId, stage, request);
    assert.ok(!pilotIds.has(caseId), 'A pilot case cannot make a new live request.');
    if (fatal) throw new Error(fatal);
    assert.ok(startedAttempts() < maxAttempts, 'Cumulative attempt cap reached.');
    writeJson(startPath, { requestHash: requestDigest, utc: new Date().toISOString() });
    newlyAttempted.add(caseId + stage);
    meta = {};
    const start = performance.now();
    let completion: LlmCompletion | null = null;
    let error: string | null = null;
    try {
      completion = await live.complete(request);
    } catch (failure) {
      error = redactSecrets(failure instanceof Error ? failure.message : String(failure), apiKey);
      if (meta.httpStatus == null && /fetch failed|network|ENOTFOUND/i.test(error)) fatal = 'Provider network access failed.';
    }
    writeJson(callFile(caseId, stage, 'finished'), {
      ...meta, requestHash: requestDigest, elapsedMs: performance.now() - start, completion, error,
    } satisfies Finished);
    return replay(caseId, stage, request);
  };

  let completed = 0;
  for (const { caseId } of selection) {
    const path = caseFile(caseId);
    if (!existsSync(path)) {
      const result = await execute(caseId, service.dispatch, record);
      if (fatal) {
        console.log('Capture stopped at ' + caseId + '. ' + fatal + ' The attempted request was preserved.');
        break;
      }
      writeJson(path, { ...result, completedAt: new Date().toISOString() });
    }
    completed++;
    console.log('Full progress ' + completed + '/42 ' + caseId + ' · ' + startedAttempts() + '/72 cumulative attempts.');
    score();
  }
  console.log('New live attempts in this session: ' + newlyAttempted.size);
  if (fatal) process.exitCode = 2;
}

function caseFile(caseId: CaseId) {
  return join(out, 'cases', caseId + '.json');
}

async function offline() {
  checkManifest();
  const mcp = await openMcp();
  const failures = new Set<CaseId>(['C37']);
  let checks = 0;
  try {
    for (const { caseId } of selection) {
      const rule = service.dispatch('generate_rule_recovery_plan', { caseId });
      const ruleAssignments = rule.ok && 'outcome' in rule.data ? rule.data.assignments : null;
      const mock: Exchange = async (_id, stage, request) => {
        requestHash(request);
        if (stage === 'B' && failures.has(caseId)) throw new Error('Mock provider failure.');
        const isUnknown = caseId === 'C29';
        const assignments = ruleAssignments ?? (isUnknown ? [
          { itemId: 'R1', recoveryDate: '2026-11-21' }, { itemId: 'R2', recoveryDate: '2026-11-22' },
        ] : []);
        return {
          text: JSON.stringify({ feasibility: assignments.length ? 'FEASIBLE' : 'NOT_EVALUABLE', assignments }),
          inputTokens: 11, outputTokens: 7, estimatedCostUsd: null,
        };
      };
      const direct = await execute(caseId, service.dispatch, mock);
      assert.deepEqual(meaningful(await execute(caseId, mcp.dispatch, mock)), meaningful(direct));
      assert.ok(direct.hybrid.apiCalls <= 2);
      if (caseId === 'C24') assert.equal(direct.hybrid.outcome, 'INFEASIBLE');
      if (caseId === 'C29') assert.ok(direct.hybrid.provisional);
      checks++;
    }
  } finally {
    await mcp.close();
  }
  const validation = join(out, 'offline-validation.json');
  if (!existsSync(validation)) writeJson(validation, {
    validatedAt: new Date().toISOString(), manifestSha256: sha(readFileSync(join(out, 'manifest.json'))),
    parityCases: checks, mockProviderFailure: true, liveAttempts: 0,
  });
  console.log('Offline validation passed for all ' + checks + ' cases, including real stdio parity and provider-error replay.');
}

async function reusePilot() {
  checkManifest();
  assert.equal(pilotIds.size, 10);
  assert.deepEqual(pilotManifest.settings, settings);
  for (const [file, digest] of Object.entries(pilotManifest.inputSha256)) assert.equal(sha(readFileSync(file)), digest);
  const oldSummary = jsonRead<{ charges: { attempted: number }; methods: Record<string, { feasibilityMatches: number }> }>(join(pilot, 'summary.json'));
  assert.equal(oldSummary.charges.attempted, 19);
  const mcp = await openMcp();
  const audit = [];
  let recordedAttempts = 0;
  try {
    for (const caseId of pilotIds) {
      const file = join(pilot, 'cases', caseId + '.json');
      const original = jsonRead<Evaluation & { completedAt: string }>(file);
      const { completedAt: _completedAt, ...recorded } = original;
      for (const source of ['A', 'B', 'C'] as const) {
        const candidate = original.hybrid.candidates[source];
        for (const key of ['assignments', 'verdict', 'quality', 'reason', 'violationCodes', 'notEvaluated']) {
          assert.ok(Object.hasOwn(candidate, key), caseId + '/' + source + '/' + key);
        }
      }
      assert.ok(original.hybrid.selectionReason);
      const recordedStages: Stage[] = [];
      for (const stage of ['B', 'C'] as const) {
        const digest = original.hashes[stage];
        if (!digest) continue;
        const result = getRecorded(caseId, stage, digest, pilot);
        assert.ok(result.completion?.text);
        assert.ok(Object.hasOwn(result, 'error'));
        recordedStages.push(stage);
        recordedAttempts++;
      }
      const replayOnly: Exchange = async (id, stage, request) => {
        const value = getRecorded(id, stage, requestHash(request), pilot);
        if (!value.completion) throw new Error(value.error ?? 'Recorded failure.');
        return value.completion;
      };
      assert.deepEqual(meaningful(await execute(caseId, service.dispatch, replayOnly)), meaningful(recorded));
      assert.deepEqual(meaningful(await execute(caseId, mcp.dispatch, replayOnly)), meaningful(recorded));
      audit.push({
        caseId, recordedStages, reusedHashes: original.hashes, sourceCase: file,
        historicalBestClassification: original.hybrid.bestVerifiedOriginal ? 'FEASIBLE' : 'NO_VERIFIED_PLAN',
        correctedBestClassification: bestOriginalClassification(original),
        expectedFeasibility: groundTruth().get(caseId)!.expectedFeasibility,
      });
    }
  } finally {
    await mcp.close();
  }
  assert.equal(recordedAttempts, 19);
  // Only after every replay passes, import evidence verbatim into the new version.
  for (const item of audit) {
    for (const stage of item.recordedStages) {
      for (const kind of ['started', 'finished'] as const) {
        copyEvidence(callFile(item.caseId, stage, kind, pilot), callFile(item.caseId, stage, kind));
      }
    }
    copyEvidence(item.sourceCase, caseFile(item.caseId));
  }
  const correctedMatches = audit.filter(item => item.correctedBestClassification === item.expectedFeasibility).length;
  writeJson(join(out, 'pilot-reuse.json'), {
    auditedAt: new Date().toISOString(), cases: audit, reusedAttempts: recordedAttempts, newInference: 0,
    historicalBestMatches: oldSummary.methods['Best verified A/B'].feasibilityMatches, correctedBestMatches: correctedMatches,
  });
  score();
  console.log('Pilot audit and hash-exact replay passed 10/10 over both paths. Reused 19 attempts with zero new calls.');
  console.log('Best A/B pilot feasibility matches ' + oldSummary.methods['Best verified A/B'].feasibilityMatches + '/10 originally, ' +
    correctedMatches + '/10 with deterministic status retained.');
}

function copyEvidence(source: string, destination: string) {
  const prior = readFileSync(source, 'utf8');
  if (existsSync(destination)) assert.equal(readFileSync(destination, 'utf8'), prior);
  else writeDurably(destination, prior, false);
}

function durationSummary(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b);
  const percentile = (fraction: number) => sorted[Math.ceil(sorted.length * fraction) - 1];
  return { samples: values.length, medianMs: percentile(0.5), p95Ms: percentile(0.95) };
}

async function benchmark() {
  checkManifest();
  assert.equal(selection.filter(item => existsSync(caseFile(item.caseId))).length, selection.length, 'Complete the full evaluation before replay.');
  const cold = [];
  for (let i = 0; i < 5; i++) {
    const process = await openMcp();
    cold.push(process.startupMs);
    await process.close();
  }
  const mcp = await openMcp();
  const warmDirect: number[] = [];
  const warmMcp: number[] = [];
  const deltas: number[] = [];
  const phaseTimings = { phase3e: { direct: [] as number[], mcp: [] as number[], deltas: [] as number[] },
    phase3f: { direct: [] as number[], mcp: [] as number[], deltas: [] as number[] } };
  const warmCalls: Partial<Record<string, { direct: number[]; mcp: number[]; delta: number[] }>> = {};
  try {
    for (const { caseId, phase } of selection) {
      const original = jsonRead<Evaluation & { completedAt: string }>(caseFile(caseId));
      const { completedAt: _completedAt, ...recorded } = original;
      assert.deepEqual(meaningful(await execute(caseId, service.dispatch, replay)), meaningful(recorded));
      assert.deepEqual(meaningful(await execute(caseId, mcp.dispatch, replay)), meaningful(recorded));
      // Benchmark the exact tool trace without running inference or reading its on-disk journal.
      for (let i = 0; i < 20; i++) {
        const timings: Array<{ name: string; direct: number; mcp: number }> = [];
        for (const step of recorded.traces) {
          const time = async (dispatch: Dispatch) => {
            const start = performance.now();
            const result = await dispatch(step.name, step.args as Parameters<Dispatch>[1]);
            const elapsed = performance.now() - start;
            assert.deepEqual(result, step.result);
            return elapsed;
          };
          let direct: number;
          let remote: number;
          if (i % 2 === 0) {
            direct = await time(service.dispatch);
            remote = await time(mcp.dispatch);
          } else {
            remote = await time(mcp.dispatch);
            direct = await time(service.dispatch);
          }
          timings.push({ name: step.name, direct, mcp: remote });
        }
        let directTotal = 0;
        let mcpTotal = 0;
        for (const item of timings) {
          const bucket = warmCalls[item.name] ??= { direct: [], mcp: [], delta: [] };
          bucket.direct.push(item.direct);
          bucket.mcp.push(item.mcp);
          bucket.delta.push(item.mcp - item.direct);
          directTotal += item.direct;
          mcpTotal += item.mcp;
        }
        warmDirect.push(directTotal);
        warmMcp.push(mcpTotal);
        deltas.push(mcpTotal - directTotal);
        phaseTimings[phase].direct.push(directTotal);
        phaseTimings[phase].mcp.push(mcpTotal);
        phaseTimings[phase].deltas.push(mcpTotal - directTotal);
      }
    }
  } finally {
    await mcp.close();
  }
  writeJson(join(out, 'mcp-parity.json'), {
    recordedAt: new Date().toISOString(), exactParityCases: selection.length, liveAttempts: 0,
    coldLaunchConnectAndDiscovery: durationSummary(cold),
    warmToolTraceDirect: durationSummary(warmDirect), warmToolTraceMcp: durationSummary(warmMcp),
    pairedWarmTraceOverhead: durationSummary(deltas),
    phases: Object.fromEntries(Object.entries(phaseTimings).map(([phase, timing]) => [phase, {
      exactParityCases: timing.deltas.length / 20,
      direct: durationSummary(timing.direct), mcp: durationSummary(timing.mcp), overhead: durationSummary(timing.deltas),
    }])),
    warmCallsByTool: Object.fromEntries(Object.entries(warmCalls).map(([name, bucket]) => [name, {
      direct: durationSummary(bucket!.direct), mcp: durationSummary(bucket!.mcp), pairedOverhead: durationSummary(bucket!.delta),
    }])),
  });
  console.log('Exact replay parity for 42 cases. Measured 5 cold starts and 840 paired warm traces.');
  score();
}

type ArchiveRow = {
  scenarioId: string; expectedFeasibility: string; modelFeasibility: string | null;
  verifierVerdict: string | null; required: number; rawCovered: number; verifiedCovered: number;
};
type Score = { classification: string; verdict: string | null; raw: number; verified: number };
const methods = ['Rule A', 'Independent B', 'Best verified A/B', 'Consolidation C', 'Final Hybrid', 'Historical v8'] as const;

function groundTruth() {
  const cases: Array<{ scenarioId: string; expectedFeasibility: string; archive: ArchiveRow }> = [];
  for (const [index, path] of taskPaths.entries()) {
    const { tasks } = jsonRead<{ tasks: Array<{ scenarioId: string; expectedFeasibility: string }> }>(path);
    const archive = new Map(readFileSync(archivePaths[index], 'utf8').trim().split(/\r?\n/).map(line => {
      const row = JSON.parse(line) as ArchiveRow;
      return [row.scenarioId, row];
    }));
    for (const { scenarioId, expectedFeasibility } of tasks) {
      const historical = archive.get(scenarioId);
      assert.ok(historical);
      assert.equal(historical.expectedFeasibility, expectedFeasibility);
      cases.push({ scenarioId, expectedFeasibility, archive: historical });
    }
  }
  return new Map(selection.map(({ caseId }) => [caseId, cases[Number(caseId.slice(1)) - 1]]));
}

function bestOriginalClassification(row: Evaluation) {
  if (row.hybrid.bestVerifiedOriginal) return 'FEASIBLE';
  if (row.hybrid.ruleOutcome === 'INFEASIBLE' || row.independent.deterministicPrecheck) return 'INFEASIBLE';
  if (row.hybrid.ruleOutcome === 'INSUFFICIENT_INFORMATION') return 'NOT_EVALUABLE';
  if (row.hybrid.ruleOutcome === 'SEARCH_FAILED') return 'SEARCH_FAILED';
  return 'NO_VERIFIED_PLAN';
}

function caseScores(row: Evaluation, archive: ArchiveRow): Record<typeof methods[number], Score> {
  const { candidates, bestVerifiedOriginal, selectedVerified, provisional, outcome, ruleOutcome } = row.hybrid;
  const from = (candidate: HybridCandidate | null, classification: string): Score => ({
    classification, verdict: candidate?.verdict ?? null, raw: candidate?.rawCoverage.covered ?? 0,
    verified: candidate?.verifiedCoverage.covered ?? 0,
  });
  const aFeasibility = ruleOutcome === 'PLAN_GENERATED' ? 'FEASIBLE'
    : ruleOutcome === 'INSUFFICIENT_INFORMATION' ? 'NOT_EVALUABLE' : ruleOutcome ?? 'UNCLASSIFIED';
  const finalFeasibility = selectedVerified ? 'FEASIBLE'
    : outcome === 'INSUFFICIENT_INFORMATION' ? 'NOT_EVALUABLE' : outcome;
  return {
    'Rule A': from(candidates.A, aFeasibility),
    'Independent B': { classification: row.independent.classification, verdict: row.independent.verdict,
      raw: row.independent.rawCoverage.covered, verified: row.independent.verifiedCoverage.covered },
    'Best verified A/B': from(bestVerifiedOriginal ? candidates[bestVerifiedOriginal] : null, bestOriginalClassification(row)),
    'Consolidation C': from(candidates.C, candidates.C.feasibilityClaim ?? 'UNCLASSIFIED'),
    'Final Hybrid': from(selectedVerified ? candidates[selectedVerified] : provisional ? candidates[provisional] : null, finalFeasibility),
    'Historical v8': { classification: archive.modelFeasibility ?? 'UNCLASSIFIED', verdict: archive.verifierVerdict,
      raw: archive.rawCovered, verified: archive.verifiedCovered },
  };
}

type ScoredCase = { row: Evaluation; expected: string; scores: Record<typeof methods[number], Score> };

function aggregate(cases: ScoredCase[], includes: (caseId: string) => boolean) {
  const aggregates = Object.fromEntries(methods.map(method => {
    const verdicts = { PASS: 0, FAIL: 0, UNKNOWN: 0, notRun: 0 };
    const feasibilityCounts: Record<string, number> = {};
    let feasibilityMatches = 0;
    let raw = 0;
    let verified = 0;
    let required = 0;
    const feasible = { cases: 0, raw: 0, verified: 0, required: 0 };
    for (const entry of cases) {
      const item = entry.scores[method];
      const count = entry.row.context.required.length;
      const verdict = item.verdict ?? 'notRun';
      verdicts[verdict as keyof typeof verdicts]++;
      feasibilityCounts[item.classification] = (feasibilityCounts[item.classification] ?? 0) + 1;
      if (item.classification === entry.expected) feasibilityMatches++;
      raw += item.raw;
      verified += item.verified;
      required += count;
      if (entry.expected !== 'FEASIBLE') continue;
      feasible.cases++;
      feasible.raw += item.raw;
      feasible.verified += item.verified;
      feasible.required += count;
    }
    const quality = cases.flatMap(({ row }) => {
      const hybrid = row.hybrid;
      const best = hybrid.bestVerifiedOriginal;
      const final = hybrid.selectedVerified ?? hybrid.provisional;
      const selectedQuality = method === 'Rule A' ? hybrid.candidates.A.quality
        : method === 'Independent B' ? row.independent.quality
        : method === 'Best verified A/B' ? (best ? hybrid.candidates[best].quality : null)
        : method === 'Consolidation C' ? hybrid.candidates.C.quality
        : method === 'Final Hybrid' ? (final ? hybrid.candidates[final].quality : null) : null;
      return selectedQuality ? [selectedQuality] : [];
    });
    const describe = (metric: 'minRemainingMinutes' | 'deadlineBufferDays') => {
      const measures = quality.flatMap(item => item[metric] == null ? [] : [item[metric]]);
      return { samples: measures.length, mean: measures.length ? measures.reduce((sum, item) => sum + item, 0) / measures.length : null };
    };
    return [method, { quality: { remainingCapacity: describe('minRemainingMinutes'), deadlineBuffer: describe('deadlineBufferDays') }, feasibilityMatches, feasibilityCounts, verdicts, coverage: { raw, verified, required }, independentlyFeasibleCoverage: feasible }];
  }));
  const counts = {
    completed: cases.length, withVerifiedOriginal: 0, retained: 0, rescued: 0, improved: 0, provisional: 0,
    logicalHybridAttempts: 0, CAttempts: 0,
  };
  for (const { row: { hybrid } } of cases) {
    if (hybrid.bestVerifiedOriginal) counts.withVerifiedOriginal++;
    if (hybrid.selectionReason === 'verified_original_retained') counts.retained++;
    if (hybrid.selectionReason === 'consolidation_rescued_recovery') counts.rescued++;
    if (hybrid.selectionReason === 'consolidation_improved_quality') counts.improved++;
    if (hybrid.provisional) counts.provisional++;
    counts.logicalHybridAttempts += hybrid.apiCalls;
    counts.CAttempts += hybrid.candidates.C.apiCalls;
  }
  const files = readdirSync(join(out, 'calls')).filter(name => includes(name.split('-')[0]));
  const started = files.filter(name => name.endsWith('-started.json'));
  const attemptFiles = files.filter(name => name.endsWith('-finished.json'));
  const paid = attemptFiles.map(file => jsonRead<Finished>(join(out, 'calls', file)));
  const charges = {
    attempted: started.length, pilotReused: started.filter(file => pilotIds.has(file.split('-')[0])).length, finished: paid.length,
    succeeded: paid.filter(item => item.completion).length,
    inputTokensKnown: paid.reduce((sum, item) => sum + (item.completion?.inputTokens ?? 0), 0),
    outputTokensKnown: paid.reduce((sum, item) => sum + (item.completion?.outputTokens ?? 0), 0),
    estimatedUsdKnown: paid.reduce((sum, item) => sum + (cost(item) ?? 0), 0),
    attemptsWithoutCost: started.length - paid.filter(item => cost(item) !== null).length,
    providerLatency: paid.length ? durationSummary(paid.map(item => item.elapsedMs)) : null,
    reportedModels: [...new Set(paid.flatMap(item => item.reportedModel ?? []))],
  };
  return {
    completed: counts.completed, methods: aggregates, counts, charges,
    denominators: { rescue: counts.completed, improvement: counts.completed, retention: counts.withVerifiedOriginal },
  };
}

function score() {
  const truth = groundTruth();
  const rows = selection.flatMap(({ caseId }) => existsSync(caseFile(caseId)) ? [jsonRead<Evaluation>(caseFile(caseId))] : []);
  const cases: ScoredCase[] = rows.map(row => {
    const expected = truth.get(row.caseId)!;
    return { row, expected: expected.expectedFeasibility, scores: caseScores(row, expected.archive) };
  });
  const phaseOf = (id: string) => Number(id.slice(1)) <= 30 ? 'phase3e' : 'phase3f';
  const combined = aggregate(cases, () => true);
  const phaseResults = {
    phase3e: aggregate(cases.filter(entry => phaseOf(entry.row.caseId) === 'phase3e'), id => phaseOf(id) === 'phase3e'),
    phase3f: aggregate(cases.filter(entry => phaseOf(entry.row.caseId) === 'phase3f'), id => phaseOf(id) === 'phase3f'),
  };
  const parityPath = join(out, 'mcp-parity.json');
  const parity = existsSync(parityPath) ? jsonRead<{
    exactParityCases: number; coldLaunchConnectAndDiscovery: ReturnType<typeof durationSummary>;
    pairedWarmTraceOverhead: ReturnType<typeof durationSummary>;
    phases: Record<'phase3e' | 'phase3f', { overhead: ReturnType<typeof durationSummary> }>;
  }>(parityPath) : null;
  writeJson(join(out, 'summary.json'), { planned: selection.length, attemptCap: maxAttempts, combined, phases: phaseResults, parity }, true);
  writeDurably(join(out, 'case-scores.jsonl'), cases.map(({ row, expected, scores }) =>
    JSON.stringify({ caseId: row.caseId, phase: phaseOf(row.caseId), expectedFeasibility: expected, scores })).join('\n') + '\n', true);

  const markdown = [
    '# Task 37.2 full comparative evaluation', '',
    'Pinned model ' + model + ' with temperature 0, JSON object output, and a 2,000-token output cap.',
    'Best verified A/B retains deterministic INFEASIBLE, NOT_EVALUABLE, and SEARCH_FAILED classifications when there is no verified original. Its verifier still records notRun in those cases. The original pilot counted them all as NO_VERIFIED_PLAN. On the ten pilot cases the new classification changes feasibility matches from 7 to 9, with identical coverage. No planner behaviour was changed.', '',
    parity ? 'Identical direct/MCP replay in ' + parity.exactParityCases + '/42 cases. Cold startup and discovery median ' +
      parity.coldLaunchConnectAndDiscovery.medianMs.toFixed(2) + ' ms. Combined paired warm overhead median ' +
      parity.pairedWarmTraceOverhead.medianMs.toFixed(2) + ' ms and p95 ' + parity.pairedWarmTraceOverhead.p95Ms.toFixed(2) +
      ' ms, excluding inference.' : 'Live-response MCP parity is pending.', '',
    'Historical v8 used a different context and an unrecorded snapshot. These frozen development datasets and single replies do not estimate generalization. Warm replay measures transport and does not measure changes in reasoning.', '',
  ];
  for (const [label, group] of [['Combined', combined], ['Phase 3E', phaseResults.phase3e], ['Phase 3F', phaseResults.phase3f]] as const) {
    const { counts, charges } = group;
    markdown.push('## ' + label + ' metrics', '',
      'Completed **' + counts.completed + '** cases. Physical API attempts **' + charges.attempted + '** including **' +
      charges.pilotReused + '** reused pilot attempts. Recorded ' + charges.inputTokensKnown + ' input and ' + charges.outputTokensKnown +
      ' output tokens. Estimated known cost **$' + charges.estimatedUsdKnown.toFixed(5) + '**. ' +
      charges.attemptsWithoutCost + ' attempts lack cost data.', '',
      '| Method | Feasibility matches | PASS / FAIL / UNKNOWN / notRun | Raw / verified coverage | Feasible-only raw / verified coverage |',
      '|---|---:|---|---|---|');
    for (const method of methods) {
      const { feasibilityMatches, verdicts, coverage, independentlyFeasibleCoverage: feasible } = group.methods[method];
      markdown.push('| ' + method + ' | ' + feasibilityMatches + '/' + counts.completed + ' | ' +
        [verdicts.PASS, verdicts.FAIL, verdicts.UNKNOWN, verdicts.notRun].join(' / ') + ' | ' +
        coverage.raw + '/' + coverage.required + ' / ' + coverage.verified + '/' + coverage.required + ' | ' +
        feasible.raw + '/' + feasible.required + ' / ' + feasible.verified + '/' + feasible.required + ' |');
    }
    markdown.push('', 'Consolidation rescued ' + counts.rescued + '/' + counts.completed + ' and strictly improved ' +
      counts.improved + '/' + counts.completed + '. Original retention ' + counts.retained + '/' +
      counts.withVerifiedOriginal + '. Provisional proposals ' + counts.provisional + '/' + counts.completed + '.', '');
  }
  for (const { row, expected } of cases) appendCase(markdown, row, expected);
  writeDurably(join(out, 'report.md'), markdown.join('\n') + '\n', true);
}

function appendCase(markdown: string[], row: Evaluation, expected: string) {
  const { context, hybrid, independent, caseId } = row;
  const duration = new Map(context.steps.map(step => [step.stepId, step.durationMinutes]));
  const requirements = context.required.map(item => item.itemId + ' ' + item.missedDate + ' (' + (duration.get(item.stepId) ?? 'unknown') + ' min)');
  const availability = context.constraints.availability === undefined ? 'omitted'
    : context.constraints.availability === null ? 'unspecified'
    : 'blocked weekdays ' + (context.constraints.availability.unavailableWeekdays.join(', ') || 'none') + ', dates ' +
      (context.constraints.availability.unavailableDates.join(', ') || 'none');
  const attempts = (['B', 'C'] as const).flatMap(stage => {
    const path = callFile(caseId, stage, 'finished');
    return existsSync(path) ? [{ stage, result: jsonRead<Finished>(path) }] : [];
  });
  const attemptCount = (['B', 'C'] as const).filter(stage => existsSync(callFile(caseId, stage, 'started'))).length;
  markdown.push('## ' + caseId + ' · ' + selection.find(item => item.caseId === caseId)!.rationale, '',
    'Expected ' + expected + '. As of ' + context.asOf + ', deadline ' + (context.deadline ?? 'unknown') +
    ', daily cap ' + (context.constraints.dailyWorkloadLimitMinutes ?? 'unknown') + ', availability ' + availability + '.',
    'Required items and original missed dates — ' + requirements.join(', ') + '.', '',
    '| Candidate | Date verdict | Raw → verified coverage | Quality (remaining min, buffer days) | Diagnostics |',
    '|---|---|---|---|---|');
  const entries = [['A', hybrid.candidates.A], ['B', independent], ['C', hybrid.candidates.C]] as const;
  for (const [name, candidate] of entries) {
    const diagnostics = [...candidate.violationCodes, ...candidate.notEvaluated, ...('parseErrors' in candidate ? candidate.parseErrors : [])];
    if (!candidate.verdict && candidate.reason) diagnostics.push(candidate.reason);
    const quality = candidate.quality ? '(' + (candidate.quality.minRemainingMinutes ?? '—') + ', ' +
      (candidate.quality.deadlineBufferDays ?? '—') + ')' : '—';
    markdown.push('| ' + name + ' | ' + (candidate.verdict ?? 'notRun') + ' | ' + candidate.rawCoverage.covered + '/' +
      candidate.rawCoverage.required + ' → ' + candidate.verifiedCoverage.covered + '/' + candidate.verifiedCoverage.required +
      ' | ' + quality + ' | ' + (diagnostics.join(', ') || '—') + ' |');
  }
  markdown.push('');
  for (const [name, candidate] of entries) {
    const assignments = candidate.assignments?.length ? candidate.assignments.map(item => item.itemId + '→' + item.recoveryDate.slice(5)).join(', ') : 'none';
    markdown.push('- **' + name + ' assignments (MM-DD)** ' + assignments + '.');
  }
  markdown.push('', 'Best verified original **' + (hybrid.bestVerifiedOriginal ?? 'none') + '**. Final verified **' +
    (hybrid.selectedVerified ?? 'none') + '**. Provisional **' + (hybrid.provisional ?? 'none') +
    '**. Outcome **' + hybrid.outcome + '**. Selection reason **' + hybrid.selectionReason + '**.',
    'Physical attempts **' + attemptCount + '**. Hybrid logical calls **' + hybrid.apiCalls + '**. Orchestration ' +
    hybrid.latencyMs.toFixed(1) + ' ms (B reused if reached). ' +
    attempts.map(({ stage, result }) => stage + ' provider ' + result.elapsedMs.toFixed(1) + ' ms, ' +
      (result.completion?.inputTokens ?? 'unknown') + '/' + (result.completion?.outputTokens ?? 'unknown') +
      ' input/output tokens, estimated ' + (cost(result) === null ? 'unavailable' : '$' + cost(result)!.toFixed(5)) + '.').join(' '), '');
}

switch (process.argv[2]) {
  case 'freeze': freeze(); break;
  case 'offline': await offline(); break;
  case 'reuse-pilot': await reusePilot(); break;
  case 'capture': await capture(); break;
  case 'replay': await benchmark(); break;
  case 'score': checkManifest(); score(); break;
  default: throw new Error('Use freeze, offline, reuse-pilot, capture, replay, or score for the fixed 42-case evaluation.');
}
