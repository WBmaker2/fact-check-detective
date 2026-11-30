import { onCall } from 'firebase-functions/v2/https';
import { FieldValue } from 'firebase-admin/firestore';
import { db } from '../shared/firebase';
import { requireTeacher } from '../shared/auth';
import { appError, newRequestId } from '../shared/errors';
import { logEvent } from '../shared/logger';
import { AI_OPTIONS } from '../shared/options';
import { caseGenerateSchema, parseInput } from '../shared/validate';
import { failCallable } from '../shared/callable';
import { allocateCaseNumber } from '../shared/caseStore';
import { checkBudget, checkDailyQuota } from '../shared/usage';
import { buildLocalQuality, isAllowedTopic } from '../shared/safety';
import { isMockMode } from '../ai/opencode';
import { callStructured } from '../ai/parse';
import { buildGenerateMessages } from '../ai/prompts';
import { generatedDraftSchema, type GeneratedDraft } from '../ai/schemas';
import { mockGenerateDraft } from '../ai/mock';
import { GRADE_ERROR_TYPES, type CaseAnswerKey, type CaseGenerateRequest, type FactCase } from '../../../shared/contracts/case';
import { validateCaseBundle } from '../../../shared/scoring';

function assertGradeInput(input: CaseGenerateRequest): void {
  const allowed = new Set(GRADE_ERROR_TYPES[input.grade]);
  for (const type of input.errorTypes) {
    if (!allowed.has(type)) {
      throw appError('INVALID_INPUT', `${input.grade}학년에서는 ${type} 유형을 쓸 수 없어요.`);
    }
  }
  if (input.grade === 4 && input.sourceCount !== 3) {
    throw appError('INVALID_INPUT', '4학년 사건은 자료 3개로 만들어 주세요.');
  }
}

export const fcdCaseGenerate = onCall(
  { ...AI_OPTIONS, timeoutSeconds: 120 },
  async (request): Promise<{ caseId: string; title: string; quality: ReturnType<typeof buildLocalQuality> }> => {
    const requestId = newRequestId();
    const startedAt = Date.now();
    const uid = request.auth?.uid;

    try {
      const profile = await requireTeacher(uid);
      if (!profile.classroomId) {
        throw appError('INVALID_INPUT', '먼저 학급을 만들어 주세요.', requestId);
      }
      const input = parseInput(caseGenerateSchema, request.data) as CaseGenerateRequest;
      assertGradeInput(input);
      if (!isAllowedTopic(input.topic)) {
        throw appError('INVALID_INPUT', '이 주제는 수업용으로 만들 수 없어요. 다른 주제를 골라 주세요.', requestId);
      }

      await checkDailyQuota(profile.uid, 'teacher');
      await checkBudget();

      let draft: GeneratedDraft;
      if (isMockMode()) {
        draft = mockGenerateDraft(input);
      } else {
        draft = await callStructured({
          schema: generatedDraftSchema,
          messages: buildGenerateMessages(input),
          sessionId: `generate-${profile.uid}-${Date.now()}`,
          requestId,
          effort: 'none',
          temperature: 0.7,
          maxTokens: 8000,
          usageContext: {
            uid: profile.uid,
            kind: 'teacher',
            feature: 'case_generate',
            classroomId: profile.classroomId,
          },
          deadlineAt: Date.now() + 100_000,
        });
      }

      const caseRef = db.collection('fcCases').doc();
      const caseNumber = await allocateCaseNumber(profile.classroomId);
      const sources = draft.sources.map((source) => ({ ...source, origin: 'ai' as const }));
      const factCase: FactCase = {
        id: caseRef.id,
        caseNumber,
        classroomId: profile.classroomId,
        teacherId: profile.uid,
        title: draft.case.title,
        subtitle: draft.case.subtitle,
        topic: draft.case.topic || input.topic,
        gradeBand: input.grade,
        difficulty: input.difficulty,
        article: draft.case.article,
        claims: draft.case.claims,
        sourceCount: sources.length,
        errorCount: draft.answerKey.claims.filter((claim) => claim.isFalse).length,
        estimatedMinutes: draft.case.estimatedMinutes,
        status: 'review',
        fictional: true,
        promptVersion: 'case.generate.v1',
      };

      const answerKey: CaseAnswerKey = {
        caseId: caseRef.id,
        claims: draft.answerKey.claims,
        hints: draft.answerKey.hints,
        quality: {
          overall: 0,
          scores: { grounding: 0, clarity: 0, curriculumFit: 0, safety: 0, readingLevel: 0 },
          flags: [],
          suggestedEdits: [],
          verdict: 'review',
        },
        promptVersion: 'case.generate.v1',
      };

      const baseValidation = validateCaseBundle(factCase, sources, answerKey);
      const selectedTypes = new Set(input.errorTypes);
      const typeIssues = isMockMode()
        ? []
        : draft.answerKey.claims
            .filter((claim) => claim.isFalse && claim.errorType && !selectedTypes.has(claim.errorType))
            .map(
              (claim) =>
                `고른 오류 유형에 없는 ${claim.errorType} 유형이 들어 있어요. (${claim.claimId})`,
            );
      const validation = {
        ok: baseValidation.ok && typeIssues.length === 0,
        issues: [...baseValidation.issues, ...typeIssues],
      };
      const quality = buildLocalQuality(factCase, sources.map((source) => source.body), validation);
      answerKey.quality = quality;

      const batch = db.batch();
      batch.set(caseRef, {
        ...factCase,
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
        publishedAt: null,
      });
      for (const source of sources) {
        batch.set(caseRef.collection('sources').doc(source.id), source);
      }
      batch.set(db.doc(`fcCaseAnswers/${caseRef.id}`), {
        ...answerKey,
        approvedBy: null,
        approvedAt: null,
      });
      await batch.commit();

      logEvent({
        fn: 'fcdCaseGenerate',
        requestId,
        uid,
        durationMs: Date.now() - startedAt,
        meta: {
          caseId: caseRef.id,
          grade: input.grade,
          quality: quality.overall,
          verdict: quality.verdict,
          issues: validation.issues.length,
          mock: isMockMode(),
        },
      });

      return { caseId: caseRef.id, title: factCase.title, quality };
    } catch (error) {
      failCallable(error, { fn: 'fcdCaseGenerate', requestId, uid, startedAt });
    }
  },
);
