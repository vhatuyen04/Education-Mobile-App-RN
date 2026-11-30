/**
 * Scores the unchanged rule planner on the frozen phase 3E tasks.
 * Passes stored availability and requiredRecovery through. It does not edit
 * the dataset, the planner, the verifier, or earlier phase outputs.
 *
 * From backend/:
 *   npx tsx src/research/runPhase3eRule.ts --recorded-at 2026-11-28T02:50:00.000Z
 */

import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
import { join } from 'node:path';

import type { ProgressSnapshot } from '../goals/progressSnapshot.js';
import { verifyRecoveryPlan, type RecoveryConstraints, type RecoveryPlan } from '../goals/verifyRecoveryPlan.js';
import { planRuleRecovery, type PlannerOutcome } from './rulePlanner.js';
import { measureRecoveryCoverage } from './experiment/coverage.js';
import { dateLevelRecord } from './experiment/experimentRunner.js';
import { classifyVerifiedRecovery, type RecoveryClass } from './experiment/ruleExperiment.js';
import { assertRecordedAt } from './experiment/experimentRunner.js';
import type { RequiredRecoveryItem } from './experiment/requiredRecovery.js';

const EXPERIMENT_ID = 'phase3e-rule';
const USAGE = 'npx tsx src/research/runPhase3eRule.ts --recorded-at <ISO-8601 timestamp>';
const DATE_CODES = ['PLAN_SHAPE', 'STEP_IDS', 'PRESERVE_DONE', 'NOT_IN_PAST', 'DEADLINE', 'WORKLOAD', 'SCHEDULE_KNOWN', 'STEP_DURATION', 'AVAILABILITY', 'REQUIRED_RECOVERY'];

type Expected = 'FEASIBLE' | 'INFEASIBLE' | 'NOT_EVALUABLE';
type Predicted = Expected | 'SEARCH_FAILED';

type FrozenTask = {
  scenarioId: string;
  expectedFeasibility: Expected;
  unverified: string[];
  requiresBacktracking: boolean;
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
  const frozen = JSON.parse(readFileSync(join('research-output', 'phase3e', 'phase3e-scenarios.tasks.json'), 'utf8')) as {
    tasks: FrozenTask[];
  };
  const results = frozen.tasks.map(task => scoreTask(task, assertRecordedAt(recordedAt)));
  const directory = join('research-output', 'phase3e');
  mkdirSync(directory, { recursive: true });
  const resultsPath = join(directory, `${EXPERIMENT_ID}.results.jsonl`);
  const summaryPath = join(directory, `${EXPERIMENT_ID}.summary.json`);
  writeFileSync(resultsPath, `${results.map(result => JSON.stringify(result)).join('\n')}\n`);
  const summary = summarize(recordedAt, results);
  writeFileSync(summaryPath, `${JSON.stringify(summary, null, 2)}\n`);
  process.stdout.write(
    [
      `experiment ${summary.experimentId}`,
      `scenarios ${summary.scenarios}`,
      `matches ${summary.feasibilityMatches}`,
      `discrepancies ${summary.discrepancies.length}`,
      `PLAN_GENERATED ${summary.planner.PLAN_GENERATED}`,
      `INSUFFICIENT_INFORMATION ${summary.planner.INSUFFICIENT_INFORMATION}`,
      `INFEASIBLE ${summary.planner.INFEASIBLE}`,
      `SEARCH_FAILED ${summary.planner.SEARCH_FAILED}`,
      `max planning ms ${summary.maxPlanningRuntimeMs}`,
      `results ${resultsPath}`,
      `summary ${summaryPath}`,
      '',
    ].join('\n')
  );
}

function scoreTask(task: FrozenTask, recordedAt: string) {
  const constraints: RecoveryConstraints = {
    dailyWorkloadLimitMinutes: task.constraints.dailyWorkloadLimitMinutes ?? null,
    availability: task.constraints.availability,
    requiredRecovery: task.requiredRecovery,
  };
  const started = performance.now();
  const planned = planRuleRecovery({
    snapshot: task.snapshot,
    requiredRecovery: task.requiredRecovery,
    constraints: {
      dailyWorkloadLimitMinutes: constraints.dailyWorkloadLimitMinutes,
      availability: constraints.availability,
    },
  });
  const planningRuntimeMs = roundMs(performance.now() - started);
  const predicted = predict(planned.outcome, planned.unplaced.length);
  let verifierVerdict: 'PASS' | 'FAIL' | 'UNKNOWN' | null = null;
  let violationCodes: string[] = [];
  let notEvaluated: string[] = [];
  let dateChecks: Record<string, string> = {};
  let dateLevelValid: boolean | null = null;
  let workloadByDate: Record<string, number> = {};
  let verificationRuntimeMs = 0;
  let rawCovered = 0;
  let recoveryClass: RecoveryClass = 'NOT_GENERATED';
  let verifiedCovered = 0;
  if (planned.plan) {
    const verifyStarted = performance.now();
    const verified = verifyRecoveryPlan(task.snapshot, planned.plan, constraints);
    verificationRuntimeMs = roundMs(performance.now() - verifyStarted);
    const dated = dateLevelRecord(verified);
    verifierVerdict = dated.verdict;
    violationCodes = dated.violationCodes;
    notEvaluated = dated.notEvaluated;
    dateChecks = Object.fromEntries(verified.checks.filter(check => check.code !== 'TIME_CONFLICT').map(check => [check.code, check.status]));
    dateLevelValid = DATE_CODES.every(code => dateChecks[code] == null || dateChecks[code] === 'PASS') && Object.values(dateChecks).every(status => status === 'PASS');
    workloadByDate = minutesByDate(planned.plan);
    const coverage = measureRecoveryCoverage({ asOf: task.snapshot.asOf, plan: planned.plan, requiredRecovery: task.requiredRecovery });
    rawCovered = coverage.covered.length;
    const classified = classifyVerifiedRecovery({ required: task.requiredRecovery.length, covered: rawCovered, verdict: dated.verdict });
    recoveryClass = classified.recoveryClass;
    verifiedCovered = classified.verifiedCovered;
  }
  return {
    experimentId: EXPERIMENT_ID,
    recordedAt,
    scenarioId: task.scenarioId,
    expectedFeasibility: task.expectedFeasibility,
    predictedFeasibility: predicted,
    feasibilityMatch: predicted === task.expectedFeasibility,
    requiresBacktracking: task.requiresBacktracking,
    plannerOutcome: planned.outcome,
    reasons: planned.reasons,
    missing: planned.missing,
    placed: planned.placed.length,
    unplaced: planned.unplaced.length,
    recoveryClass,
    required: task.requiredRecovery.length,
    rawCovered,
    verifiedCovered,
    verifierVerdict,
    violationCodes,
    notEvaluated,
    dateChecks,
    dateLevelValid,
    workloadByDate,
    planningRuntimeMs,
    verificationRuntimeMs,
  };
}

function predict(outcome: PlannerOutcome, unplaced: number): Predicted {
  if (outcome === 'INSUFFICIENT_INFORMATION') return 'NOT_EVALUABLE';
  if (outcome === 'INFEASIBLE') return 'INFEASIBLE';
  if (outcome === 'SEARCH_FAILED') return 'SEARCH_FAILED';
  return unplaced > 0 ? 'INFEASIBLE' : 'FEASIBLE';
}

function minutesByDate(plan: RecoveryPlan): Record<string, number> {
  const totals: Record<string, number> = {};
  for (const activity of plan.activities) {
    totals[activity.date] = (totals[activity.date] ?? 0) + (activity.durationMinutes ?? 0);
  }
  return totals;
}

function summarize(recordedAt: string, results: ReturnType<typeof scoreTask>[]) {
  const planner: Record<PlannerOutcome, number> = { PLAN_GENERATED: 0, INSUFFICIENT_INFORMATION: 0, INFEASIBLE: 0, SEARCH_FAILED: 0 };
  const verifier = { PASS: 0, FAIL: 0, UNKNOWN: 0, notRun: 0 };
  for (const result of results) {
    planner[result.plannerOutcome] += 1;
    if (result.verifierVerdict == null) verifier.notRun += 1;
    else verifier[result.verifierVerdict] += 1;
  }
  const discrepancies = results.filter(result => !result.feasibilityMatch).map(result => ({
    scenarioId: result.scenarioId,
    expectedFeasibility: result.expectedFeasibility,
    predictedFeasibility: result.predictedFeasibility,
    plannerOutcome: result.plannerOutcome,
    reasons: result.reasons,
    missing: result.missing,
    verifierVerdict: result.verifierVerdict,
  }));
  return {
    experimentId: EXPERIMENT_ID,
    recordedAt: assertRecordedAt(recordedAt),
    scenarios: results.length,
    planner,
    verifier,
    feasibilityMatches: results.length - discrepancies.length,
    discrepancies,
    maxPlanningRuntimeMs: Math.max(...results.map(result => result.planningRuntimeMs)),
    recovery: {
      FULL_RECOVERY: results.filter(result => result.recoveryClass === 'FULL_RECOVERY').length,
      PARTIAL_RECOVERY: results.filter(result => result.recoveryClass === 'PARTIAL_RECOVERY').length,
      NO_RECOVERY: results.filter(result => result.recoveryClass === 'NO_RECOVERY').length,
      NOT_GENERATED: results.filter(result => result.recoveryClass === 'NOT_GENERATED').length,
    },
  };
}

function roundMs(value: number): number {
  return Math.round(value * 1000) / 1000;
}

function flag(name: string): string | undefined {
  const index = process.argv.indexOf(name);
  if (index === -1) return undefined;
  const value = process.argv[index + 1];
  if (!value || value.startsWith('--')) return undefined;
  return value;
}

main();
