export function reminderInboxKey(id: string, data?: Record<string, unknown> | null): string {
  const scheduledForMs = Number(data?.scheduledForMs ?? NaN);
  const kind = String(data?.kind ?? '').trim();
  const entity = kind === 'step' && data?.stepId ? data.stepId : data?.eventId ?? data?.goalId ?? data?.stepId;
  const entityId = String(entity ?? '').trim();
  return kind && entityId && Number.isFinite(scheduledForMs)
    ? 'k:' + kind + '|id:' + entityId + '|t:' + Math.floor(scheduledForMs)
    : 'id:' + id;
}
