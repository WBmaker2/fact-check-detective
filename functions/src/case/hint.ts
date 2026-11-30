import { onCall } from 'firebase-functions/v2/https';
import { FieldValue } from 'firebase-admin/firestore';
import { db } from '../shared/firebase';
import { requireStudent } from '../shared/auth';
import { appError, newRequestId } from '../shared/errors';
import { logEvent } from '../shared/logger';
import { BASE_OPTIONS } from '../shared/options';
import { caseHintSchema, parseInput } from '../shared/validate';
import { failCallable } from '../shared/callable';
import { getAnswerKey } from '../shared/caseStore';
import { loadStudentSession } from './flags';

export const fcdCaseHint = onCall(
  { ...BASE_OPTIONS, timeoutSeconds: 20 },
  async (request) => {
    const requestId = newRequestId();
    const startedAt = Date.now();
    const uid = request.auth?.uid;

    try {
      const profile = await requireStudent(uid);
      const input = parseInput(caseHintSchema, request.data) as { sessionId: string };
      const session = await loadStudentSession(profile.uid, input.sessionId);
      if (session.status !== 'investigating') throw appError('SESSION_CLOSED', undefined, requestId);

      const hintsUsed = Number(session.hintsUsed ?? 0);
      if (hintsUsed >= 3) {
        throw appError('QUOTA_EXCEEDED', '이 사건의 힌트를 모두 사용했어요.', requestId);
      }
      const answerKey = await getAnswerKey(session.caseId);
      if (!answerKey) throw appError('CASE_NOT_READY', undefined, requestId);
      const hint = answerKey.hints.find((item) => item.level === hintsUsed + 1) ?? answerKey.hints[0];
      if (!hint) throw appError('CASE_NOT_READY', undefined, requestId);

      await db.doc(`fcCaseSessions/${session.id}`).update({
        hintsUsed: hintsUsed + 1,
        updatedAt: FieldValue.serverTimestamp(),
      });

      logEvent({
        fn: 'fcdCaseHint',
        requestId,
        uid,
        durationMs: Date.now() - startedAt,
        meta: { sessionId: session.id, level: hint.level },
      });

      return { hint, hintsRemaining: Math.max(0, 3 - (hintsUsed + 1)) };
    } catch (error) {
      failCallable(error, { fn: 'fcdCaseHint', requestId, uid, startedAt });
    }
  },
);
