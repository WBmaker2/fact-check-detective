import { onCall } from 'firebase-functions/v2/https';
import { requireTeacher } from '../shared/auth';
import { newRequestId } from '../shared/errors';
import { logEvent } from '../shared/logger';
import { BASE_OPTIONS } from '../shared/options';
import { caseIdSchema, parseInput } from '../shared/validate';
import { failCallable } from '../shared/callable';
import { requireCaseForTeacher } from '../shared/caseStore';
import { toIso } from '../shared/firebase';
import type { CaseReviewGetResponse } from '../../../shared/contracts/case';

export const fcdCaseReviewGet = onCall(
  { ...BASE_OPTIONS, timeoutSeconds: 20 },
  async (request): Promise<CaseReviewGetResponse> => {
    const requestId = newRequestId();
    const startedAt = Date.now();
    const uid = request.auth?.uid;

    try {
      const profile = await requireTeacher(uid);
      const input = parseInput(caseIdSchema, request.data) as { caseId: string };
      const bundle = await requireCaseForTeacher(profile, input.caseId);
      logEvent({
        fn: 'fcdCaseReviewGet',
        requestId,
        uid,
        durationMs: Date.now() - startedAt,
        meta: { caseId: input.caseId },
      });
      return {
        case: {
          ...bundle.case,
          createdAt: toIso(bundle.case.createdAt),
          updatedAt: toIso(bundle.case.updatedAt),
          publishedAt: toIso(bundle.case.publishedAt),
        },
        sources: bundle.sources,
        answerKey: {
          ...bundle.answerKey,
          approvedAt: toIso(bundle.answerKey.approvedAt),
        },
      };
    } catch (error) {
      failCallable(error, { fn: 'fcdCaseReviewGet', requestId, uid, startedAt });
    }
  },
);
