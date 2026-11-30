import {
  ERROR_TYPE_LABEL,
  GRADE_ERROR_TYPES,
  type AnswerClaim,
  type CaseAnswerKey,
  type CaseEvaluation,
  type CaseReport,
  type CaseScores,
  type CaseSource,
  type Claim,
  type ErrorType,
  type FactCase,
  type FlagEvaluation,
  type StudentFlag,
} from './contracts/case';
import { containsQuote, normalizeText } from './textMatch';

export const SCORE_WEIGHTS = {
  recall: 0.35,
  precision: 0.2,
  evidence: 0.2,
  reasoning: 0.15,
  classification: 0.1,
} as const;

/**
 * 등급은 총점만 보지 않고 recall·precision 하한도 함께 본다.
 * 오류를 절반만 찾거나 아무 주장이나 다 의심해도 최고 등급이 되는 일을 막기 위해서다.
 */
export function rankForTotal(total: number, recall?: number, precision?: number): CaseScores['rank'] {
  if (
    total >= 80 &&
    (recall === undefined || recall >= 80) &&
    (precision === undefined || precision >= 70)
  ) {
    return '명탐정';
  }
  if (
    total >= 60 &&
    (recall === undefined || recall >= 50) &&
    (precision === undefined || precision >= 50)
  ) {
    return '수석 수사관';
  }
  if (total >= 40) return '수사관';
  return '견습 수사관';
}

/** AI가 없을 때도 쓸 수 있는 판정 노트 점수. 근거를 언급하고 이유를 썼는지 본다. */
export function heuristicVerdictScore(verdict: string): number {
  const text = normalizeText(verdict);
  if (text.length < 10) return 0;
  const mentionsEvidence = /자료|출처|기사|인용|따르면|비교|확인/.test(text);
  const mentionsReason = /왜|때문|그러나|하지만|반면|따라서|그래서|틀렸|아니다|아니라|과장|다르/.test(text);
  const lengthBonus = text.length >= 80 ? 10 : text.length >= 40 ? 0 : -10;
  const base = 50 + (mentionsEvidence ? 20 : 0) + (mentionsReason ? 15 : 0) + lengthBonus;
  return Math.max(0, Math.min(95, base));
}

export interface AiFlagHint {
  relevance?: number;
  verdictScore?: number;
  strengths?: string[];
  improvements?: string[];
}

function clampScore(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Math.round(value)));
}

function heuristicRelevance(flag: StudentFlag, answer: AnswerClaim, source?: CaseSource): number {
  if (!source || !containsQuote(source.body, flag.quote)) return 0;
  const normalizedQuote = normalizeText(flag.quote);
  const matchesKey = answer.evidence.some((item) => {
    const candidates = [item.quote, ...item.acceptableQuotes].map(normalizeText);
    return candidates.some((candidate) => candidate.includes(normalizedQuote) || normalizedQuote.includes(candidate));
  });
  if (matchesKey) return 92;
  const citedCorrectSource = answer.evidence.some((item) => item.sourceId === flag.sourceId);
  if (citedCorrectSource) return 72;
  return 58;
}

export function evaluateFlag(
  flag: StudentFlag,
  answer: AnswerClaim,
  source: CaseSource | undefined,
  ai?: AiFlagHint,
): FlagEvaluation {
  const quoteFound = source ? containsQuote(source.body, flag.quote) : false;
  const relevance = quoteFound ? clampScore(ai?.relevance ?? heuristicRelevance(flag, answer, source)) : 0;
  const evidenceScore = !quoteFound ? 0 : relevance >= 80 ? 100 : relevance >= 50 ? 70 : 40;
  const errorTypeCorrect = answer.isFalse && answer.errorType === flag.errorType;
  const verdictScore = clampScore(ai?.verdictScore ?? heuristicVerdictScore(flag.verdict));

  const strengths: string[] = [];
  const improvements: string[] = [];
  if (quoteFound) strengths.push('자료에 실제로 있는 문장을 인용했어요.');
  else improvements.push('자료 본문에서 문장을 그대로 골라 인용해 보세요.');
  if (errorTypeCorrect) strengths.push('오류 유형을 정확히 골랐어요.');
  else if (answer.isFalse) improvements.push('자료가 어떤 부분을 어떻게 바꿨는지 다시 비교해 보세요.');
  if (verdictScore >= 70) strengths.push('왜 틀렸는지 근거와 이유를 함께 썼어요.');
  else improvements.push('“자료에 따르면 …이므로 …” 형태로 이유를 한 문장 더 써 보세요.');

  return {
    claimId: flag.claimId,
    isFalse: answer.isFalse,
    errorTypeCorrect,
    quoteFound,
    relevance,
    evidenceScore,
    sourceCorrect: answer.evidence.some((item) => item.sourceId === flag.sourceId),
    verdictScore,
    strengths: ai?.strengths?.slice(0, 2) ?? strengths.slice(0, 2),
    improvements: ai?.improvements?.slice(0, 2) ?? improvements.slice(0, 2),
  };
}

export interface ScoreResult {
  scores: CaseScores;
  evaluation: CaseEvaluation;
}

export function scoreSubmission(
  flags: StudentFlag[],
  answerKey: CaseAnswerKey,
  evaluations: FlagEvaluation[],
  options?: { engine?: 'ai' | 'rules'; coachNote?: string },
): ScoreResult {
  const answers = new Map(answerKey.claims.map((item) => [item.claimId, item]));
  const falseClaims = answerKey.claims.filter((item) => item.isFalse);
  const flaggedIds = new Set(flags.map((item) => item.claimId));
  const evaluationByClaim = new Map(evaluations.map((item) => [item.claimId, item]));

  const caught = flags.filter((flag) => answers.get(flag.claimId)?.isFalse);
  const caughtCount = caught.length;
  const totalFalse = falseClaims.length;
  const recall = totalFalse > 0 ? Math.round((caughtCount / totalFalse) * 100) : 0;
  const precision = flags.length > 0 ? Math.round((caughtCount / flags.length) * 100) : 0;

  const caughtEvaluations = caught
    .map((flag) => evaluationByClaim.get(flag.claimId))
    .filter((item): item is FlagEvaluation => Boolean(item));
  const evidence =
    caughtEvaluations.length > 0
      ? Math.round(caughtEvaluations.reduce((sum, item) => sum + item.evidenceScore, 0) / caughtEvaluations.length)
      : 0;
  const classification =
    caughtEvaluations.length > 0
      ? Math.round(
          (caughtEvaluations.filter((item) => item.errorTypeCorrect).length / caughtEvaluations.length) * 100,
        )
      : 0;
  const reasoning =
    caughtEvaluations.length > 0
      ? Math.round(caughtEvaluations.reduce((sum, item) => sum + item.verdictScore, 0) / caughtEvaluations.length)
      : 0;

  const total =
    flags.length === 0
      ? 0
      : Math.round(
          SCORE_WEIGHTS.recall * recall +
            SCORE_WEIGHTS.precision * precision +
            SCORE_WEIGHTS.evidence * evidence +
            SCORE_WEIGHTS.reasoning * reasoning +
            SCORE_WEIGHTS.classification * classification,
        );

  const missedClaimIds = falseClaims.filter((item) => !flaggedIds.has(item.claimId)).map((item) => item.claimId);
  const falsePositiveClaimIds = flags
    .filter((flag) => answers.get(flag.claimId) && !answers.get(flag.claimId)?.isFalse)
    .map((flag) => flag.claimId);

  const scores: CaseScores = {
    recall,
    precision,
    evidence,
    classification,
    reasoning,
    total,
    rank: rankForTotal(total, recall, precision),
  };

  const evaluation: CaseEvaluation = {
    flags: evaluations,
    missedClaimIds,
    falsePositiveClaimIds,
    coachNote: options?.coachNote ?? defaultCoachNote(scores, missedClaimIds.length, flags.length),
    engine: options?.engine ?? 'rules',
  };

  return { scores, evaluation };
}

export function defaultCoachNote(scores: CaseScores, missedCount: number, flagCount: number): string {
  if (flagCount === 0) return '먼저 의심 가는 문장 하나를 골라 자료와 비교해 보세요.';
  if (scores.precision < 50) return '의심 표시가 많아요. 자료로 바로 확인할 수 있는 문장만 골라 보세요.';
  if (missedCount > 0) return `놓친 오류가 ${missedCount}개 있어요. 숫자와 날짜를 자료와 하나씩 비교해 보세요.`;
  if (scores.evidence < 80) return '정답을 찾았어요. 이제 자료의 문장을 더 정확히 인용해 보세요.';
  return '좋아요. 주장과 근거를 정확히 연결했어요. 다음 사건에서도 같은 방법을 써 보세요.';
}

export function buildReport(
  factCase: FactCase,
  answerKey: CaseAnswerKey,
  sources: CaseSource[],
  flags: StudentFlag[],
  scores: CaseScores,
  coachNote: string,
  evaluations: FlagEvaluation[] = [],
): CaseReport {
  const answers = new Map(answerKey.claims.map((item) => [item.claimId, item]));
  const sourceById = new Map(sources.map((item) => [item.id, item]));
  const claimById = new Map(factCase.claims.map((item) => [item.id, item]));
  const evaluationByClaim = new Map(evaluations.map((item) => [item.claimId, item]));
  const flaggedIds = new Set(flags.map((item) => item.claimId));

  const caught: CaseReport['caught'] = [];
  for (const flag of flags) {
    const answer = answers.get(flag.claimId);
    const claim = claimById.get(flag.claimId);
    if (!answer?.isFalse || !claim) continue;
    caught.push({
      claimId: flag.claimId,
      claim: claim.text,
      errorType: flag.errorType,
      answerErrorType: answer.errorType,
      studentVerdict: flag.verdict,
      sourceQuote: flag.quote,
      explanation: answer.explanation,
      evidenceScore: evaluationByClaim.get(flag.claimId)?.evidenceScore ?? 0,
    });
  }

  const missed: CaseReport['missed'] = [];
  for (const answer of answerKey.claims) {
    if (!answer.isFalse || flaggedIds.has(answer.claimId)) continue;
    const claim = claimById.get(answer.claimId);
    if (!claim) continue;
    const firstEvidence = answer.evidence[0];
    const source = firstEvidence ? sourceById.get(firstEvidence.sourceId) : undefined;
    missed.push({
      claimId: answer.claimId,
      claim: claim.text,
      errorType: answer.errorType,
      sourceId: firstEvidence?.sourceId ?? '',
      whereToLook: source
        ? `자료 「${source.title}」에서 기사와 다른 부분을 찾아보세요.`
        : '자료의 날짜와 숫자를 다시 비교해 보세요.',
    });
  }

  const falseAlarms: CaseReport['falseAlarms'] = [];
  for (const flag of flags) {
    const answer = answers.get(flag.claimId);
    const claim = claimById.get(flag.claimId);
    if (!answer || answer.isFalse || !claim) continue;
    falseAlarms.push({
      claimId: flag.claimId,
      claim: claim.text,
      whyItIsTrue: answer.explanation,
    });
  }

  const missedTypes = missed
    .map((item) => item.errorType)
    .filter((item): item is ErrorType => Boolean(item));
  const typeCount = new Map<ErrorType, number>();
  for (const type of missedTypes) typeCount.set(type, (typeCount.get(type) ?? 0) + 1);
  const topMissed = [...typeCount.entries()].sort((a, b) => b[1] - a[1])[0];

  return {
    caseNumber: factCase.caseNumber,
    rank: scores.rank,
    total: scores.total,
    caught,
    missed,
    falseAlarms,
    nextCase: topMissed
      ? {
          recommendedErrorType: topMissed[0],
          reason: `${ERROR_TYPE_LABEL[topMissed[0]]} 유형을 한 번 놓쳤어요. 다음 사건에서 다시 연습해 보세요.`,
        }
      : {
          recommendedErrorType: null,
          reason: '모든 오류를 찾았어요. 더 어려운 사건에 도전해 보세요.',
        },
    coachNote,
  };
}

export interface ValidationResult {
  ok: boolean;
  issues: string[];
}

export function validateCaseBundle(
  factCase: Pick<FactCase, 'gradeBand' | 'article' | 'claims' | 'sourceCount'>,
  sources: CaseSource[],
  answerKey: CaseAnswerKey,
): ValidationResult {
  const issues: string[] = [];
  const sourceById = new Map(sources.map((item) => [item.id, item]));
  const answerByClaim = new Map(answerKey.claims.map((item) => [item.claimId, item]));

  if (sources.length !== factCase.sourceCount) {
    issues.push(`자료 수가 ${factCase.sourceCount}개로 표시되어 있지만 실제 ${sources.length}개예요.`);
  }
  if (answerKey.claims.length !== factCase.claims.length) {
    issues.push('답안 키의 주장 수가 기사 주장 수와 달라요.');
  }
  if (new Set(factCase.claims.map((item) => item.id)).size !== factCase.claims.length) {
    issues.push('기사 주장 ID가 중복되어 있어요.');
  }
  if (new Set(factCase.article.paragraphs.map((item) => item.id)).size !== factCase.article.paragraphs.length) {
    issues.push('기사 문단 ID가 중복되어 있어요.');
  }
  if (new Set(sources.map((item) => item.id)).size !== sources.length) {
    issues.push('자료 ID가 중복되어 있어요.');
  }
  if (new Set(answerKey.claims.map((item) => item.claimId)).size !== answerKey.claims.length) {
    issues.push('답안의 주장 ID가 중복되어 있어요.');
  }

  for (const claim of factCase.claims) {
    const paragraph = factCase.article.paragraphs.find((item) => item.id === claim.paragraphId);
    if (!paragraph || !normalizeText(paragraph.text).includes(normalizeText(claim.text))) {
      issues.push(`주장 ${claim.id}의 문장이 기사 문단에 그대로 없어요.`);
    }
    const answer = answerByClaim.get(claim.id);
    if (!answer) {
      issues.push(`주장 ${claim.id}의 답안이 없어요.`);
      continue;
    }
    if (!answer.explanation.trim()) {
      issues.push(`주장 ${claim.id}의 해설이 비어 있어요.`);
    }
    if (!answer.isFalse) {
      if (answer.errorType !== null) issues.push(`참 주장 ${claim.id}에 오류 유형이 붙어 있어요.`);
      continue;
    }
    if (!answer.errorType || !GRADE_ERROR_TYPES[factCase.gradeBand].includes(answer.errorType)) {
      issues.push(`주장 ${claim.id}의 오류 유형이 ${factCase.gradeBand}학년 허용 범위가 아니에요.`);
    }
    if (answer.evidence.length === 0) {
      issues.push(`거짓 주장 ${claim.id}에 자료 근거가 없어요.`);
      continue;
    }
    for (const evidence of answer.evidence) {
      const source = sourceById.get(evidence.sourceId);
      if (!source) {
        issues.push(`주장 ${claim.id}의 근거 자료 ${evidence.sourceId}가 없어요.`);
        continue;
      }
      if (!containsQuote(source.body, evidence.quote)) {
        issues.push(`주장 ${claim.id}의 근거 인용문이 자료 본문에 그대로 없어요.`);
      }
      for (const acceptable of evidence.acceptableQuotes) {
        if (!containsQuote(source.body, acceptable)) {
          issues.push(`주장 ${claim.id}의 허용 인용문이 자료 본문에 없어요: ${acceptable.slice(0, 30)}…`);
        }
      }
    }
  }

  const falseCount = answerKey.claims.filter((item) => item.isFalse).length;
  const trueCount = answerKey.claims.filter((item) => !item.isFalse).length;
  const minFalse = factCase.gradeBand === 4 ? 2 : 3;
  const maxFalse = factCase.gradeBand === 4 ? 2 : factCase.gradeBand === 5 ? 3 : 4;
  if (falseCount < minFalse || falseCount > maxFalse) {
    issues.push(`${factCase.gradeBand}학년 거짓 주장은 ${minFalse}~${maxFalse}개여야 해요.`);
  }
  if (trueCount < 2) issues.push('참 주장이 2개 이상 필요해요.');
  const falseTypes = new Set(
    answerKey.claims
      .filter((item) => item.isFalse && item.errorType)
      .map((item) => item.errorType),
  );
  if (falseTypes.size < 2 || falseTypes.size > 4) {
    issues.push('한 사건에는 서로 다른 오류 유형을 2~4가지 섞어야 해요.');
  }
  if (answerKey.hints.length !== 3) issues.push('힌트는 3단계여야 해요.');

  return { ok: issues.length === 0, issues };
}

export function summarizeErrorTypes(answerKey: CaseAnswerKey): Partial<Record<ErrorType, number>> {
  const result: Partial<Record<ErrorType, number>> = {};
  for (const answer of answerKey.claims) {
    if (!answer.isFalse || !answer.errorType) continue;
    result[answer.errorType] = (result[answer.errorType] ?? 0) + 1;
  }
  return result;
}

export function claimById(claims: Claim[], id: string): Claim | undefined {
  return claims.find((item) => item.id === id);
}
