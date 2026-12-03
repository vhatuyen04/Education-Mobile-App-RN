/**
 * Development-fixture and mocked-provider checks. No holdout call and no paid call.
 */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { BudgetStopped, createRecordingClient, SPENDING_CAP_USD } from './client.js';
import { generateRulePlan, runFrozenHybrid, taskFromPlanner, type Phase3gTask } from './dispatch.js';
import { createJson, readJson, writeJson } from './store.js';
import { runProductRecovery } from './trackP.js';

const fixtureDir = join(dirname(dirname(fileURLToPath(import.meta.url))), '../task41.3B/data/fixtures/planner');
const failures: string[] = [];
const check = (label: string, condition: boolean) => { if (!condition) failures.push(label); };

function load(id: string) {
  const planner = readJson<Parameters<typeof taskFromPlanner>[0] & Parameters<typeof runProductRecovery>[0]>(join(fixtureDir, `${id}.json`));
  if (!planner) throw new Error(`Missing ${id}`);
  return planner;
}

function completion(content: string, status = 200): Response {
  return new Response(JSON.stringify({
    model: 'gpt-4o-mini-2024-07-18',
    choices: [{ message: { content } }],
    usage: { prompt_tokens: 20, completion_tokens: 10, prompt_tokens_details: { cached_tokens: 0 } },
  }), { status, headers: { 'Content-Type': 'application/json' } });
}

const feasible = JSON.stringify({ feasibility: 'FEASIBLE', assignments: [{ itemId: 'R1', recoveryDate: '2026-12-04' }] });
const ruleRows = [];
for (let number = 1; number <= 12; number += 1) {
  const id = `DEV-${String(number).padStart(2, '0')}`;
  const planner = load(id);
  const task = taskFromPlanner(planner);
  const rule = generateRulePlan(task);
  const product = runProductRecovery(planner);
  ruleRows.push({ id, rule: rule.outcome, verdict: rule.verification?.dateVerdict ?? null, nodes: rule.searchNodes, product: product.outcome, productVerified: product.verified });
  check(`${id} all_dates`, task.constraints.workloadScope === 'all_dates');
  check(`${id} recovery_dates`, product.workloadScope === 'recovery_dates');
}
check('DEV-01 rule pass', ruleRows[0].rule === 'PLAN_GENERATED' && ruleRows[0].verdict === 'PASS');
check('DEV-08 insufficient', ruleRows[7].rule === 'INSUFFICIENT_INFORMATION');
check('DEV-09 insufficient', ruleRows[8].rule === 'INSUFFICIENT_INFORMATION');

async function runCase(id: string, trial: number, fetchImpl: typeof fetch, required?: Phase3gTask['requiredRecovery']) {
  const root = mkdtempSync(join(tmpdir(), 'phase3g-mock-'));
  const planner = load(id);
  const task = taskFromPlanner(planner);
  if (required) task.requiredRecovery = required;
  const tasks = new Map<string, Phase3gTask>([[id, task]]);
  const client = createRecordingClient({ root, apiKey: 'sk-test-secret', scenarioId: id, trial, fetchImpl });
  try {
    const hybrid = await runFrozenHybrid(tasks, id, client);
    return { hybrid, calls: client.calls, root };
  } catch (error) {
    return { hybrid: null, calls: client.calls, root, error };
  }
}

const inspectedBodies: string[] = [];
const inspected = await runCase('DEV-01', 1, async (_url, init) => {
  const serialised = String(init?.body);
  inspectedBodies.push(serialised);
  const body = JSON.parse(serialised);
  check('pinned model', body.model === 'gpt-4o-mini-2024-07-18');
  check('temperature 0', body.temperature === 0);
  check('json object', body.response_format?.type === 'json_object');
  check('2000 tokens', body.max_tokens === 2000);
  check('no seed', !('seed' in body));
  check('no key', !serialised.includes('sk-test-secret'));
  check('no stratum', !serialised.includes('stratumId'));
  return completion(feasible);
});
check('DEV-01 verified', inspected.hybrid?.outcome === 'VERIFIED_FULL_RECOVERY');
check('B then C', inspected.calls.map(call => call.stage).join(',') === 'B,C');
check('B omits originals', !inspectedBodies[0]?.includes('originalPlans'));
check('C includes originals', inspectedBodies[1]?.includes('originalPlans') === true || inspectedBodies[1]?.includes('Consolidate the original candidates') === true);
rmSync(inspected.root, { recursive: true, force: true });

const invalid = await runCase('DEV-01', 3, async () => completion('not-json'));
check('invalid JSON preserved', invalid.hybrid?.candidates.B.status === 'invalid_response');
rmSync(invalid.root, { recursive: true, force: true });

const schema = await runCase('DEV-01', 4, async () => completion('{"foo":1}'));
check('schema failure preserved', schema.hybrid?.candidates.B.status === 'invalid_response');
rmSync(schema.root, { recursive: true, force: true });

let attempts = 0;
const retried = await runCase('DEV-01', 5, async () => {
  attempts += 1;
  if (attempts === 1) return new Response(JSON.stringify({ error: { message: 'slow down' } }), { status: 429 });
  return completion(feasible);
});
check('429 is retried inside the slot', attempts === 3 && retried.hybrid?.apiCalls === 2);
rmSync(retried.root, { recursive: true, force: true });

const provider = await runCase('DEV-01', 6, async () => new Response(JSON.stringify({ error: { message: 'bad request' } }), { status: 400 }));
check('400 is not retried', provider.calls.filter(call => call.stage === 'B').length === 1 && provider.hybrid?.candidates.B.status === 'provider_error');
rmSync(provider.root, { recursive: true, force: true });

const timed = await runCase('DEV-01', 7, async () => { throw Object.assign(new Error('The operation was aborted due to timeout'), { name: 'TimeoutError' }); });
check('timeout uses the retry budget', timed.calls.filter(call => call.stage === 'B').length === 3 && timed.hybrid?.candidates.B.status === 'provider_error');
rmSync(timed.root, { recursive: true, force: true });

const missingUsage = await runCase('DEV-01', 8, async () => new Response(JSON.stringify({
  model: 'gpt-4o-mini-2024-07-18', choices: [{ message: { content: feasible } }],
}), { status: 200 }));
check('missing usage is flagged', missingUsage.calls[0]?.budgetChargeSource === 'reservation_because_usage_missing');
rmSync(missingUsage.root, { recursive: true, force: true });

const budgetRoot = mkdtempSync(join(tmpdir(), 'phase3g-budget-'));
writeJson(join(budgetRoot, 'ledger.json'), { spentUsd: SPENDING_CAP_USD, reservedUsd: 0, logicalCalls: 0, physicalAttempts: 0, missingUsage: 0, concurrency: 2, stopped: null });
const capped = createRecordingClient({
  root: budgetRoot, apiKey: 'sk-test-secret', scenarioId: 'DEV-01', trial: 9,
  fetchImpl: async () => completion(feasible),
});
let budgetStopped = false;
try { await capped.complete({ messages: [{ role: 'user', content: 'x' }], temperature: 0, jsonObject: true, maxOutputTokens: 2000 }); }
catch (error) { budgetStopped = error instanceof BudgetStopped; }
check('budget stops a new call', budgetStopped);
rmSync(budgetRoot, { recursive: true, force: true });

const claim = mkdtempSync(join(tmpdir(), 'phase3g-claim-'));
check('first claim is new', createJson(join(claim, 'trial.json'), { ok: true }));
check('second claim is refused', createJson(join(claim, 'trial.json'), { ok: false }) === false);
rmSync(claim, { recursive: true, force: true });

const empty = await runCase('DEV-01', 10, async () => { throw new Error('empty plan called a model'); }, []);
check('verified empty plan skips the model', empty.hybrid?.outcome === 'NOT_REQUIRED' && empty.calls.length === 0);
rmSync(empty.root, { recursive: true, force: true });

const insufficient = await runCase('DEV-08', 11, async () => completion('{"feasibility":"NOT_EVALUABLE","assignments":[]}'));
check('missing information still calls B', (insufficient.hybrid?.apiCalls ?? 0) > 0);
rmSync(insufficient.root, { recursive: true, force: true });

const blocked = await runCase('DEV-03', 12, async () => { throw new Error('infeasible case called a model'); });
check('proved infeasible rule skips the model', blocked.hybrid?.ruleOutcome === 'INFEASIBLE' && blocked.calls.length === 0);
rmSync(blocked.root, { recursive: true, force: true });

console.log(JSON.stringify({ ruleRows, failures }, null, 2));
if (failures.length) process.exitCode = 1;
