export function nextGoalStreak(
  user: { goalStreakDays: number },
  now: Date,
): { goalStreakDays: number; lastGoalCompletedAt: Date } {
  const prev = Number(user.goalStreakDays ?? 0);
  const goalStreakDays = (Number.isFinite(prev) ? Math.max(0, Math.floor(prev)) : 0) + 1;
  return { goalStreakDays, lastGoalCompletedAt: now };
}

export function clearedGoalStreak(): { goalStreakDays: 0 } {
  return { goalStreakDays: 0 };
}
