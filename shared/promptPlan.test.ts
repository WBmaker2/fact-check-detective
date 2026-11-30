import { describe, expect, it } from 'vitest';
import { buildClaimPlan } from './promptPlan';
import type { ErrorType } from './contracts/case';

describe('AI 주장 구성표', () => {
  it('4학년은 거짓 2·참 2, 학년별 유형을 지킨다', () => {
    const result = buildClaimPlan({
      grade: 4,
      sourceCount: 3,
      errorTypes: ['factual_error', 'fabricated_quote'],
    });
    expect(result.falseCount).toBe(2);
    expect(result.trueCount).toBe(2);
    expect(result.plan).toHaveLength(4);
    expect(result.plan[0]).toContain('isFalse=true');
    expect(result.plan[0]).toContain('factual_error');
    expect(result.plan[1]).toContain('isFalse=false');
    expect(result.plan[2]).toContain('fabricated_quote');
  });

  it('5학년은 거짓 3·참 2', () => {
    const result = buildClaimPlan({
      grade: 5,
      sourceCount: 4,
      errorTypes: ['source_distortion', 'factual_error', 'false_causation'],
    });
    expect(result.falseCount).toBe(3);
    expect(result.trueCount).toBe(2);
    expect(result.plan).toHaveLength(5);
    expect(result.plan.filter((line) => line.includes('isFalse=true'))).toHaveLength(3);
    expect(result.plan.filter((line) => line.includes('isFalse=false'))).toHaveLength(2);
  });

  it('6학년 5개 자료는 거짓 3·참 3', () => {
    const result = buildClaimPlan({
      grade: 6,
      sourceCount: 5,
      errorTypes: ['source_distortion', 'outdated_info', 'selection_bias', 'false_causation'],
    });
    expect(result.falseCount).toBe(3);
    expect(result.trueCount).toBe(3);
    expect(result.plan).toHaveLength(6);
  });

  it('고른 유형이 하나여도 빈 유형 없이 만든다', () => {
    const types: ErrorType[] = ['factual_error'];
    const result = buildClaimPlan({ grade: 5, sourceCount: 4, errorTypes: types });
    expect(result.plan[0]).toContain('factual_error');
    expect(result.plan[2]).toContain('factual_error');
    expect(result.plan[4]).toContain('factual_error');
  });
});
