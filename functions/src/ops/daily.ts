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
  collectUsageMetrics,
  kstDate,
  kstDayStart,
  latestCleanupInfo,
} from './metrics';

/**
 * 파일럿·운영 기간에 매일 한 번 앱 지표를 요약한다.
 * `fcOpsDaily/{YYYY-MM-DD}` 문서는 관리자만 읽을 수 있다.
 */
export async function runOpsDaily(): Promise<{ date: string; sessionsStarted: number; submitted: number; aiFallbackRate: number; clientErrors: number; promptTokens: number; completionTokens: number }> {
  const requestId = newRequestId();
  const startedAt = Date.now();
  const end = kstDayStart();
  const start = new Date(end.getTime() - 24 * 60 * 60 * 1000);
  const date = kstDate(start);

  const [sessions, ai, usage, clientErrors, cleanup] = await Promise.all([
    collectSessionMetrics(start, end),
    collectAiMetrics(start, 1000, end),
    collectUsageMetrics(date),
    collectClientErrorMetrics(start, 5000, end),
    latestCleanupInfo(),
  ]);

  await db.collection('fcOpsDaily').doc(date).set(
    {
      date,
      sessions,
      ai,
      usage,
      clientErrors,
      cleanup: {
        lastRunAt: cleanup.lastRunAt?.toISOString() ?? null,
        hoursSince: cleanup.hoursSince,
        stale: cleanup.stale,
      },
      generatedAt: FieldValue.serverTimestamp(),
    },
    { merge: true },
  );

  // 하루 50건을 넘은 화면 오류는 P3로 남긴다. Cloud Logging에서 검색·알림에 쓸 수 있다.
  for (const item of clientErrors.p3) {
    console.log(
      JSON.stringify({
        severity: 'WARNING',
        fn: 'fcdOpsDaily',
        code: 'OPS_P3',
        opsAlert: {
          level: 'P3',
          key: `fingerprint-${item.fingerprint}`,
          title: `화면 오류 fingerprint가 하루 50건을 넘었어요 (${item.fingerprint})`,
          message: `${item.count}건 · ${item.route || '경로 없음'} · ${item.message || '메시지 없음'}`,
        },
        date,
        at: new Date().toISOString(),
      }),
    );
  }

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
      promptTokens: usage.promptTokens,
      completionTokens: usage.completionTokens,
      clientErrors: clientErrors.total,
      p3Fingerprints: clientErrors.p3.length,
      cleanupStale: cleanup.stale,
    },
  });

  return {
    date,
    sessionsStarted: sessions.started,
    submitted: sessions.submitted,
    aiFallbackRate: ai.fallbackRate,
    clientErrors: clientErrors.total,
    promptTokens: usage.promptTokens,
    completionTokens: usage.completionTokens,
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
