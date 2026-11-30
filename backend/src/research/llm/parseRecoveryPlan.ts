/**
 * Structural parse of recovery assignments. Unknown ids are checked when the
 * assignments are merged. Invalid assignments are not dropped or rewritten.
 */

export type PlanFeasibility = 'FEASIBLE' | 'INFEASIBLE' | 'NOT_EVALUABLE';

export type RecoveryAssignment = {
  stepId: string;
  missedDate: string;
  recoveryDate: string;
};

export type ItemAssignment = {
  itemId: string;
  recoveryDate: string;
};

export type PlanParseResult =
  | { ok: true; feasibility: PlanFeasibility; assignments: ItemAssignment[] }
  | { ok: false; errors: string[] };

export function parseRecoveryPlan(raw: string): PlanParseResult {
  let value: unknown;
  try {
    value = JSON.parse(extractJsonObject(raw));
  } catch {
    return { ok: false, errors: ['invalid_json'] };
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) return { ok: false, errors: ['plan_not_object'] };
  const row = value as Record<string, unknown>;
  const errors: string[] = [];
  const feasibility = row.feasibility;
  if (feasibility !== 'FEASIBLE' && feasibility !== 'INFEASIBLE' && feasibility !== 'NOT_EVALUABLE') errors.push('invalid_feasibility');
  if (!Array.isArray(row.assignments)) errors.push('missing_assignments');
  if (errors.length > 0 || !Array.isArray(row.assignments)) return { ok: false, errors };

  const assignments: ItemAssignment[] = [];
  const seen = new Set<string>();
  row.assignments.forEach((item, index) => {
    const prefix = `assignments[${index}]`;
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      errors.push(`${prefix}_not_object`);
      return;
    }
    const assignment = item as Record<string, unknown>;
    const itemId = typeof assignment.itemId === 'string' ? assignment.itemId.trim() : '';
    const recoveryDate = typeof assignment.recoveryDate === 'string' ? assignment.recoveryDate : '';
    if (!itemId) errors.push(`${prefix}.itemId`);
    if (!isCivilDate(recoveryDate)) errors.push(`${prefix}.recoveryDate`);
    if (errors.some(error => error.startsWith(prefix))) return;
    if (seen.has(itemId)) {
      errors.push(`${prefix}.duplicate`);
      return;
    }
    seen.add(itemId);
    assignments.push({ itemId, recoveryDate });
  });
  if (errors.length > 0) return { ok: false, errors };
  return { ok: true, feasibility: feasibility as PlanFeasibility, assignments };
}

export function mapRecoveryItems(
  required: Array<{ stepId: string; missedDate: string }>,
  assignments: ItemAssignment[]
): { ok: true; assignments: RecoveryAssignment[] } | { ok: false; errors: string[] } {
  const byId = new Map(required.map((item, index) => [`R${index + 1}`, item]));
  const errors: string[] = [];
  const mapped: RecoveryAssignment[] = [];
  for (const assignment of assignments) {
    const item = byId.get(assignment.itemId);
    if (!item) errors.push(`unknown_item:${assignment.itemId}`);
    else mapped.push({ stepId: item.stepId, missedDate: item.missedDate, recoveryDate: assignment.recoveryDate });
  }
  if (errors.length > 0) return { ok: false, errors };
  return { ok: true, assignments: mapped };
}

function isCivilDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

function extractJsonObject(raw: string): string {
  const trimmed = raw.trim().replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
  if (trimmed.startsWith('{')) return trimmed;
  const start = trimmed.indexOf('{');
  if (start < 0) return trimmed;
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let index = start; index < trimmed.length; index += 1) {
    const char = trimmed[index];
    if (inString) {
      if (escaped) escaped = false;
      else if (char === '\\') escaped = true;
      else if (char === '"') inString = false;
      continue;
    }
    if (char === '"') {
      inString = true;
      continue;
    }
    if (char === '{') depth += 1;
    else if (char === '}') {
      depth -= 1;
      if (depth === 0) return trimmed.slice(start, index + 1);
    }
  }
  return trimmed.slice(start);
}
