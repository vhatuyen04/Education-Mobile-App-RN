/**
 * Phase 3G holdout runner.
 * Rule and product recovery are local. Provider calls happen only in the llm phase.
 */
import { readdirSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { BudgetStopped, confirmModel, createRecordingClient, MODEL_ID, PRICE, SPENDING_CAP_USD } from './client.js';
import { generateRulePlan, runFrozenHybrid, taskFromPlanner, type Phase3gTask } from './dispatch.js';
import { readJson, writeJson } from './store.js';
import { runProductRecovery } from './trackP.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const TASK = dirname(HERE);
const DATA = join(TASK, 'data');
const PLANNER_DIR = join(TASK, '../task41.3B/data/holdout/planner');
const FORBIDDEN = ['stratumId', 'countingArgument', 'optimalCoverage', 'trackPWitness', 'certificate', 'intention'];

type PlannerFile = Parameters<typeof taskFromPlanner>[0] & Parameters<typeof runProductRecovery>[0];

function scenarioIds(): string[] {
  return readdirSync(PLANNER_DIR).filter(name => /^P3G-\d{3}\.json$/.test(name)).sort().map(name => name.slice(0, -5));
}

function planner(id: string): PlannerFile {
  const value = readJson<PlannerFile>(join(PLANNER_DIR, `${id}.json`));
  if (!value) throw new Error(`Missing planner input ${id}`);
  return value;
}

function tasks(): Map<string, Phase3gTask> {
  return new Map(scenarioIds().map(id => [id, taskFromPlanner(planner(id))]));
}

function assertNoLeak(value: unknown, label: string): void {
  const keys = new Set<string>();
  const visit = (item: unknown) => {
    if (!item || typeof item !== 'object') return;
    if (Array.isArray(item)) item.forEach(visit);
    else for (const [key, child] of Object.entries(item)) {
      keys.add(key);
      visit(child);
    }
  };
  visit(value);
  const found = FORBIDDEN.filter(key => keys.has(key));
  if (found.length) throw new Error(`${label} contains reference fields: ${found.join(', ')}`);
}

async function rulePhase(): Promise<void> {
  for (const id of scenarioIds()) {
    const target = join(DATA, 'rule', `${id}.json`);
    if (readJson(target)) continue;
    const started = performance.now();
    const generated = generateRulePlan(taskFromPlanner(planner(id)));
    const { plan: _plan, ...publicRule } = generated;
    writeJson(target, { ...publicRule, scenarioId: id, runtimeMs: performance.now() - started, workloadScope: 'all_dates' });
    console.log(`rule ${id} ${publicRule.outcome}`);
  }
}

async function productPhase(): Promise<void> {
  for (const id of scenarioIds()) {
    const target = join(DATA, 'trackp', `${id}.json`);
    if (readJson(target)) continue;
    const result = runProductRecovery(planner(id));
    writeJson(target, result);
    console.log(`trackp ${id} ${result.outcome} verified ${result.verified}`);
  }
}

async function llmPhase(): Promise<void> {
  await import('dotenv/config');
  const apiKey = process.env.OPENAI_API_KEY?.trim() ?? '';
  if (!apiKey) throw new Error('OPENAI_API_KEY is absent.');
  const availability = await confirmModel(apiKey);
  writeJson(join(DATA, 'model-availability.json'), { ...availability, model: MODEL_ID, price: PRICE, capUsd: SPENDING_CAP_USD });
  if (!availability.available) throw new Error(`Pinned model is not available (HTTP ${availability.status}).`);
  const loaded = tasks();
  const jobs: Array<() => Promise<void>> = [];
  let stop = false;
  for (const id of scenarioIds()) {
    for (let trial = 1; trial <= 5; trial += 1) {
      jobs.push(async () => {
        if (stop) return;
        const target = join(DATA, 'trials', id, `trial-${trial}.json`);
        const existing = readJson<{ complete?: boolean }>(target);
        if (existing?.complete) return;
        const client = createRecordingClient({ root: DATA, apiKey, scenarioId: id, trial });
        const started = performance.now();
        try {
          const result = await runFrozenHybrid(loaded, id, client);
          for (const call of client.calls) {
            assertNoLeak(call.request, `${id} trial ${trial} ${call.stage}`);
            if (call.stage === 'B' && JSON.stringify(call.request).includes('originalPlans')) {
              throw new Error(`${id} trial ${trial} showed consolidation evidence to Direct LLM B.`);
            }
          }
          writeJson(target, {
            complete: true, scenarioId: id, trial, model: MODEL_ID, runtimeMs: performance.now() - started,
            outcome: result.outcome, selectionReason: result.selectionReason, proof: result.proof,
            ruleOutcome: result.ruleOutcome, ruleReasons: result.ruleReasons, ruleSearchNodes: result.ruleSearchNodes,
            bestVerifiedOriginal: result.bestVerifiedOriginal, selectedVerified: result.selectedVerified,
            provisional: result.provisional, apiCalls: result.apiCalls, inputTokens: result.inputTokens,
            outputTokens: result.outputTokens, candidates: result.candidates,
            calls: client.calls.map(call => ({
              logicalCallId: call.logicalCallId, physicalAttemptId: call.physicalAttemptId, stage: call.stage,
              httpStatus: call.httpStatus, providerError: call.providerError, inputTokens: call.inputTokens,
              outputTokens: call.outputTokens, cachedInputTokens: call.cachedInputTokens,
              estimatedCostUsd: call.estimatedCostUsd, budgetChargeSource: call.budgetChargeSource,
            })),
          });
          console.log(`trial ${id}/${trial} ${result.outcome} calls ${result.apiCalls}`);
        } catch (error) {
          if (error instanceof BudgetStopped) {
            stop = true;
            writeJson(target, { complete: false, scenarioId: id, trial, status: 'BUDGET_STOPPED', calls: client.calls.length });
            console.log(`budget stop at ${id} trial ${trial}`);
            return;
          }
          throw error;
        }
      });
    }
  }
  let cursor = 0;
  async function worker(): Promise<void> {
    for (;;) {
      const index = cursor;
      cursor += 1;
      if (index >= jobs.length || stop) return;
      await jobs[index]();
    }
  }
  await Promise.all([worker(), worker()]);
}

const phase = process.argv[2] ?? 'local';
if (phase === 'rule') await rulePhase();
else if (phase === 'trackp') await productPhase();
else if (phase === 'llm') await llmPhase();
else if (phase === 'local') {
  await rulePhase();
  await productPhase();
} else throw new Error(`Unknown phase ${phase}`);
