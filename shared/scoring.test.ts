import { describe, expect, it } from 'vitest';
import { BUILTIN_CASES, builtinAnswerKey } from './defaultCases';
import {
  buildReport,
  evaluateFlag,
  heuristicVerdictScore,
  rankForTotal,
  scoreSubmission,
  validateCaseBundle,
} from './scoring';
import type { StudentFlag } from './contracts/case';

const lunch = BUILTIN_CASES.find((item) => item.case.gradeBand === 5)!;
const lunchCase = lunch.case;
const lunchAnswer = builtinAnswerKey(lunch, lunchCase.id);
const lunchSources = lunch.sources;

function flagFor(claimId: string, sourceId: string, quote: string, errorType: StudentFlag['errorType'], verdict: string): StudentFlag {
  return { claimId, sourceId, quote, errorType, verdict };
}

describe('점수 계산', () => {
  it('등급 경계가 맞다', () => {
    expect(rankForTotal(0)).toBe('견습 수사관');
    expect(rankForTotal(40)).toBe('수사관');
    expect(rankForTotal(60)).toBe('수석 수사관');
    expect(rankForTotal(80)).toBe('명탐정');
  });

  it('오류를 절반만 찾으면 최고 등급을 주지 않는다', () => {
    expect(rankForTotal(82, 50, 100)).toBe('수석 수사관');
    expect(rankForTotal(82, 25, 100)).toBe('수사관');
    expect(rankForTotal(82, 80, 100)).toBe('명탐정');
  });

  it('아무 주장이나 다 의심하면 최고 등급을 주지 않는다', () => {
    expect(rankForTotal(88, 100, 50)).toBe('수석 수사관');
    expect(rankForTotal(88, 100, 70)).toBe('명탐정');
  });

  it('판정 노트는 근거와 이유가 있으면 높은 점수를 받는다', () => {
    const good = '자료 2에 따르면 만족도 문항이 없었으므로 이 주장은 틀렸다.';
    const bad = '그냥 틀린 것 같다.';
    expect(heuristicVerdictScore(good)).toBeGreaterThan(heuristicVerdictScore(bad));
  });

  it('모든 거짓 주장을 정확히 찾으면 recall 100', () => {
    const flags: StudentFlag[] = lunchAnswer.claims
      .filter((answer) => answer.isFalse)
      .map((answer) => {
        const evidence = answer.evidence[0];
        return flagFor(answer.claimId, evidence.sourceId, evidence.quote, answer.errorType!, `자료에 따르면 ${answer.explanation}`);
      });
    const evaluations = flags.map((flag) => {
      const answer = lunchAnswer.claims.find((item) => item.claimId === flag.claimId)!;
      return evaluateFlag(flag, answer, lunchSources.find((source) => source.id === flag.sourceId));
    });
    const { scores } = scoreSubmission(flags, lunchAnswer, evaluations);
    expect(scores.recall).toBe(100);
    expect(scores.precision).toBe(100);
    expect(scores.classification).toBe(100);
    expect(scores.total).toBeGreaterThanOrEqual(80);
  });

  it('모든 주장을 의심하면 precision이 낮아진다', () => {
    const flags: StudentFlag[] = lunchCase.claims.map((claim, index) => {
      const answer = lunchAnswer.claims.find((item) => item.claimId === claim.id)!;
      const evidence = answer.evidence[0] ?? { sourceId: 's1', quote: '채식 메뉴는 계속 운영한다.' };
      return flagFor(
        claim.id,
        evidence.sourceId,
        evidence.quote,
        answer.errorType ?? 'factual_error',
        `자료 ${index + 1}에 따르면 이 주장은 문제가 있다.`,
      );
    });
    const evaluations = flags.map((flag) => {
      const answer = lunchAnswer.claims.find((item) => item.claimId === flag.claimId)!;
      return evaluateFlag(flag, answer, lunchSources.find((source) => source.id === flag.sourceId));
    });
    const { scores } = scoreSubmission(flags, lunchAnswer, evaluations);
    expect(scores.recall).toBe(100);
    expect(scores.precision).toBeLessThan(100);
    expect(scores.total).toBeLessThan(95);
  });

  it('표시가 없으면 total 0', () => {
    const { scores } = scoreSubmission([], lunchAnswer, []);
    expect(scores.total).toBe(0);
    expect(scores.precision).toBe(0);
  });
});

describe('평가와 리포트', () => {
  const falseClaim = lunchAnswer.claims.find((answer) => answer.isFalse)!;
  const evidence = falseClaim.evidence[0];
  const flag = flagFor(
    falseClaim.claimId,
    evidence.sourceId,
    evidence.quote,
    falseClaim.errorType!,
    '자료 1에 따르면 축소라고 했으므로 전면 폐지는 과장이다.',
  );
  const evaluation = evaluateFlag(flag, falseClaim, lunchSources.find((source) => source.id === flag.sourceId));

  it('정확한 인용은 evidenceScore 100', () => {
    expect(evaluation.quoteFound).toBe(true);
    expect(evaluation.evidenceScore).toBe(100);
    expect(evaluation.errorTypeCorrect).toBe(true);
  });

  it('자료에 없는 인용은 evidenceScore 0', () => {
    const bad = { ...flag, quote: '자료에 전혀 없는 문장입니다.' };
    const result = evaluateFlag(bad, falseClaim, lunchSources.find((source) => source.id === flag.sourceId));
    expect(result.quoteFound).toBe(false);
    expect(result.evidenceScore).toBe(0);
  });

  it('리포트에 잡은 주장·놓친 주장·헛짚은 주장이 들어간다', () => {
    const { scores, evaluation: fullEvaluation } = scoreSubmission([flag], lunchAnswer, [evaluation]);
    const report = buildReport(lunchCase, lunchAnswer, lunchSources, [flag], scores, fullEvaluation.coachNote, [evaluation]);
    expect(report.caught).toHaveLength(1);
    expect(report.missed.length).toBeGreaterThan(0);
    expect(report.falseAlarms).toHaveLength(0);
    expect(report.caught[0].evidenceScore).toBe(100);
  });

  it('답안 키 검증은 근거 없는 거짓 주장을 잡아낸다', () => {
    const broken = {
      ...lunchAnswer,
      claims: lunchAnswer.claims.map((answer) =>
        answer.claimId === falseClaim.claimId
          ? { ...answer, evidence: [] }
          : answer,
      ),
    };
    const result = validateCaseBundle(lunchCase, lunchSources, broken);
    expect(result.ok).toBe(false);
    expect(result.issues.join(' ')).toContain('근거');
  });
});
