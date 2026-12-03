/**
 * Verify solver assignments with the frozen verifier.
 * Track P assignments are checked on the product shadow projection and are
 * rejected when they use a date the original step already occupies.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

import type { ProgressSnapshot } from '../../../src/goals/progressSnapshot.js';
import { verifyRecoveryPlan, type RecoveryConstraints, type RecoveryPlan } from '../../../src/goals/verifyRecoveryPlan.js';

type Request = {
  scenarioId: string;
  track: 'F' | 'P';
  assignments: Array<{ stepId: string; missedDate: string; recoveryDate: string }> | null;
};

const [plannerDir, requestsPath, outPath] = process.argv.slice(2);
const requests = JSON.parse(readFileSync(requestsPath, 'utf8')) as Request[];
const output = requests.map(request => {
  if (request.assignments == null) return { scenarioId: request.scenarioId, track: request.track, checked: false };
  const planner = JSON.parse(readFileSync(resolve(plannerDir, `${request.scenarioId}.json`), 'utf8'));
  const snapshot = planner.snapshot as ProgressSnapshot;
  const summary = request.track === 'F'
    ? checkOriginal(snapshot, planner.trackF.constraints, planner.trackF.requiredRecovery, request.assignments)
    : checkProduct(snapshot, planner.trackP, request.assignments);
  return { scenarioId: request.scenarioId, track: request.track, checked: true, ...summary };
});
writeFileSync(outPath, JSON.stringify(output));

function checkOriginal(
  snapshot: ProgressSnapshot,
  constraints: RecoveryConstraints,
  required: Array<{ stepId: string; missedDate: string }>,
  assignments: Request['assignments'],
) {
  const minutes = new Map(snapshot.steps.map(step => [step.id, step.taskDurationMinutes]));
  const edited = new Set((assignments ?? []).map(item => item.stepId));
  const activities: RecoveryPlan['activities'] = [];
  for (const occurrence of snapshot.occurrences) {
    if (occurrence.status !== 'DONE' || !edited.has(occurrence.stepId)) continue;
    activities.push({
      activityId: `preserve:${occurrence.stepId}:${occurrence.date}`,
      stepId: occurrence.stepId,
      date: occurrence.date,
      durationMinutes: minutes.get(occurrence.stepId) ?? null,
    });
  }
  (assignments ?? []).forEach((item, index) => {
    activities.push({
      activityId: `recover:${item.stepId}:${item.missedDate}:${index}`,
      stepId: item.stepId,
      date: item.recoveryDate,
      durationMinutes: minutes.get(item.stepId) ?? null,
    });
  });
  return summarise(verifyRecoveryPlan(snapshot, { goalId: snapshot.goal.id, activities }, { ...constraints, workloadScope: 'all_dates', requiredRecovery: required }));
}

function checkProduct(snapshot: ProgressSnapshot, trackP, assignments: Request['assignments']) {
  const eligible = trackP.eligible as Array<{ stepId: string; missedDate: string }>;
  const occupied = new Map<string, Set<string>>();
  for (const row of [...snapshot.occurrences, ...snapshot.unscheduledCompletions, ...snapshot.completionsOutsideWindow]) {
    const dates = occupied.get(row.stepId) ?? new Set<string>();
    dates.add(row.date);
    occupied.set(row.stepId, dates);
  }
  const hits = (assignments ?? []).filter(item => occupied.get(item.stepId)?.has(item.recoveryDate));
  const sourceIds: string[] = [];
  for (const item of eligible ?? []) if (!sourceIds.includes(item.stepId)) sourceIds.push(item.stepId);
  const shadow = new Map(sourceIds.map((stepId, index) => [stepId, `recovery:${index}`]));
  const misses = new Set((eligible ?? []).map(item => `${item.stepId}|${item.missedDate}`));
  const projected = {
    ...snapshot,
    steps: [...snapshot.steps, ...snapshot.steps.filter(step => shadow.has(step.id)).map(step => ({ ...step, id: shadow.get(step.id)! }))],
    occurrences: snapshot.occurrences.map(row => misses.has(`${row.stepId}|${row.date}`) ? { ...row, stepId: shadow.get(row.stepId)! } : row),
  };
  const minutes = new Map(snapshot.steps.map(step => [step.id, step.taskDurationMinutes]));
  const activities = (assignments ?? []).map((item, index) => ({
    activityId: `recover:${item.stepId}:${item.missedDate}:${index}`,
    stepId: shadow.get(item.stepId) ?? item.stepId,
    date: item.recoveryDate,
    durationMinutes: minutes.get(item.stepId) ?? null,
  }));
  const required = (assignments ?? []).map(item => ({ stepId: shadow.get(item.stepId) ?? item.stepId, missedDate: item.missedDate }));
  const constraints = { ...trackP.constraints, workloadScope: 'recovery_dates' as const, requiredRecovery: required };
  const summary = summarise(verifyRecoveryPlan(projected, { goalId: snapshot.goal.id, activities }, constraints));
  if (hits.length) {
    summary.dateVerdict = 'FAIL';
    summary.violationCodes = [...summary.violationCodes, 'SAME_STEP_DATE_OCCUPIED'];
  }
  return summary;
}

function summarise(result: ReturnType<typeof verifyRecoveryPlan>) {
  return {
    verdict: result.verdict,
    dateVerdict: result.dateVerdict,
    timeVerdict: result.timeVerdict,
    violationCodes: [...new Set(result.violations.map(item => item.code))],
    notEvaluated: result.notEvaluated.map(item => item.code),
  };
}
