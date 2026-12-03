const inFlight = new Map<string, number>();

export function acquirePlannerSlot(userId: string) {
  const current = inFlight.get(userId) ?? 0;
  if (current >= 1) return false;
  inFlight.set(userId, current + 1);
  return true;
}

export function releasePlannerSlot(userId: string) {
  const current = inFlight.get(userId) ?? 0;
  if (current <= 1) inFlight.delete(userId);
  else inFlight.set(userId, current - 1);
}

export async function withPlannerSlot<T>(userId: string, run: () => Promise<T>): Promise<T | undefined> {
  if (!acquirePlannerSlot(userId)) return undefined;
  try {
    return await run();
  } finally {
    releasePlannerSlot(userId);
  }
}
