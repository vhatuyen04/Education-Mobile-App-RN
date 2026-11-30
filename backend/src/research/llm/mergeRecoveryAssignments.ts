/**
 * Builds the verifier plan from recovery assignments.
 * Completed DONE dates of an assigned step are copied. Occurrences of steps
 * that are neither required nor assigned are copied unchanged. Invalid
 * assignments produce no plan.
 */

import type { ProgressSnapshot } from '../../goals/progressSnapshot.js';
import type { RecoveryPlan } from '../../goals/verifyRecoveryPlan.js';
import type { RequiredRecoveryItem } from '../experiment/requiredRecovery.js';
import type { RecoveryAssignment } from './parseRecoveryPlan.js';

export function mergeRecoveryAssignments(input: {
  goalId: string;
  snapshot: ProgressSnapshot;
  requiredRecovery: RequiredRecoveryItem[];
  assignments: RecoveryAssignment[];
}): { ok: true; plan: RecoveryPlan } | { ok: false; errors: string[] } {
  const stepIds = new Set(input.snapshot.steps.map(step => step.id));
  const requiredKeys = new Set(input.requiredRecovery.map(item => `${item.stepId}|${item.missedDate}`));
  const errors: string[] = [];
  for (const assignment of input.assignments) {
    if (!stepIds.has(assignment.stepId)) errors.push(`unknown_step:${assignment.stepId}`);
    else if (!requiredKeys.has(`${assignment.stepId}|${assignment.missedDate}`)) {
      errors.push(`unknown_recovery:${assignment.stepId}|${assignment.missedDate}`);
    }
  }
  if (errors.length > 0) return { ok: false, errors };

  const assignedSteps = new Set(input.assignments.map(item => item.stepId));
  const requiredSteps = new Set(input.requiredRecovery.map(item => item.stepId));
  const activities: RecoveryPlan['activities'] = [];
  for (const occurrence of input.snapshot.occurrences) {
    const assigned = assignedSteps.has(occurrence.stepId);
    const unaffected = !assigned && !requiredSteps.has(occurrence.stepId);
    const keepDone = assigned && occurrence.status === 'DONE';
    const keepUnaffected = unaffected && (occurrence.status === 'DONE' || occurrence.status === 'TODO' || occurrence.status === 'FUTURE');
    if (!keepDone && !keepUnaffected) continue;
    activities.push(activity(`preserve:${occurrence.stepId}:${occurrence.date}`, occurrence.stepId, occurrence.date, input.snapshot));
  }
  for (const assignment of input.assignments) {
    activities.push(
      activity(`recover:${assignment.stepId}:${assignment.missedDate}`, assignment.stepId, assignment.recoveryDate, input.snapshot)
    );
  }
  activities.sort((left, right) => left.date.localeCompare(right.date) || left.activityId.localeCompare(right.activityId));
  return { ok: true, plan: { goalId: input.goalId, activities } };
}

function activity(activityId: string, stepId: string, date: string, snapshot: ProgressSnapshot): RecoveryPlan['activities'][number] {
  const duration = snapshot.steps.find(step => step.id === stepId)?.taskDurationMinutes;
  const known = typeof duration === 'number' && Number.isInteger(duration) && duration > 0;
  return { activityId, stepId, date, ...(known ? { durationMinutes: duration } : {}) };
}
