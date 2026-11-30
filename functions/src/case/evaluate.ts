import { buildEvaluateMessages } from '../ai/prompts';
import { aiEvaluationSchema, type AiEvaluation } from '../ai/schemas';
import { callStructured } from '../ai/parse';
import { isMockMode } from '../ai/opencode';
import { checkBudget, checkDailyQuota } from '../shared/usage';
import type {
  CaseAnswerKey,
  CaseSource,
  FactCase,
  StudentFlag,
} from '../../../shared/contracts/case';

/**
 * 학생 제출 전체를 AI로 한 번 평가한다.
 * 실패·쿼터·목 모드에서는 null을 돌려주고 서버 규칙 채점으로 폴백한다.
 */
export async function evaluateFlagsWithAi(args: {
  uid: string;
  classroomId: string;
  sessionId: string;
  requestId: string;
  factCase: FactCase;
  sources: CaseSource[];
  answerKey: CaseAnswerKey;
  flags: StudentFlag[];
}): Promise<AiEvaluation | null> {
  if (isMockMode()) return null;
  try {
    await checkDailyQuota(args.uid, 'student');
    await checkBudget();
    return await callStructured({
      schema: aiEvaluationSchema,
      messages: buildEvaluateMessages(args.factCase, args.sources, args.answerKey, args.flags),
      sessionId: `evaluate-${args.sessionId}`,
      requestId: args.requestId,
      effort: 'none',
      temperature: 0.2,
      maxTokens: 2500,
      usageContext: {
        uid: args.uid,
        kind: 'student',
        feature: 'case_evaluate',
        classroomId: args.classroomId,
      },
      deadlineAt: Date.now() + 35_000,
    });
  } catch (error) {
    console.log(
      JSON.stringify({
        severity: 'WARNING',
        fn: 'fcdCaseSubmit',
        code: 'AI_EVALUATION_FALLBACK',
        message: error instanceof Error ? error.message : 'unknown',
      }),
    );
    return null;
  }
}
