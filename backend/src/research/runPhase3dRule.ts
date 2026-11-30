/**
 * Scores the unchanged rule planner on the frozen phase 3D tasks.
 * It does not edit that dataset, the planner, or the phase 3B log.
 *
 * From backend/:
 *   npx tsx src/research/runPhase3dRule.ts --recorded-at 2026-11-27T23:57:00.000Z
 */

import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import type { ProgressSnapshot } from '../goals/progressSnapshot.js';
import type { RecoveryConstraints } from '../goals/verifyRecoveryPlan.js';
import { evaluateRuleTasks } from './experiment/ruleExperiment.js';
import type { RequiredRecoveryItem } from './experiment/requiredRecovery.js';

const EXPERIMENT_ID = 'phase3d-rule';
const USAGE = 'npx tsx src/research/runPhase3dRule.ts --recorded-at <ISO-8601 timestamp>';

type FrozenTask = {
  scenarioId: string;
  workloadBound: 'FEASIBLE' | 'INFEASIBLE' | 'NOT_EVALUABLE';
  snapshot: ProgressSnapshot;
  constraints: RecoveryConstraints;
  requiredRecovery: RequiredRecoveryItem[];
};

function main() {
  const recordedAt = flag('--recorded-at');
  if (!recordedAt) {
    console.error(`Missing --recorded-at.\n${USAGE}`);
    process.exitCode = 1;
    return;
  }
  const frozen = JSON.parse(readFileSync(join('research-output', 'phase3d', 'phase3d-scenarios.tasks.json'), 'utf8')) as {
    tasks: FrozenTask[];
  };
  const tasks = frozen.tasks.map(task => ({
    scenarioId: task.scenarioId,
    snapshot: task.snapshot,
    constraints: task.constraints,
    expectedVerdict: null,
    requiredRecovery: task.requiredRecovery,
  }));
  const run = evaluateRuleTasks(tasks, { recordedAt, experimentId: EXPERIMENT_ID });
  const bounds = new Map(frozen.tasks.map(task => [task.scenarioId, task.workloadBound]));
  const results = run.results.map(result => {
    const task = frozen.tasks.find(item => item.scenarioId === result.scenarioId);
    const durations = (task?.snapshot.steps ?? []).map(step => ({ stepId: step.id, taskDurationMinutes: step.taskDurationMinutes }));
    const requiredIds = new Set(task?.requiredRecovery.map(item => item.stepId));
    const requiredDurationsKnown = durations.some(step => requiredIds.has(step.stepId) && step.taskDurationMinutes != null);
    return {
      ...result,
      datasetWorkloadBound: bounds.get(result.scenarioId) ?? null,
      stepDurations: durations,
      durationReadFromSnapshot: false,
      incompatibility: result.missing.includes('missing_activity_duration') && requiredDurationsKnown
        ? 'planner_ignores_taskDurationMinutes'
        : null,
    };
  });
  const directory = join('research-output', 'phase3d');
  mkdirSync(directory, { recursive: true });
  const resultsPath = join(directory, `${EXPERIMENT_ID}.results.jsonl`);
  const summaryPath = join(directory, `${EXPERIMENT_ID}.summary.json`);
  writeFileSync(resultsPath, `${results.map(result => JSON.stringify(result)).join('\n')}\n`);
  const summary = {
    ...run.summary,
    durationReadFromSnapshot: false,
    ignoredKnownDurations: results.filter(result => result.incompatibility != null).map(result => result.scenarioId),
    datasetBounds: {
      FEASIBLE: results.filter(result => result.datasetWorkloadBound === 'FEASIBLE').length,
      INFEASIBLE: results.filter(result => result.datasetWorkloadBound === 'INFEASIBLE').length,
      NOT_EVALUABLE: results.filter(result => result.datasetWorkloadBound === 'NOT_EVALUABLE').length,
    },
    scenarios: results.map(result => ({
      scenarioId: result.scenarioId,
      datasetWorkloadBound: result.datasetWorkloadBound,
      plannerOutcome: result.plannerOutcome,
      reasons: result.reasons,
      missing: result.missing,
      verifierVerdict: result.verifierVerdict,
      violationCodes: result.violationCodes,
      recoveryClass: result.recoveryClass,
      rawCovered: result.rawCovered,
      required: result.required,
      verifiedCovered: result.verifiedCovered,
      planningRuntimeMs: result.planningRuntimeMs,
      verificationRuntimeMs: result.verificationRuntimeMs,
      incompatibility: result.incompatibility,
    })),
  };
  writeFileSync(summaryPath, `${JSON.stringify(summary, null, 2)}\n`);
  process.stdout.write(
    [
      `experiment ${summary.experimentId}`,
      `scenarios ${summary.scenarios.length}`,
      `PLAN_GENERATED ${summary.planner.PLAN_GENERATED}`,
      `INSUFFICIENT_INFORMATION ${summary.planner.INSUFFICIENT_INFORMATION}`,
      `INFEASIBLE ${summary.planner.INFEASIBLE}`,
      `SEARCH_FAILED ${summary.planner.SEARCH_FAILED}`,
      `ignored known durations ${summary.ignoredKnownDurations.length}`,
      `results ${resultsPath}`,
      `summary ${summaryPath}`,
      '',
    ].join('\n')
  );
}

function flag(name: string): string | undefined {
  const index = process.argv.indexOf(name);
  if (index === -1) return undefined;
  const value = process.argv[index + 1];
  if (!value || value.startsWith('--')) return undefined;
  return value;
}

main();
