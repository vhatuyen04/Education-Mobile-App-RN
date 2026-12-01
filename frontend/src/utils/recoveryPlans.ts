import type { RecoveryCandidate, RecoveryLimits, RecoveryMove, RecoveryPlans, RecoveryWorkload } from '../api/auth';
import { realCivilDate } from './recurrence';

export type AvailabilityMode = 'UNSPECIFIED' | 'UNRESTRICTED' | 'RESTRICTED';

export function recoveryLimits(mode: AvailabilityMode, weekdays: number[], dates: string, status: RecoveryWorkload['status'], minutes: string): RecoveryLimits {
  const count = Number(minutes);
  if (status === 'LIMITED' && (!/^\d+$/.test(minutes.trim()) || count > 1440)) {
    throw new Error('Enter a daily limit from 0 to 1440 minutes.');
  }
  const workload: RecoveryWorkload = status === 'LIMITED' ? { status, minutes: count } : { status };
  if (mode === 'UNSPECIFIED') {
    return {
      availability: null,
      ...(workload.status === 'LIMITED' && { dailyWorkloadLimitMinutes: workload.minutes }),
      ...(workload.status === 'UNRESTRICTED' && { unrestrictedWorkload: true }),
    };
  }
  const unavailableDates = mode === 'RESTRICTED' ? dates.split(/[\s,]+/).filter(Boolean).map(realCivilDate) : [];
  if (unavailableDates.some(date => date === null) || new Set(unavailableDates).size > 366) {
    throw new Error('Enter up to 366 valid unavailable dates in YYYY-MM-DD format.');
  }
  if (mode === 'RESTRICTED' && !weekdays.length && !unavailableDates.length) {
    throw new Error('Choose an unavailable weekday or date, or select All dates available.');
  }
  return {
    availability: {
      unavailableWeekdays: mode === 'RESTRICTED' ? weekdays : [],
      unavailableDates: [...new Set(unavailableDates.filter(date => date !== null))],
      workload,
    },
  };
}

export function recoveryChoices(result: RecoveryPlans) {
  const complete = (candidate: RecoveryCandidate) => candidate.moves.length > 0 &&
    candidate.moves.length === result.eligible.length && candidate.verification.violationCodes.length === 0;
  return {
    verified: result.candidates.filter(candidate => complete(candidate) && candidate.verification.dateVerdict === 'PASS' &&
      candidate.verification.verifiedCoverage.covered === result.eligible.length),
    provisional: result.provisional.filter(candidate => complete(candidate) && candidate.verification.dateVerdict === 'UNKNOWN' &&
      candidate.verification.rawCoverage.covered === result.eligible.length),
  };
}

export function recoveryDays(moves: RecoveryMove[]) {
  const byDay = new Map<string, RecoveryMove[]>();
  for (const move of moves) {
    const day = byDay.get(move.recoveryDate) ?? [];
    day.push(move);
    byDay.set(move.recoveryDate, day);
  }
  return [...byDay].sort(([a], [b]) => a.localeCompare(b));
}

export function recoveryWasApplied(expected: RecoveryMove[], current: RecoveryMove[]) {
  return expected.length > 0 && expected.every(move => current.some(row => row.stepId === move.stepId &&
    row.missedDate === move.missedDate && row.recoveryDate === move.recoveryDate));
}
