import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import type { ProgressSnapshot } from '../goals/progressSnapshot.js';
import { verifyRecoveryPlan, type RecoveryConstraints, type RecoveryPlan } from '../goals/verifyRecoveryPlan.js';
import { measureRecoveryCoverage } from './experiment/coverage.js';
import { assertRecordedAt, dateLevelRecord } from './experiment/experimentRunner.js';
import type { RequiredRecoveryItem } from './experiment/requiredRecovery.js';
import { mergeRecoveryAssignments } from './llm/mergeRecoveryAssignments.js';
import { mapRecoveryItems, parseRecoveryPlan, type RecoveryAssignment } from './llm/parseRecoveryPlan.js';
import { planRuleRecovery } from './rulePlanner.js';

const phases = ['phase3e', 'phase3f'] as const;
const root = 'research-output';
const version = 'task34.2';
const searchNodeLimit = 256;
const digests: Record<string, string> = {};

type Verdict = ReturnType<typeof dateLevelRecord>['verdict'];
type Task = {
  scenarioId: string;
  expectedFeasibility: string;
  snapshot: ProgressSnapshot;
  constraints: RecoveryConstraints;
  requiredRecovery: RequiredRecoveryItem[];
};
type HistoricalRow = {
  scenarioId: string;
  expectedFeasibility: string;
  predictedFeasibility?: string;
  modelFeasibility?: string | null;
  feasibilityMatch: boolean | null;
  verifierVerdict: Verdict | null;
  required: number;
  rawCovered: number;
  verifiedCovered: number;
  violationCodes: string[];
  notEvaluated?: string[];
  parseErrors?: string[];
  providerError?: string | null;
  stopReason?: string;
  reasons?: string[];
  searchNodes?: number;
};
type Reply = { scenarioId: string; rawResponse: string | null; parseErrors?: string[]; providerError?: string | null };
type Scores = {
  feasibility: string | null;
  feasibilityMatch: boolean | null;
  verdict: Verdict | 'UNAVAILABLE' | null;
  rawCovered: number | null;
  verifiedCovered: number | null;
  violationCodes: string[];
  notEvaluated: string[] | null;
};

function read(path: string) {
  const data = readFileSync(path);
  digests[path] = createHash('sha256').update(data).digest('hex');
  return data.toString('utf8');
}

function indexRows<T extends { scenarioId: string }>(text: string) {
  const rows = new Map<string, T>();
  for (const line of text.trim().split(/\r?\n/)) {
    const row = JSON.parse(line) as T;
    if (rows.has(row.scenarioId)) throw new Error('Duplicate scenario: ' + row.scenarioId);
    rows.set(row.scenarioId, row);
  }
  return rows;
}

function score(task: Task, plan: RecoveryPlan) {
  const result = verifyRecoveryPlan(task.snapshot, plan, { ...task.constraints, requiredRecovery: task.requiredRecovery });
  const date = dateLevelRecord(result);
  const rawCovered = measureRecoveryCoverage({ asOf: task.snapshot.asOf, plan, requiredRecovery: task.requiredRecovery }).covered.length;
  return {
    ...date,
    rawCovered,
    verifiedCovered: date.verdict === 'PASS' ? rawCovered : 0,
    workload: result.checks.find(check => check.code === 'WORKLOAD'),
    workloadViolations: result.violations.filter(item => item.code === 'WORKLOAD_EXCEEDED'),
  };
}

function civilDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(value);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function rebuild(task: Task, raw: string, version: number): RecoveryPlan {
  if (![4, 5, 6, 7, 8].includes(version)) throw new Error('unsupported_prompt_version');
  if (version === 8) {
    const parsed = parseRecoveryPlan(raw);
    if (!parsed.ok) throw new Error(parsed.errors.join(', '));
    const mapped = mapRecoveryItems(task.requiredRecovery, parsed.assignments);
    if (!mapped.ok) throw new Error(mapped.errors.join(', '));
    return merge(task, mapped.assignments);
  }
  const payload = JSON.parse(raw.trim().replace(/^\x60{3}(?:json)?\s*/i, '').replace(/\s*\x60{3}$/, ''));
  if (version === 4 || version === 5) {
    if (typeof payload.plan?.goalId !== 'string' || !Array.isArray(payload.plan.activities)) throw new Error('missing_full_plan');
    return payload.plan;
  }
  if (!Array.isArray(payload.assignments)) throw new Error('missing_assignments');
  const assignments: RecoveryAssignment[] = payload.assignments.map((item: RecoveryAssignment) => {
    if (typeof item?.stepId !== 'string' || !civilDate(item.missedDate) || !civilDate(item.recoveryDate)) {
      throw new Error('invalid_archived_assignment');
    }
    return { ...item, stepId: item.stepId.trim() };
  });
  return merge(task, assignments);
}

function merge(task: Task, assignments: RecoveryAssignment[]) {
  const merged = mergeRecoveryAssignments({
    goalId: task.snapshot.goal.id, snapshot: task.snapshot, requiredRecovery: task.requiredRecovery, assignments,
  });
  if (!merged.ok) throw new Error(merged.errors.join(', '));
  return merged.plan;
}

function runRule(task: Task) {
  const run = planRuleRecovery({
    snapshot: task.snapshot, requiredRecovery: task.requiredRecovery,
    constraints: task.constraints, maxSearchNodes: searchNodeLimit,
  });
  const feasibility = {
    PLAN_GENERATED: 'FEASIBLE', INFEASIBLE: 'INFEASIBLE',
    INSUFFICIENT_INFORMATION: 'NOT_EVALUABLE', SEARCH_FAILED: 'SEARCH_FAILED',
  }[run.outcome];
  const scored = run.plan && score(task, run.plan);
  const after: Scores = {
    feasibility, feasibilityMatch: feasibility === task.expectedFeasibility,
    verdict: scored?.verdict ?? null, rawCovered: scored?.rawCovered ?? 0, verifiedCovered: scored?.verifiedCovered ?? 0,
    violationCodes: scored?.violationCodes ?? [], notEvaluated: scored?.notEvaluated ?? [],
  };
  return {
    after,
    evidence: { plannerOutcome: run.outcome, reasons: run.reasons, missing: run.missing, searchNodes: run.searchNodes,
      searchNodeLimit, plan: run.plan, workload: scored?.workload, workloadViolations: scored?.workloadViolations },
  };
}

function replay(task: Task, old: HistoricalRow, before: Scores, reply: Reply | undefined, prompt: number) {
  const unavailable = (reason: string) => ({
    after: { ...before, verdict: 'UNAVAILABLE' as const, rawCovered: null, verifiedCovered: null, violationCodes: [], notEvaluated: null },
    evidence: { status: 'unavailable', reason },
  });
  if (!reply) return unavailable('missing_response_row');
  if (reply.providerError || old.providerError) return unavailable('provider_error_no_candidate');
  if (reply.parseErrors?.length || old.parseErrors?.length) return unavailable('historically_rejected_response');
  if (old.verifierVerdict == null) {
    const reason = old.stopReason === 'infeasible_deadline' ? 'deterministic_deadline_precheck' : 'no_historical_candidate';
    return { after: before, evidence: { status: 'not_run', reason } };
  }
  if (!reply.rawResponse) return unavailable('missing_raw_response');
  try {
    const plan = rebuild(task, reply.rawResponse, prompt);
    const { workload, workloadViolations, ...scored } = score(task, plan);
    if (scored.rawCovered !== before.rawCovered) {
      return unavailable('reconstructed_raw_coverage_differs (' + before.rawCovered + ' vs ' + scored.rawCovered + ')');
    }
    return {
      after: { ...before, ...scored } satisfies Scores,
      evidence: { status: 'reverified', workload, workloadViolations },
    };
  } catch (error) {
    return unavailable('candidate_reconstruction_failed: ' + (error instanceof Error ? error.message : String(error)));
  }
}

function summarize(rows: Scores[], required: number, unavailableRequired = 0) {
  const verifier = { PASS: 0, FAIL: 0, UNKNOWN: 0, notRun: 0, unavailable: 0 };
  let verified = 0;
  let feasibilityMatches = 0;
  let labelled = 0;
  for (const row of rows) {
    if (row.feasibility !== null) labelled++;
    if (row.feasibilityMatch) feasibilityMatches++;
    if (row.verdict === null) verifier.notRun++;
    else if (row.verdict === 'UNAVAILABLE') verifier.unavailable++;
    else verifier[row.verdict]++;
    verified += row.verifiedCovered ?? 0;
  }
  return {
    feasibilityMatches, scenarios: rows.length, labelled,
    verifier, verifiedCoverage: {
      covered: verified, required,
      unverifiableItems: unavailableRequired,
      exact: unavailableRequired === 0,
    },
  };
}

function unique(codes: string[]) {
  return [...new Set(codes)].sort();
}

function diff(before: Scores, after: Scores) {
  if (after.verdict === 'UNAVAILABLE') return ['replayAvailability'];
  const fields: string[] = [];
  if (before.feasibility !== after.feasibility) fields.push('feasibility');
  if (before.verdict !== after.verdict) fields.push('verdict');
  if (before.verifiedCovered !== after.verifiedCovered) fields.push('verifiedCoverage');
  if (before.rawCovered !== after.rawCovered) fields.push('rawCoverage');
  if (JSON.stringify(unique(before.violationCodes)) !== JSON.stringify(unique(after.violationCodes))) fields.push('violationCodes');
  if (before.notEvaluated && after.notEvaluated &&
      JSON.stringify(unique(before.notEvaluated)) !== JSON.stringify(unique(after.notEvaluated))) fields.push('notEvaluated');
  return fields;
}

function runPhase(phase: typeof phases[number]) {
  const dir = join(root, phase);
  const dataset = join(dir, phase + '-scenarios.tasks.json');
  const { tasks } = JSON.parse(read(dataset)) as { tasks: Task[] };
  const names = [phase + '-rule-v3', ...readdirSync(dir).filter(name => name.endsWith('.responses.jsonl')).map(name => name.replace('.responses.jsonl', ''))];
  return names.map((name, index) => {
    const resultsFile = join(dir, name + '.results.jsonl');
    const historical = indexRows<HistoricalRow>(read(resultsFile));
    const summaryFile = join(dir, name + '.summary.json');
    const original = JSON.parse(read(summaryFile));
    const { promptVersion, model, recordedAt: originalRecordedAt } = original;
    const responsesFile = index === 0 ? null : join(dir, name + '.responses.jsonl');
    const replies = responsesFile ? indexRows<Reply>(read(responsesFile)) : null;
    const prompt = Number(promptVersion?.match(/v(\d+)$/)?.[1]);
    if (historical.size !== tasks.length) throw new Error('Historical scenario count mismatch: ' + name);
    const rows = tasks.map(task => {
      const old = historical.get(task.scenarioId);
      if (!old || old.required !== task.requiredRecovery.length || old.expectedFeasibility !== task.expectedFeasibility) {
        throw new Error('Historical task mismatch: ' + name + '/' + task.scenarioId);
      }
      const before: Scores = {
        feasibility: old.modelFeasibility ?? old.predictedFeasibility ?? null, feasibilityMatch: old.feasibilityMatch,
        verdict: old.verifierVerdict, rawCovered: old.rawCovered, verifiedCovered: old.verifiedCovered,
        violationCodes: old.violationCodes, notEvaluated: old.notEvaluated ?? null,
      };
      const rule = index === 0 ? runRule(task) : null;
      const { after, evidence } = rule ?? replay(task, old, before, replies?.get(task.scenarioId), prompt);
      const changed = diff(before, after);
      if (rule && old.reasons && JSON.stringify(unique(old.reasons)) !== JSON.stringify(unique(rule.evidence.reasons))) {
        changed.push('plannerReasons');
      }
      if (rule && old.searchNodes !== undefined && old.searchNodes !== rule.evidence.searchNodes) changed.push('searchNodes');
      return {
        scenarioId: task.scenarioId, expectedFeasibility: task.expectedFeasibility, required: old.required,
        before, after, changed, historicalPlannerReasons: old.reasons,
        historicalSearchNodes: old.searchNodes, evidence,
      };
    });
    const required = rows.reduce((total, row) => total + row.required, 0);
    // Historically rejected and skipped replies contribute zero under the original scoring policy.
    const unavailableRequired = rows.filter(row => row.after.verdict === 'UNAVAILABLE' && row.before.verdict !== null)
      .reduce((total, row) => total + row.required, 0);
    const before = summarize(rows.map(row => row.before), required);
    const archivedCoverage = original.verifiedCoverage ?? original.coverage.verifiedCoverage;
    if (before.feasibilityMatches !== original.feasibilityMatches || before.scenarios !== original.scenarios ||
        before.verifiedCoverage.covered !== archivedCoverage.covered || required !== archivedCoverage.required ||
        Object.entries(original.verifier).some(([verdict, count]) => before.verifier[verdict as keyof typeof before.verifier] !== count)) {
      throw new Error('Archived summary does not match scenario rows: ' + name);
    }
    return {
      name, rows, summary: {
        name, model, promptVersion, originalRecordedAt, inputs: { dataset, resultsFile, responsesFile, summaryFile },
        before,
        after: summarize(rows.map(row => row.after), required, unavailableRequired),
        changes: rows.filter(row => row.changed.length).map(({ scenarioId, changed }) => ({ scenarioId, changed })),
      },
    };
  });
}

const timestamp = process.argv[2];
if (!timestamp) throw new Error('Usage: tsx src/research/revalidateTask34_2.ts <ISO timestamp> [--write]');
const recordedAt = assertRecordedAt(timestamp);
const runs = phases.flatMap(runPhase);
const summary = {
  version, recordedAt,
  sourceCommit: execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(),
  searchNodeLimit, modelCalls: 0, runs: runs.map(run => run.summary), inputSha256: digests,
};
if (process.argv[3] === '--write') {
  const destination = join(root, version);
  mkdirSync(destination);
  for (const run of runs) {
    writeFileSync(join(destination, run.name + '.revalidated.results.jsonl'), run.rows.map(row => JSON.stringify(row)).join('\n') + '\n', { flag: 'wx' });
  }
  writeFileSync(join(destination, 'summary.json'), JSON.stringify(summary, null, 2) + '\n', { flag: 'wx' });
}
for (const run of runs) {
  const { name, summary: { before, after, changes } } = run;
  console.log(JSON.stringify({ name, before, after, changes }));
  for (const row of run.rows.filter(row => row.changed.length)) {
    const { plan: _plan, ...evidence } = row.evidence as typeof row.evidence & { plan?: RecoveryPlan };
    console.log(JSON.stringify({ ...row, evidence }));
  }
}
