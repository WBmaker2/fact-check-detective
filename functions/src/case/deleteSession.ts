import { onCall } from 'firebase-functions/v2/https';
import { FieldValue } from 'firebase-admin/firestore';
import { db } from '../shared/firebase';
import { requireTeacher } from '../shared/auth';
import { appError, newRequestId } from '../shared/errors';
import { logEvent } from '../shared/logger';
import { BASE_OPTIONS } from '../shared/options';
import { parseInput, sessionIdSchema } from '../shared/validate';
import { failCallable } from '../shared/callable';
import type { DeleteSessionRequest, DeleteSessionResponse } from '../../../shared/contracts/case';

export const fcdDeleteSession = onCall(
  { ...BASE_OPTIONS, timeoutSeconds: 15 },
  async (request): Promise<DeleteSessionResponse> => {
    const requestId = newRequestId();
    const startedAt = Date.now();
    const uid = request.auth?.uid;

    try {
      const profile = await requireTeacher(uid);
      const input = parseInput(sessionIdSchema, request.data) as DeleteSessionRequest;
      const ref = db.doc(`fcCaseSessions/${input.sessionId}`);
      const snap = await ref.get();
      if (!snap.exists) throw appError('CASE_NOT_FOUND', '수사 기록을 찾을 수 없어요.', requestId);
      const data = snap.data() ?? {};
      if (profile.role !== 'admin' && data.classroomId !== profile.classroomId) {
        throw appError('FORBIDDEN', undefined, requestId);
      }
      await ref.delete();
      try {
        await db.collection('fcAuditLogs').add({
          action: 'deleteSession',
          actorUid: profile.uid,
          classroomId: data.classroomId ?? null,
          sessionId: input.sessionId,
          createdAt: FieldValue.serverTimestamp(),
        });
      } catch {
        // 감사 로그 실패 때문에 이미 삭제된 기록을 오류로 보이게 하지 않는다.
      }
      logEvent({
        fn: 'fcdDeleteSession',
        requestId,
        uid,
        durationMs: Date.now() - startedAt,
        meta: { sessionId: input.sessionId },
      });
      return { deleted: true };
    } catch (error) {
      failCallable(error, { fn: 'fcdDeleteSession', requestId, uid, startedAt });
    }
  },
);
