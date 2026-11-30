import { onCall } from 'firebase-functions/v2/https';
import { FieldValue } from 'firebase-admin/firestore';
import { db } from '../shared/firebase';
import { requireStudent } from '../shared/auth';
import { appError, newRequestId } from '../shared/errors';
import { logEvent } from '../shared/logger';
import { BASE_OPTIONS } from '../shared/options';
import { caseSaveFlagsSchema, parseInput } from '../shared/validate';
import { failCallable } from '../shared/callable';
import { getCase, getSources } from '../shared/caseStore';
import { GRADE_ERROR_TYPES, type CaseSession, type FactCase, type StudentFlag } from '../../../shared/contracts/case';
import { containsQuote, isValidQuoteLength } from '../../../shared/textMatch';

export function sanitizeFlags(
  rawFlags: StudentFlag[],
  factCase: FactCase,
  sources: Awaited<ReturnType<typeof getSources>>,
  options: { requireComplete: boolean },
): StudentFlag[] {
  if (rawFlags.length > 12) throw appError('INVALID_INPUT', '의심 표시가 너무 많아요.');
  const claimById = new Map(factCase.claims.map((claim) => [claim.id, claim]));
  const sourceById = new Map(sources.map((source) => [source.id, source]));
  const seen = new Set<string>();
  const allowedTypes = new Set(GRADE_ERROR_TYPES[factCase.gradeBand]);
  const result: StudentFlag[] = [];

  for (const flag of rawFlags) {
    if (!claimById.has(flag.claimId)) throw appError('INVALID_INPUT', '기사에 없는 주장이에요.');
    if (seen.has(flag.claimId)) throw appError('INVALID_INPUT', '같은 주장을 두 번 표시할 수 없어요.');
    seen.add(flag.claimId);

    const source = sourceById.get(flag.sourceId);
    if (!source) throw appError('INVALID_INPUT', '자료를 다시 골라 주세요.');
    if (!allowedTypes.has(flag.errorType)) {
      throw appError('INVALID_INPUT', '이 학년에서 고를 수 없는 오류 유형이에요.');
    }
    if (!isValidQuoteLength(flag.quote)) {
      throw appError('INVALID_INPUT', '인용문은 10자 이상 200자 이하로 골라 주세요.');
    }
    if (!containsQuote(source.body, flag.quote)) {
      throw appError('INVALID_INPUT', '인용문이 자료 본문에 그대로 있어야 해요.');
    }
    const verdict = flag.verdict.trim().slice(0, 300);
    if (options.requireComplete && verdict.length < 10) {
      throw appError('INVALID_INPUT', '판정 노트를 10자 이상 써 주세요.');
    }
    result.push({
      claimId: flag.claimId,
      errorType: flag.errorType,
      sourceId: flag.sourceId,
      quote: flag.quote.trim(),
      verdict,
    });
  }

  return result;
}

export async function loadStudentSession(
  uid: string,
  sessionId: string,
): Promise<CaseSession> {
  const snap = await db.doc(`fcCaseSessions/${sessionId}`).get();
  if (!snap.exists) throw appError('CASE_NOT_FOUND', '수사 기록을 찾을 수 없어요.');
  const session = { ...(snap.data() as CaseSession), id: snap.id };
  if (session.studentUid !== uid) throw appError('FORBIDDEN');
  return session;
}

export const fcdCaseSaveFlags = onCall(
  { ...BASE_OPTIONS, timeoutSeconds: 20 },
  async (request) => {
    const requestId = newRequestId();
    const startedAt = Date.now();
    const uid = request.auth?.uid;

    try {
      const profile = await requireStudent(uid);
      const input = parseInput(caseSaveFlagsSchema, request.data) as {
        sessionId: string;
        flags: StudentFlag[];
      };
      const session = await loadStudentSession(profile.uid, input.sessionId);
      if (session.status !== 'investigating') {
        throw appError('SESSION_CLOSED', undefined, requestId);
      }
      const [factCase, sources] = await Promise.all([getCase(session.caseId), getSources(session.caseId)]);
      if (!factCase) throw appError('CASE_NOT_FOUND', undefined, requestId);
      if (factCase.classroomId !== session.classroomId) throw appError('FORBIDDEN', undefined, requestId);

      const flags = sanitizeFlags(input.flags, factCase, sources, { requireComplete: false });
      await db.doc(`fcCaseSessions/${session.id}`).update({
        flags,
        updatedAt: FieldValue.serverTimestamp(),
      });

      logEvent({
        fn: 'fcdCaseSaveFlags',
        requestId,
        uid,
        durationMs: Date.now() - startedAt,
        meta: { sessionId: session.id, flagCount: flags.length },
      });

      return { flags, savedAt: new Date().toISOString() };
    } catch (error) {
      failCallable(error, { fn: 'fcdCaseSaveFlags', requestId, uid, startedAt });
    }
  },
);
