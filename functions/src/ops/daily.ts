import { FieldValue } from 'firebase-admin/firestore';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { db } from '../shared/firebase';
import { newRequestId } from '../shared/errors';
import { logEvent } from '../shared/logger';
import { REGION } from '../shared/options';
import {
  collectAiMetrics,
  collectClientErrorMetrics,
  collectSessionMetrics,
  kstDate,
  kstDayStart,
  latestCleanupInfo,
  readBudgetInfo,
} from './metrics';

/**
 * 파일럿·운영 기간에 매일 한 번 앱 지표를 요약한다.
 * `fcOpsDaily/{YYYY-MM-DD}` 문서는 관리자만 읽을 수 있다.
 */
export async function runOpsDaily(): Promise<{ date: string; sessionsStarted: number; submitted: number; aiFallbackRate: number; clientErrors: number; budgetRatio: number }> {
  const requestId = newRequestId();
  const startedAt = Date.now();
  const end = kstDayStart();
  const start = new Date(end.getTime() - 24 * 60 * 60 * 1000);
  const date = kstDate(start);

  const [sessions, ai, clientErrors, cleanup, budget] = await Promise.all([
    collectSessionMetrics(start, end),
    collectAiMetrics(start, 1000, end),
    collectClientErrorMetrics(start, 1000, end),
    latestCleanupInfo(),
    readBudgetInfo(),
  ]);

  await db.collection('fcOpsDaily').doc(date).set(
    {
      date,
      sessions,
      ai,
      clientErrors,
      budget,
      cleanup: {
        lastRunAt: cleanup.lastRunAt?.toISOString() ?? null,
        hoursSince: cleanup.hoursSince,
        stale: cleanup.stale,
      },
      generatedAt: FieldValue.serverTimestamp(),
    },
    { merge: true },
  );

  logEvent({
    fn: 'fcdOpsDaily',
    requestId,
    durationMs: Date.now() - startedAt,
    meta: {
      date,
      sessionsStarted: sessions.started,
      submitted: sessions.submitted,
      completionRate: sessions.completionRate,
      aiTotal: ai.total,
      aiFallbackRate: ai.fallbackRate,
      clientErrors: clientErrors.total,
      budgetRatio: budget.ratio,
      cleanupStale: cleanup.stale,
    },
  });

  return {
    date,
    sessionsStarted: sessions.started,
    submitted: sessions.submitted,
    aiFallbackRate: ai.fallbackRate,
    clientErrors: clientErrors.total,
    budgetRatio: budget.ratio,
  };
}

export const fcdOpsDaily = onSchedule(
  {
    region: REGION,
    schedule: 'every day 04:10',
    timeZone: 'Asia/Seoul',
    timeoutSeconds: 120,
    memory: '256MiB',
  },
  async () => {
    await runOpsDaily();
  },
);
