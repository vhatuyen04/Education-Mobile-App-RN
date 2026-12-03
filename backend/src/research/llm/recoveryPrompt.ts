/**
 * Direct-context prompt. The user message is the frozen task JSON.
 * Duration and start time are described as proposals, never as stored facts.
 * expectedVerdict from manual scenarios is not included.
 */

import { createHash } from 'node:crypto';

import type { ProgressSnapshot } from '../../goals/progressSnapshot.js';
import type { RecoveryConstraints, RecoveryPlan } from '../../goals/verifyRecoveryPlan.js';
import type { RequiredRecoveryItem } from '../experiment/requiredRecovery.js';
import type { LlmMessage } from './llmClient.js';
import { buildSchedulingContext } from './schedulingContext.js';

export const PROMPT_VERSION = 'tdk-recovery-prompt-v8';

export type RecoveryTaskView = {
  scenarioId: string;
  snapshot: ProgressSnapshot;
  constraints: RecoveryConstraints;
  requiredRecovery: RequiredRecoveryItem[];
};

export const RECOVERY_SYSTEM_PROMPT = [
  'You assign recovery dates for one goal. Return only one JSON object.',
  'Schema: {"feasibility":"FEASIBLE"|"INFEASIBLE"|"NOT_EVALUABLE","assignments":[{"itemId":"R1","recoveryDate":"YYYY-MM-DD"}]}',
  'Full recovery assigns each schedulingContext.required itemId exactly once. Use only those itemIds. Do not copy DONE dates or other scheduled activities.',
  'Use feasibility NOT_EVALUABLE when a duration, deadline, weekday, or schedule is null or ambiguous, or when availability is explicitly null. Do not invent those values.',
  'The same step cannot occur twice on one date.',
  'An omitted availability field is not unspecified. Do not use NOT_EVALUABLE only because availability is absent. Explicit null availability is unspecified, not an empty block list.',
  'Do not schedule a recovery on an archived step. Do not treat two steps as the same step because their titles or descriptions match.',
  'eligibleDates lists dates that satisfy the deadline and availability. candidateDates lists remainingMinutes after existing workload. null means that value is unknown. Do not invent a date, limit, or duration, and do not treat the lists as a chosen plan.',
  'DONE means a self-report, not verified achievement.',
].join('\n');

export function snapshotHash(snapshot: ProgressSnapshot): string {
  return createHash('sha256').update(JSON.stringify(snapshot)).digest('hex');
}

export function buildInitialMessages(task: RecoveryTaskView): LlmMessage[] {
  return [
    { role: 'system', content: RECOVERY_SYSTEM_PROMPT },
    { role: 'user', content: JSON.stringify(taskContext(task)) },
  ];
}

export function buildRevisionMessages(input: {
  task: RecoveryTaskView;
  previousRaw: string;
  previousPlan: RecoveryPlan | null;
  parseErrors: string[];
  verifierVerdict: string | null;
  violationCodes: string[];
  violationMessages: string[];
  notEvaluated: string[];
  notEvaluatedMessages: string[];
  uncovered: RequiredRecoveryItem[];
}): LlmMessage[] {
  return [
    ...buildInitialMessages(input.task),
    { role: 'assistant', content: input.previousRaw },
    {
      role: 'user',
      content: JSON.stringify({
        promptVersion: PROMPT_VERSION,
        kind: 'revision',
        instruction:
          'Return one corrected JSON object with feasibility and assignments of itemId and recoveryDate. Assign each itemId once. The same step cannot occur twice on one date. Do not copy DONE dates or other activities. Do not invent a limit, deadline, weekday, availability, or duration. null eligibleDates or remainingMinutes stay unknown. An omitted availability field is not null.',
        parseErrors: input.parseErrors,
        verifierVerdict: input.verifierVerdict,
        violationCodes: input.violationCodes,
        violationMessages: input.violationMessages,
        notEvaluated: input.notEvaluated,
        notEvaluatedMessages: input.notEvaluatedMessages,
        uncoveredRequiredRecovery: input.uncovered,
        previousPlan: input.previousPlan,
      }),
    },
  ];
}

function taskContext(task: RecoveryTaskView) {
  const snapshot = task.snapshot;
  const limit = task.constraints.dailyWorkloadLimitMinutes;
  return {
    promptVersion: PROMPT_VERSION,
    kind: 'initial',
    scenarioId: task.scenarioId,
    constraints: {
      dailyWorkloadLimitMinutes: typeof limit === 'number' ? limit : null,
      ...(task.constraints.availability !== undefined ? { availability: task.constraints.availability } : {}),
    },
    schedulingContext: buildSchedulingContext(task),
    snapshot,
  };
}
