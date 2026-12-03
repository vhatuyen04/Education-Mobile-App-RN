/**
 * Build frozen progress snapshots and verify construction certificates.
 * This script imports the frozen implementation and does not modify it.
 */
import { readFileSync, writeFileSync } from 'node:fs';

import { buildProgressSnapshot } from '../../../src/goals/progressSnapshot.js';
import { verifyRecoveryPlan, type RecoveryConstraints, type RecoveryPlan } from '../../../src/goals/verifyRecoveryPlan.js';
import { buildSchedulingContext } from '../../../src/research/llm/schedulingContext.js';

type Spec = {
  scenarioId?: string;
  asOf: string;
  pastHorizonDays: number;
  futureHorizonDays: number;
  goal: { id?: string; title: string; createdAt: string; deadline: string | null; completed: boolean; failedAt: string | null };
  steps: Array<Record<string, unknown>>;
  completions: Array<{ stepId: string; date: string }>;
  required: Array<{ stepId: string; missedDate: string }>;
  availabilityMode: 'omit' | 'null' | 'value';
  availability: RecoveryConstraints['availability'];
  dailyWorkloadLimitMinutes: number | null;
  omitDailyLimit: boolean;
  certificate: Array<{ stepId: string; missedDate: string; recoveryDate: string }> | null;
  trackPWitness: Array<{ stepId: string; missedDate: string; recoveryDate: string }> | null;
};

const [specsPath, outPath] = process.argv.slice(2);
const specs = JSON.parse(readFileSync(specsPath, 'utf8')) as Spec[];

const output = specs.map((spec, index) => {
  const snapshot = buildProgressSnapshot({
    goal: { ...spec.goal, id: spec.goal.id ?? spec.scenarioId ?? `pending-${index}` },
    steps: spec.steps as never,
    completions: spec.completions,
    asOf: spec.asOf,
    pastHorizonDays: spec.pastHorizonDays,
    futureHorizonDays: spec.futureHorizonDays,
  });
  const eligible = snapshot.occurrences
    .filter(row => row.date < snapshot.asOf && row.status === 'MISSED' && (snapshot.steps.find(step => step.id === row.stepId)?.lifecycle ?? 'active') === 'active')
    .sort((left, right) => left.date.localeCompare(right.date) || left.stepId.localeCompare(right.stepId))
    .map(row => ({ stepId: row.stepId, missedDate: row.date }));
  const trackFConstraints = constraintsFor(spec, 'all_dates', spec.required);
  const context = buildSchedulingContext({ snapshot, constraints: trackFConstraints, requiredRecovery: spec.required });
  return {
    scenarioId: spec.scenarioId ?? null,
    snapshot,
    eligible,
    eligibleCount: eligible.length,
    scopeRejected: eligible.length > 100,
    scheduleKnown: snapshot.steps.every(step => step.occurrenceStatus === 'scheduled'),
    candidateDates: context.candidateDates?.map(day => day.date) ?? null,
    certificate: spec.certificate == null ? null : checkTrackF(snapshot, spec, spec.certificate),
    witness: spec.trackPWitness == null ? null : checkTrackP(snapshot, eligible, spec, spec.trackPWitness),
  };
});

writeFileSync(outPath, JSON.stringify(output));

function constraintsFor(spec: Spec, scope: 'all_dates' | 'recovery_dates', required: Spec['required']): RecoveryConstraints {
  const constraints: RecoveryConstraints = { workloadScope: scope, requiredRecovery: required };
  if (!spec.omitDailyLimit) constraints.dailyWorkloadLimitMinutes = spec.dailyWorkloadLimitMinutes;
  if (spec.availabilityMode === 'null') constraints.availability = null;
  if (spec.availabilityMode === 'value') constraints.availability = spec.availability;
  return constraints;
}

function durations(snapshot: ReturnType<typeof buildProgressSnapshot>) {
  return new Map(snapshot.steps.map(step => [step.id, step.taskDurationMinutes]));
}

function checkTrackF(snapshot: ReturnType<typeof buildProgressSnapshot>, spec: Spec, assignments: NonNullable<Spec['certificate']>) {
  const minutes = durations(snapshot);
  const edited = new Set(assignments.map(item => item.stepId));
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
  assignments.forEach((item, itemIndex) => {
    activities.push({
      activityId: `recover:${item.stepId}:${item.missedDate}:${itemIndex}`,
      stepId: item.stepId,
      date: item.recoveryDate,
      durationMinutes: minutes.get(item.stepId) ?? null,
    });
  });
  const result = verifyRecoveryPlan(snapshot, { goalId: snapshot.goal.id, activities }, constraintsFor(spec, 'all_dates', spec.required));
  return summarise(result);
}

function checkTrackP(
  snapshot: ReturnType<typeof buildProgressSnapshot>,
  eligible: Array<{ stepId: string; missedDate: string }>,
  spec: Spec,
  assignments: NonNullable<Spec['trackPWitness']>,
) {
  const occupied = new Map<string, Set<string>>();
  for (const row of [...snapshot.occurrences, ...snapshot.unscheduledCompletions, ...snapshot.completionsOutsideWindow]) {
    const dates = occupied.get(row.stepId) ?? new Set<string>();
    dates.add(row.date);
    occupied.set(row.stepId, dates);
  }
  const occupiedHit = assignments.filter(item => occupied.get(item.stepId)?.has(item.recoveryDate));
  const sourceIds: string[] = [];
  for (const item of eligible) if (!sourceIds.includes(item.stepId)) sourceIds.push(item.stepId);
  const shadow = new Map(sourceIds.map((stepId, index) => [stepId, `recovery:${index}`]));
  const misses = new Set(eligible.map(item => `${item.stepId}|${item.missedDate}`));
  const projected = {
    ...snapshot,
    steps: [
      ...snapshot.steps,
      ...snapshot.steps.filter(step => shadow.has(step.id)).map(step => ({ ...step, id: shadow.get(step.id)! })),
    ],
    occurrences: snapshot.occurrences.map(row => misses.has(`${row.stepId}|${row.date}`)
      ? { ...row, stepId: shadow.get(row.stepId)! }
      : row),
  };
  const required = assignments.map(item => ({ stepId: shadow.get(item.stepId)!, missedDate: item.missedDate }));
  const minutes = durations(snapshot);
  const activities = assignments.map((item, index) => ({
    activityId: `recover:${item.stepId}:${item.missedDate}:${index}`,
    stepId: shadow.get(item.stepId)!,
    date: item.recoveryDate,
    durationMinutes: minutes.get(item.stepId) ?? null,
  }));
  const result = verifyRecoveryPlan(projected, { goalId: snapshot.goal.id, activities }, constraintsFor(spec, 'recovery_dates', required));
  const summary = summarise(result);
  if (occupiedHit.length) {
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
    violationCodes: result.violations.map(item => item.code),
    notEvaluated: result.notEvaluated.map(item => item.code),
  };
}
