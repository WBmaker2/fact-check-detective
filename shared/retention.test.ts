import { describe, expect, it } from 'vitest';
import { isOlderThan, retentionCutoff } from './retention';

describe('보존 기간 계산', () => {
  const now = Date.UTC(2026, 10, 30, 12, 0, 0);

  it('30일 기준 경계가 맞다', () => {
    expect(retentionCutoff(30, now).toISOString()).toBe('2026-10-31T12:00:00.000Z');
    expect(isOlderThan(new Date(now - 30 * 24 * 60 * 60 * 1000 - 1), 30, now)).toBe(true);
    expect(isOlderThan(new Date(now - 30 * 24 * 60 * 60 * 1000 + 1), 30, now)).toBe(false);
  });

  it('90일 기준도 같은 방식으로 계산한다', () => {
    expect(retentionCutoff(90, now).toISOString()).toBe('2026-09-01T12:00:00.000Z');
  });
});
