import { onCall } from 'firebase-functions/v2/https';
import { requireTeacher } from '../shared/auth';
import { appError, newRequestId } from '../shared/errors';
import { logEvent } from '../shared/logger';
import { BASE_OPTIONS } from '../shared/options';
import { caseCloneSchema, parseInput } from '../shared/validate';
import { failCallable } from '../shared/callable';
import { cloneCaseForClassroom, getBundle } from '../shared/caseStore';
import type { CaseCloneRequest, CaseCloneResponse } from '../../../shared/contracts/case';

export const fcdCaseClone = onCall(
  { ...BASE_OPTIONS, timeoutSeconds: 30 },
  async (request): Promise<CaseCloneResponse> => {
    const requestId = newRequestId();
    const startedAt = Date.now();
    const uid = request.auth?.uid;

    try {
      const profile = await requireTeacher(uid);
      if (!profile.classroomId) throw appError('INVALID_INPUT', '먼저 학급을 만들어 주세요.', requestId);
      const input = parseInput(caseCloneSchema, request.data) as CaseCloneRequest;
      const bundle = await getBundle(input.sourceCaseId);
      if (!bundle) throw appError('CASE_NOT_FOUND', undefined, requestId);
      if (profile.role !== 'admin' && bundle.case.classroomId !== profile.classroomId) {
        throw appError('FORBIDDEN', undefined, requestId);
      }

      const caseId = await cloneCaseForClassroom({
        sourceCaseId: input.sourceCaseId,
        classroomId: profile.classroomId,
        teacherId: profile.uid,
      });

      logEvent({
        fn: 'fcdCaseClone',
        requestId,
        uid,
        durationMs: Date.now() - startedAt,
        meta: { sourceCaseId: input.sourceCaseId, caseId },
      });

      return { caseId };
    } catch (error) {
      failCallable(error, { fn: 'fcdCaseClone', requestId, uid, startedAt });
    }
  },
);
