import type { CaseGenerateRequest } from '../../../shared/contracts/case';
import { BUILTIN_CASES } from '../../../shared/defaultCases';
import type { GeneratedDraft } from './schemas';

/** 키가 없을 때도 교사 플로우를 시험할 수 있는 목 사건. 학년에 맞는 기본 사건을 재사용한다. */
export function mockGenerateDraft(input: CaseGenerateRequest): GeneratedDraft {
  const topic = input.topic;
  const byKeyword = BUILTIN_CASES.find((item) => {
    if (item.case.gradeBand !== input.grade) return false;
    if (/도서관|책|대출/.test(topic)) return item.case.topic.includes('도서관');
    if (/축제|행사/.test(topic)) return item.case.topic.includes('축제');
    if (/급식|채식|식단/.test(topic)) return item.case.topic.includes('급식');
    if (/재활용|환경|분리수거/.test(topic)) return item.case.topic.includes('환경');
    return false;
  });
  const exact = BUILTIN_CASES.find((item) => item.case.gradeBand === input.grade);
  const item = byKeyword ?? exact ?? BUILTIN_CASES[0];
  return {
    case: {
      title: `모의 수사: ${item.case.title}`,
      subtitle: item.case.subtitle,
      topic: input.topic,
      article: item.case.article,
      claims: item.case.claims,
      estimatedMinutes: item.case.estimatedMinutes,
    },
    sources: item.sources,
    answerKey: {
      claims: item.answerKey.claims,
      hints: item.answerKey.hints,
    },
  };
}
