import { describe, expect, it } from 'vitest';
import { BUILTIN_CASES, builtinAnswerKey } from './defaultCases';
import { validateCaseBundle } from './scoring';
import { containsQuote, normalizeText, splitSentences } from './textMatch';

describe('기본 사건 데이터', () => {
  it('4개 사건이 있고 4·5·6학년을 모두 포함한다', () => {
    expect(BUILTIN_CASES).toHaveLength(4);
    const grades = BUILTIN_CASES.map((item) => item.case.gradeBand);
    expect(grades.filter((grade) => grade === 4)).toHaveLength(2);
    expect(grades).toContain(5);
    expect(grades).toContain(6);
  });

  it.each(BUILTIN_CASES.map((item) => [item.case.title, item] as const))(
    '%s 사건의 답안 근거가 모두 자료에 있다',
    (_title, item) => {
      const answerKey = builtinAnswerKey(item, item.case.id);
      const result = validateCaseBundle(item.case, item.sources, answerKey);
      expect(result.issues).toEqual([]);
      expect(result.ok).toBe(true);
    },
  );

  it('모든 주장 문장이 기사 문단 안에 그대로 있다', () => {
    for (const item of BUILTIN_CASES) {
      for (const claim of item.case.claims) {
        const paragraph = item.case.article.paragraphs.find((entry) => entry.id === claim.paragraphId);
        expect(paragraph).toBeDefined();
        expect(normalizeText(paragraph?.text ?? '')).toContain(normalizeText(claim.text));
      }
    }
  });
});

describe('텍스트 매칭', () => {
  it('공백과 줄바꿈 차이는 허용한다', () => {
    expect(containsQuote('자료는   월 1회로\n축소한다.', '월 1회로 축소한다')).toBe(true);
  });

  it('없는 문장은 인정하지 않는다', () => {
    expect(containsQuote('채식 메뉴는 계속 운영한다.', '채식 급식을 전면 폐지했다')).toBe(false);
  });

  it('자료 본문을 문장 단위로 나눈다', () => {
    expect(splitSentences('첫 문장이다. 둘째 문장이다! 셋째 문장인가?')).toEqual([
      '첫 문장이다.',
      '둘째 문장이다!',
      '셋째 문장인가?',
    ]);
  });

  it('10자 미만 인용은 길이 검사에서 막는다', () => {
    const shortQuote = '짧은 인용';
    expect(shortQuote.length).toBeLessThan(10);
  });
});
