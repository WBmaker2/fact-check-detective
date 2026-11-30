import { onCall } from 'firebase-functions/v2/https';
import { requireTeacher } from '../shared/auth';
import { newRequestId } from '../shared/errors';
import { logEvent } from '../shared/logger';
import { AI_OPTIONS } from '../shared/options';
import { caseIdSchema, parseInput } from '../shared/validate';
import { failCallable } from '../shared/callable';
import { requireCaseForTeacher } from '../shared/caseStore';
import { checkBudget, checkDailyQuota } from '../shared/usage';
import { buildLocalQuality, scanSafety } from '../shared/safety';
import { validateCaseBundle } from '../../../shared/scoring';
import { isMockMode } from '../ai/opencode';
import { callStructured } from '../ai/parse';
import { buildQualityMessages } from '../ai/prompts';
import { aiQualitySchema, type AiQuality } from '../ai/schemas';
import type { CaseQuality, CaseQualityResponse } from '../../../shared/contracts/case';
import { db } from '../shared/firebase';
import { recordAiEvent } from '../shared/aiEvents';

function mergeQuality(local: CaseQuality, ai: AiQuality): CaseQuality {
  const flags = [...local.flags];
  for (const flag of ai.flags) {
    if (!flags.some((item) => item.code === flag.code && item.message === flag.message)) flags.push(flag);
  }
  const fatal = flags.some((item) => item.severity === 'fatal');
  const scores = {
    grounding: Math.min(local.scores.grounding, ai.scores.grounding),
    clarity: ai.scores.clarity,
    curriculumFit: ai.scores.curriculumFit,
    safety: Math.min(local.scores.safety, ai.scores.safety),
    readingLevel: ai.scores.readingLevel,
  };
  const overall = Math.round(
    scores.grounding * 0.35 +
      scores.clarity * 0.15 +
      scores.curriculumFit * 0.15 +
      scores.safety * 0.25 +
      scores.readingLevel * 0.1,
  );
  return {
    overall,
    scores,
    flags,
    suggestedEdits: [...new Set([...local.suggestedEdits, ...ai.suggestedEdits])].slice(0, 6),
    verdict: fatal || local.verdict === 'reject' || ai.verdict === 'reject'
      ? 'reject'
      : local.verdict === 'approve' && ai.verdict === 'approve' && overall >= 80
        ? 'approve'
        : 'review',
    checkedAt: new Date().toISOString(),
  };
}

export const fcdCaseQuality = onCall(
  { ...AI_OPTIONS, timeoutSeconds: 90 },
  async (request): Promise<CaseQualityResponse> => {
    const requestId = newRequestId();
    const startedAt = Date.now();
    const uid = request.auth?.uid;

    try {
      const profile = await requireTeacher(uid);
      const input = parseInput(caseIdSchema, request.data) as { caseId: string };
      const bundle = await requireCaseForTeacher(profile, input.caseId);

      const validation = validateCaseBundle(bundle.case, bundle.sources, bundle.answerKey);
      const local = buildLocalQuality(
        bundle.case,
        bundle.sources.map((source) => source.body),
        validation,
      );
      const safety = scanSafety(
        [
          bundle.case.title,
          bundle.case.subtitle,
          ...bundle.case.article.paragraphs.map((item) => item.text),
          ...bundle.sources.map((item) => item.body),
        ].join('\n'),
      );
      if (safety.some((item) => item.severity === 'fatal')) local.verdict = 'reject';

      let quality = local;
      if (!isMockMode()) {
        const aiStartedAt = Date.now();
        try {
          await checkDailyQuota(profile.uid, 'teacher');
          await checkBudget();
          const ai = await callStructured({
            schema: aiQualitySchema,
            messages: buildQualityMessages(bundle.case, bundle.sources, bundle.answerKey),
            sessionId: `quality-${input.caseId}`,
            requestId,
            effort: 'none',
            temperature: 0.2,
            maxTokens: 4000,
            usageContext: {
              uid: profile.uid,
              kind: 'teacher',
              feature: 'case_quality',
              classroomId: profile.classroomId ?? undefined,
            },
            deadlineAt: Date.now() + 65_000,
          });
          quality = mergeQuality(local, ai);
          await recordAiEvent({
            uid: profile.uid,
            classroomId: profile.classroomId ?? undefined,
            feature: 'case_quality',
            outcome: 'success',
            durationMs: Date.now() - aiStartedAt,
          });
        } catch {
          quality = local;
          await recordAiEvent({
            uid: profile.uid,
            classroomId: profile.classroomId ?? undefined,
            feature: 'case_quality',
            outcome: 'fallback',
            code: 'AI_QUALITY_FALLBACK',
            durationMs: Date.now() - aiStartedAt,
          });
        }
      }

      await db.doc(`fcCaseAnswers/${input.caseId}`).update({ quality });

      logEvent({
        fn: 'fcdCaseQuality',
        requestId,
        uid,
        durationMs: Date.now() - startedAt,
        meta: { caseId: input.caseId, overall: quality.overall, verdict: quality.verdict },
      });

      return { quality };
    } catch (error) {
      failCallable(error, { fn: 'fcdCaseQuality', requestId, uid, startedAt });
    }
  },
);
