export function retentionCutoff(days: number, now = Date.now()): Date {
  return new Date(now - days * 24 * 60 * 60 * 1000);
}

export function isOlderThan(value: Date, days: number, now = Date.now()): boolean {
  return value.getTime() < retentionCutoff(days, now).getTime();
}
