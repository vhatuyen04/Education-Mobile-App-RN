/**
 * Replay parsing and verification from archived responses. No provider call.
 */
import { readdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { verifyRecoveryPlan } from '../../../src/goals/verifyRecoveryPlan.js';
import { dateLevelRecord } from '../../../src/research/experiment/experimentRunner.js';
import { measureRecoveryCoverage } from '../../../src/research/experiment/coverage.js';
import { parseRecoveryPlan, mapRecoveryItems } from '../../../src/research/llm/parseRecoveryPlan.js';
import { mergeRecoveryAssignments } from '../../../src/research/llm/mergeRecoveryAssignments.js';
import { taskFromPlanner, type Phase3gTask } from './dispatch.js';
import { readJson, writeJson } from './store.js';

const TASK = dirname(dirname(fileURLToPath(import.meta.url)));
const DATA = join(TASK, 'data');
const PLANNER = join(TASK, '../task41.3B/data/holdout/planner');

type Trial = {
  scenarioId: string;
  trial: number;
  candidates: Record<string, { verdict: string | null; assignments: Array<{ itemId: string; recoveryDate: string }> | null; verifiedCoverage: { covered: number } }>;
};

function walk(directory: string): string[] {
  try {
    return readdirSync(directory).flatMap(name => {
      const path = join(directory, name);
      return statSync(path).isDirectory() ? walk(path) : [path];
    });
  } catch {
    return [];
  }
}

const mismatches: string[] = [];
let compared = 0;
const combined = { PASS: 0, FAIL: 0, UNKNOWN: 0 };
const dateVerdicts = { PASS: 0, FAIL: 0, UNKNOWN: 0 };
let timeConflictUnevaluated = 0;
const tasks = new Map<string, Phase3gTask>();
for (const name of readdirSync(PLANNER)) {
  if (!name.endsWith('.json')) continue;
  const planner = readJson<Parameters<typeof taskFromPlanner>[0]>(join(PLANNER, name));
  if (planner) tasks.set(planner.scenarioId, taskFromPlanner(planner));
}

for (const scenario of readdirSync(join(DATA, 'trials'))) {
  const task = tasks.get(scenario);
  if (!task) continue;
  for (const name of readdirSync(join(DATA, 'trials', scenario))) {
    const trial = readJson<Trial>(join(DATA, 'trials', scenario, name));
    if (!trial?.complete) continue;
    for (const source of ['A', 'B', 'C'] as const) {
      const candidate = trial.candidates[source];
      if (!candidate?.assignments) continue;
      const mapped = mapRecoveryItems(task.requiredRecovery, candidate.assignments);
      if (!mapped.ok) {
        mismatches.push(`${scenario} ${name} ${source} remap`);
        continue;
      }
      const merged = mergeRecoveryAssignments({ ...task, goalId: task.snapshot.goal.id, assignments: mapped.assignments });
      if (!merged.ok) {
        mismatches.push(`${scenario} ${name} ${source} merge`);
        continue;
      }
      const full = verifyRecoveryPlan(task.snapshot, merged.plan, { ...task.constraints, requiredRecovery: task.requiredRecovery });
      const dated = dateLevelRecord(full);
      const covered = measureRecoveryCoverage({ asOf: task.snapshot.asOf, plan: merged.plan, requiredRecovery: task.requiredRecovery }).covered.length;
      const verifiedCount = dated.verdict === 'PASS' ? covered : 0;
      compared += 1;
      combined[full.verdict] += 1;
      dateVerdicts[dated.verdict] += 1;
      if (full.notEvaluated.some(item => item.code === 'TIME_CONFLICT')) timeConflictUnevaluated += 1;
      if (dated.verdict !== candidate.verdict || verifiedCount !== candidate.verifiedCoverage.covered) {
        mismatches.push(`${scenario} ${name} ${source} ${dated.verdict} vs ${candidate.verdict}`);
      }
    }
    for (const stage of ['B', 'C']) {
      const folder = join(DATA, 'attempts', scenario, name.replace('.json', ''), stage);
      const files = walk(folder).filter(path => path.endsWith('.json') && !path.endsWith('index.json'));
      for (const path of files) {
        const stored = readJson<{ responseText: string | null }>(path);
        if (!stored?.responseText) continue;
        const parsed = parseRecoveryPlan(stored.responseText);
        const candidate = trial.candidates[stage];
        if (parsed.ok && candidate?.assignments && JSON.stringify(parsed.assignments) !== JSON.stringify(candidate.assignments)) {
          mismatches.push(`${scenario} ${name} ${stage} parse drift`);
        }
      }
    }
  }
}

writeJson(join(DATA, 'replay-validation.json'), {
  compared,
  mismatches,
  dateVerdicts,
  combinedVerdicts: combined,
  timeConflictUnevaluated,
});
console.log(JSON.stringify({ compared, mismatches: mismatches.length, dateVerdicts, combined, timeConflictUnevaluated }));
