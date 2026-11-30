import { onCall } from 'firebase-functions/v2/https';
import { FieldValue } from 'firebase-admin/firestore';
import { db, toIso } from '../shared/firebase';
import { requireStudent } from '../shared/auth';
import { appError, newRequestId } from '../shared/errors';
import { logEvent } from '../shared/logger';
import { BASE_OPTIONS } from '../shared/options';
import { caseStartSchema, parseInput } from '../shared/validate';
import { failCallable } from '../shared/callable';
import { getAnswerKey, getCase, getSources } from '../shared/caseStore';
import type {
  CaseStartRequest,
  CaseStartResponse,
  CaseSession,
  FactCase,
} from '../../../shared/contracts/case';

function publicCase(factCase: FactCase): FactCase {
  return {
    ...factCase,
    createdAt: toIso(factCase.createdAt),
    updatedAt: toIso(factCase.updatedAt),
    publishedAt: toIso(factCase.publishedAt),
  };
}

export const fcdCaseStart = onCall(
  { ...BASE_OPTIONS, timeoutSeconds: 30 },
  async (request): Promise<CaseStartResponse> => {
    const requestId = newRequestId();
    const startedAt = Date.now();
    const uid = request.auth?.uid;

    try {
      const profile = await requireStudent(uid);
      const input = parseInput(caseStartSchema, request.data) as CaseStartRequest;

      const [factCase, sources, answerKey] = await Promise.all([
        getCase(input.caseId),
        getSources(input.caseId),
        getAnswerKey(input.caseId),
      ]);
      if (!factCase) throw appError('CASE_NOT_FOUND', undefined, requestId);
      if (factCase.classroomId !== profile.classroomId) {
        throw appError('FORBIDDEN', undefined, requestId);
      }
      if (factCase.status !== 'published') {
        throw appError('CASE_NOT_READY', undefined, requestId);
      }
      if (!answerKey) throw appError('CASE_NOT_READY', '사건 답안이 아직 준비되지 않았어요.', requestId);

      const sessionRef = db.doc(`fcCaseSessions/${uid}_${input.caseId}`);
      const session = await db.runTransaction(async (tx) => {
        const snap = await tx.get(sessionRef);
        if (snap.exists) {
          const data = snap.data() as CaseSession;
          if (data.studentUid !== uid) throw appError('FORBIDDEN', undefined, requestId);
          return data;
        }
        const fresh: Omit<CaseSession, 'id'> = {
          caseId: input.caseId,
          classroomId: profile.classroomId,
          studentUid: profile.uid,
          studentLabel: profile.label || '수사관',
          status: 'investigating',
          startedAt: FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp(),
          flags: [],
          hintsUsed: 0,
          promptVersion: factCase.promptVersion,
        };
        tx.set(sessionRef, fresh);
        return { ...fresh, id: sessionRef.id } as CaseSession;
      });

      const hintsUsed = Number(session.hintsUsed ?? 0);
      const errorCount = answerKey.claims.filter((claim) => claim.isFalse).length;

      logEvent({
        fn: 'fcdCaseStart',
        requestId,
        uid,
        durationMs: Date.now() - startedAt,
        meta: { caseId: input.caseId, resumed: session.status === 'investigating' },
      });

      return {
        sessionId: sessionRef.id,
        case: publicCase(factCase),
        sources,
        mission: {
          errorCount,
          claimCount: factCase.claims.length,
          sourceCount: sources.length,
          estimatedMinutes: factCase.estimatedMinutes,
        },
        flags: Array.isArray(session.flags) ? session.flags : [],
        hintsUsed,
        hintsRemaining: Math.max(0, 3 - hintsUsed),
        status: session.status,
        alreadySubmitted: session.status === 'report',
      };
    } catch (error) {
      failCallable(error, { fn: 'fcdCaseStart', requestId, uid, startedAt });
    }
  },
);
