export function logEvent(event: {
  fn: string;
  requestId: string;
  uid?: string;
  durationMs?: number;
  code?: string;
  meta?: Record<string, unknown>;
}): void {
  console.log(
    JSON.stringify({
      severity: event.code ? 'WARNING' : 'INFO',
      ...event,
      at: new Date().toISOString(),
    }),
  );
}
