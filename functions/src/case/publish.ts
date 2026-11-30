import { onCall } from 'firebase-functions/v2/https';
import { FieldValue } from 'firebase-admin/firestore';
import { db } from '../shared/firebase';
import { requireTeacher } from '../shared/auth';
import { appError, newRequestId } from '../shared/errors';
import { logEvent } from '../shared/logger';
import { BASE_OPTIONS } from '../shared/options';
import { casePublishSchema, parseInput } from '../shared/validate';
import { failCallable } from '../shared/callable';
import { requireCaseForTeacher } from '../shared/caseStore';
import { buildLocalQuality } from '../shared/safety';
import { validateCaseBundle } from '../../../shared/scoring';
import type { CasePublishRequest, CasePublishResponse } from '../../../shared/contracts/case';

export const fcdCasePublish = onCall(
  { ...BASE_OPTIONS, timeoutSeconds: 20 },
  async (request): Promise<CasePublishResponse> => {
    const requestId = newRequestId();
    const startedAt = Date.now();
    const uid = request.auth?.uid;

    try {
      const profile = await requireTeacher(uid);
      const input = parseInput(casePublishSchema, request.data) as CasePublishRequest;
      const bundle = await requireCaseForTeacher(profile, input.caseId);

      if (input.publish) {
        const validation = validateCaseBundle(bundle.case, bundle.sources, bundle.answerKey);
        if (!validation.ok) {
          throw appError(
            'CASE_NOT_READY',
            `아직 공개할 수 없어요: ${validation.issues[0] ?? '답안 근거를 확인해 주세요.'}`,
            requestId,
          );
        }
        const quality =
          bundle.answerKey.quality ??
          buildLocalQuality(
            bundle.case,
            bundle.sources.map((source) => source.body),
            validation,
          );
        if (quality.verdict === 'reject') {
          throw appError('CASE_NOT_READY', '치명적인 문제가 있어 공개할 수 없어요. 다시 생성해 주세요.', requestId);
        }
      }

      const status = input.publish ? 'published' : 'archived';
      await db.doc(`fcCases/${input.caseId}`).update({
        status,
        publishedAt: input.publish ? FieldValue.serverTimestamp() : null,
        updatedAt: FieldValue.serverTimestamp(),
      });
      if (input.publish) {
        await db.doc(`fcCaseAnswers/${input.caseId}`).set(
          {
            approvedBy: profile.uid,
            approvedAt: FieldValue.serverTimestamp(),
          },
          { merge: true },
        );
      }

      logEvent({
        fn: 'fcdCasePublish',
        requestId,
        uid,
        durationMs: Date.now() - startedAt,
        meta: { caseId: input.caseId, status },
      });

      return { caseId: input.caseId, status };
    } catch (error) {
      failCallable(error, { fn: 'fcdCasePublish', requestId, uid, startedAt });
    }
  },
);
