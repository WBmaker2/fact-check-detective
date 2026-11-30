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

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * 최근 7일(어제까지)의 수업·AI·오류·예산을 주간 단위로 묶는다.
 * `fcOpsWeekly/{weekStart}` 문서는 관리자만 읽는다.
 */
export async function runOpsWeekly(): Promise<{
  weekStart: string;
  weekEnd: string;
  sessionsStarted: number;
  submitted: number;
  aiFallbackRate: number;
  clientErrors: number;
  p3Fingerprints: number;
}> {
  const requestId = newRequestId();
  const startedAt = Date.now();
  const end = kstDayStart();
  const start = new Date(end.getTime() - WEEK_MS);
  const weekStart = kstDate(start);
  const weekEnd = kstDate(new Date(end.getTime() - 24 * 60 * 60 * 1000));

  const [sessions, ai, clientErrors, budget, cleanup, dailySnap] = await Promise.all([
    collectSessionMetrics(start, end),
    collectAiMetrics(start, 5000, end),
    collectClientErrorMetrics(start, 5000, end),
    readBudgetInfo(),
    latestCleanupInfo(),
    db
      .collection('fcOpsDaily')
      .where('date', '>=', weekStart)
      .where('date', '<=', weekEnd)
      .get(),
  ]);

  const daily = dailySnap.docs
    .map((doc) => {
      const data = doc.data();
      const daySessions = (data.sessions ?? {}) as Record<string, unknown>;
      const dayAi = (data.ai ?? {}) as Record<string, unknown>;
      const dayErrors = (data.clientErrors ?? {}) as Record<string, unknown>;
      const dayBudget = (data.budget ?? {}) as Record<string, unknown>;
      return {
        date: typeof data.date === 'string' ? data.date : doc.id,
        sessions: {
          started: Number(daySessions.started ?? 0),
          completed: Number(daySessions.completed ?? 0),
          completionRate: Number(daySessions.completionRate ?? 0),
          submitted: Number(daySessions.submitted ?? 0),
        },
        ai: {
          total: Number(dayAi.total ?? 0),
          fallback: Number(dayAi.fallback ?? 0),
          error: Number(dayAi.error ?? 0),
          fallbackRate: Number(dayAi.fallbackRate ?? 0),
        },
        clientErrors: { total: Number(dayErrors.total ?? 0) },
        budget: {
          costUsd: Number(dayBudget.costUsd ?? 0),
          ratio: Number(dayBudget.ratio ?? 0),
        },
      };
    })
    .sort((a, b) => a.date.localeCompare(b.date));

  await db.collection('fcOpsWeekly').doc(weekStart).set(
    {
      weekStart,
      weekEnd,
      days: 7,
      sessions,
      ai,
      clientErrors,
      budget,
      cleanup: {
        lastRunAt: cleanup.lastRunAt?.toISOString() ?? null,
        hoursSince: cleanup.hoursSince,
        stale: cleanup.stale,
      },
      daily,
      generatedAt: FieldValue.serverTimestamp(),
    },
    { merge: true },
  );

  logEvent({
    fn: 'fcdOpsWeekly',
    requestId,
    durationMs: Date.now() - startedAt,
    meta: {
      weekStart,
      weekEnd,
      sessionsStarted: sessions.started,
      submitted: sessions.submitted,
      completionRate: sessions.completionRate,
      aiTotal: ai.total,
      aiFallbackRate: ai.fallbackRate,
      clientErrors: clientErrors.total,
      p3Fingerprints: clientErrors.p3.length,
      budgetRatio: budget.ratio,
    },
  });

  return {
    weekStart,
    weekEnd,
    sessionsStarted: sessions.started,
    submitted: sessions.submitted,
    aiFallbackRate: ai.fallbackRate,
    clientErrors: clientErrors.total,
    p3Fingerprints: clientErrors.p3.length,
  };
}

export const fcdOpsWeekly = onSchedule(
  {
    region: REGION,
    schedule: 'every monday 04:20',
    timeZone: 'Asia/Seoul',
    timeoutSeconds: 180,
    memory: '256MiB',
  },
  async () => {
    await runOpsWeekly();
  },
);
