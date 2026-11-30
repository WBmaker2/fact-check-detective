import { onCall } from 'firebase-functions/v2/https';
import { FieldValue } from 'firebase-admin/firestore';
import { db, toIso } from '../shared/firebase';
import { requireTeacher } from '../shared/auth';
import { appError, newRequestId } from '../shared/errors';
import { logEvent } from '../shared/logger';
import { BASE_OPTIONS } from '../shared/options';
import { caseUpdateSchema, parseInput } from '../shared/validate';
import { failCallable } from '../shared/callable';
import { requireCaseForTeacher } from '../shared/caseStore';
import { buildLocalQuality } from '../shared/safety';
import { validateCaseBundle } from '../../../shared/scoring';
import type {
  CaseAnswerKey,
  CaseUpdateRequest,
  CaseUpdateResponse,
  FactCase,
} from '../../../shared/contracts/case';

export const fcdCaseUpdate = onCall(
  { ...BASE_OPTIONS, timeoutSeconds: 30 },
  async (request): Promise<CaseUpdateResponse> => {
    const requestId = newRequestId();
    const startedAt = Date.now();
    const uid = request.auth?.uid;

    try {
      const profile = await requireTeacher(uid);
      const input = parseInput(caseUpdateSchema, request.data) as CaseUpdateRequest;
      const bundle = await requireCaseForTeacher(profile, input.caseId);

      if (bundle.case.status === 'published') {
        throw appError(
          'CASE_NOT_READY',
          '공개 중인 사건은 먼저 보관한 뒤 수정해 주세요.',
          requestId,
        );
      }

      const answerById = new Map(input.answerKey.claims.map((answer) => [answer.claimId, answer]));
      const answerClaims = input.case.claims
        .map((claim) => answerById.get(claim.id))
        .filter((answer): answer is NonNullable<typeof answer> => Boolean(answer));
      const sourceIds = new Set(input.sources.map((source) => source.id));
      const sourceCount = input.sources.length;
      const errorCount = answerClaims.filter((answer) => answer.isFalse).length;
      const promptVersion = bundle.case.promptVersion.endsWith('.edited')
        ? bundle.case.promptVersion
        : `${bundle.case.promptVersion}.edited`;

      const factCase: FactCase = {
        ...bundle.case,
        title: input.case.title,
        subtitle: input.case.subtitle,
        topic: input.case.topic,
        estimatedMinutes: input.case.estimatedMinutes,
        article: input.case.article,
        claims: input.case.claims,
        sourceCount,
        errorCount,
        status: 'review',
        promptVersion,
      };

      const answerKey: CaseAnswerKey = {
        ...bundle.answerKey,
        caseId: input.caseId,
        claims: answerClaims,
        hints: input.answerKey.hints,
        quality: bundle.answerKey.quality,
        promptVersion,
        approvedBy: undefined,
        approvedAt: null,
      };

      const validation = validateCaseBundle(factCase, input.sources, answerKey);
      const quality = buildLocalQuality(
        factCase,
        input.sources.map((source) => source.body),
        validation,
      );
      answerKey.quality = quality;

      const batch = db.batch();
      const caseRef = db.doc(`fcCases/${input.caseId}`);
      batch.set(
        caseRef,
        {
          ...factCase,
          id: input.caseId,
          publishedAt: null,
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true },
      );

      const existingSources = await db.collection(`fcCases/${input.caseId}/sources`).get();
      for (const doc of existingSources.docs) {
        if (!sourceIds.has(doc.id)) batch.delete(doc.ref);
      }
      for (const source of input.sources) {
        batch.set(caseRef.collection('sources').doc(source.id), source, { merge: true });
      }

      batch.set(
        db.doc(`fcCaseAnswers/${input.caseId}`),
        {
          ...answerKey,
          caseId: input.caseId,
          approvedBy: null,
          approvedAt: null,
        },
        { merge: true },
      );
      await batch.commit();

      await db.collection('fcAuditLogs').add({
        action: 'updateCase',
        actorUid: profile.uid,
        classroomId: profile.classroomId ?? null,
        caseId: input.caseId,
        issueCount: validation.issues.length,
        createdAt: FieldValue.serverTimestamp(),
      });

      logEvent({
        fn: 'fcdCaseUpdate',
        requestId,
        uid,
        durationMs: Date.now() - startedAt,
        meta: { caseId: input.caseId, issues: validation.issues.length, quality: quality.overall },
      });

      return {
        case: {
          ...factCase,
          createdAt: toIso(factCase.createdAt),
          updatedAt: new Date().toISOString(),
          publishedAt: null,
        },
        sources: input.sources,
        answerKey: {
          ...answerKey,
          approvedAt: null,
        },
      };
    } catch (error) {
      failCallable(error, { fn: 'fcdCaseUpdate', requestId, uid, startedAt });
    }
  },
);
