import { onCall } from 'firebase-functions/v2/https';
import { FieldValue } from 'firebase-admin/firestore';
import { db } from '../shared/firebase';
import { requireStudent } from '../shared/auth';
import { appError, newRequestId } from '../shared/errors';
import { logEvent } from '../shared/logger';
import { AI_OPTIONS } from '../shared/options';
import { caseSubmitSchema, parseInput } from '../shared/validate';
import { failCallable } from '../shared/callable';
import { getAnswerKey, getCase, getSources } from '../shared/caseStore';
import type { CaseSubmitRequest, StudentFlag } from '../../../shared/contracts/case';
import { buildReport, evaluateFlag, scoreSubmission } from '../../../shared/scoring';
import { loadStudentSession, sanitizeFlags } from './flags';
import { evaluateFlagsWithAi } from './evaluate';

export const fcdCaseSubmit = onCall(
  { ...AI_OPTIONS, timeoutSeconds: 90 },
  async (request) => {
    const requestId = newRequestId();
    const startedAt = Date.now();
    const uid = request.auth?.uid;

    try {
      const profile = await requireStudent(uid);
      const input = parseInput(caseSubmitSchema, request.data) as CaseSubmitRequest;
      const session = await loadStudentSession(profile.uid, input.sessionId);

      if (session.status === 'report' && session.report && session.scores && session.evaluation) {
        return { report: session.report, scores: session.scores, evaluation: session.evaluation };
      }

      const [factCase, sources, answerKey] = await Promise.all([
        getCase(session.caseId),
        getSources(session.caseId),
        getAnswerKey(session.caseId),
      ]);
      if (!factCase) throw appError('CASE_NOT_FOUND', undefined, requestId);
      if (factCase.classroomId !== session.classroomId || factCase.classroomId !== profile.classroomId) {
        throw appError('FORBIDDEN', undefined, requestId);
      }
      if (!answerKey) throw appError('CASE_NOT_READY', undefined, requestId);

      const answerByClaim = new Map(answerKey.claims.map((answer) => [answer.claimId, answer]));
      for (const claim of factCase.claims) {
        if (!answerByClaim.has(claim.id)) {
          throw appError('CASE_NOT_READY', '이 사건의 답안이 완성되지 않았어요. 선생님께 알려 주세요.', requestId);
        }
      }

      const flags = sanitizeFlags(input.flags, factCase, sources, { requireComplete: true });
      const sourceById = new Map(sources.map((source) => [source.id, source]));

      const ai = await evaluateFlagsWithAi({
        uid: profile.uid,
        classroomId: profile.classroomId,
        sessionId: session.id,
        requestId,
        factCase,
        sources,
        answerKey,
        flags,
      });
      const aiByClaim = new Map((ai?.flags ?? []).map((item) => [item.claimId, item]));

      const evaluations = flags.map((flag: StudentFlag) => {
        const answer = answerByClaim.get(flag.claimId);
        if (!answer) throw appError('CASE_NOT_READY', undefined, requestId);
        const aiHint = aiByClaim.get(flag.claimId);
        return evaluateFlag(flag, answer, sourceById.get(flag.sourceId), aiHint);
      });

      const { scores, evaluation } = scoreSubmission(flags, answerKey, evaluations, {
        engine: ai ? 'ai' : 'rules',
        coachNote: ai?.coachNote,
      });
      const report = buildReport(
        factCase,
        answerKey,
        sources,
        flags,
        scores,
        evaluation.coachNote,
        evaluations,
      );

      await db.doc(`fcCaseSessions/${session.id}`).update({
        flags,
        evaluation,
        scores,
        report,
        status: 'report',
        submittedAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      });

      logEvent({
        fn: 'fcdCaseSubmit',
        requestId,
        uid,
        durationMs: Date.now() - startedAt,
        meta: {
          sessionId: session.id,
          flags: flags.length,
          total: scores.total,
          engine: evaluation.engine,
        },
      });

      return { report, scores, evaluation };
    } catch (error) {
      failCallable(error, { fn: 'fcdCaseSubmit', requestId, uid, startedAt });
    }
  },
);
