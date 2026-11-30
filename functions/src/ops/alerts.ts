import { FieldValue } from 'firebase-admin/firestore';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { db } from '../shared/firebase';
import { newRequestId } from '../shared/errors';
import { REGION } from '../shared/options';
import {
  collectAiMetrics,
  collectClientErrorMetrics,
  latestCleanupInfo,
  readBudgetInfo,
  toDate,
} from './metrics';

type AlertLevel = 'P1' | 'P2' | 'P3';

interface AlertInput {
  key: string;
  level: AlertLevel;
  title: string;
  message: string;
  cooldownMs: number;
  meta?: Record<string, unknown>;
}

const HOUR = 60 * 60 * 1000;

async function recentlySent(key: string, cooldownMs: number): Promise<boolean> {
  const snap = await db.doc(`fcOpsAlerts/${key}`).get();
  if (!snap.exists) return false;
  const lastSentAt = toDate(snap.data()?.lastSentAt);
  return Boolean(lastSentAt && Date.now() - lastSentAt.getTime() < cooldownMs);
}

async function postToSlack(text: string): Promise<void> {
  const webhook = process.env.OPS_SLACK_WEBHOOK_URL?.trim();
  if (!webhook) return;
  try {
    const response = await fetch(webhook, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ text }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) {
      console.log(
        JSON.stringify({
          severity: 'WARNING',
          fn: 'fcdOpsAlertScan',
          code: 'OPS_SLACK_FAILED',
          status: response.status,
        }),
      );
    }
  } catch (error) {
    console.log(
      JSON.stringify({
        severity: 'WARNING',
        fn: 'fcdOpsAlertScan',
        code: 'OPS_SLACK_FAILED',
        message: error instanceof Error ? error.message : 'unknown',
      }),
    );
  }
}

/**
 * 앱 지표 기준 P2 알림을 15분마다 확인한다.
 * 같은 알림은 cooldown 동안 다시 보내지 않는다. 학생 이름·판정 원문은 보내지 않는다.
 */
async function sendAlert(input: AlertInput): Promise<void> {
  if (await recentlySent(input.key, input.cooldownMs)) return;

  const text = `[${input.level}] ${input.title}\n${input.message}`;
  // Cloud Logging 알림 정책이 이 로그를 읽을 수 있도록 구조화해 남긴다.
  console.log(
    JSON.stringify({
      severity: input.level === 'P1' ? 'ERROR' : 'WARNING',
      fn: 'fcdOpsAlertScan',
      code: 'OPS_ALERT',
      opsAlert: {
        level: input.level,
        key: input.key,
        title: input.title,
        message: input.message,
        ...input.meta,
      },
      at: new Date().toISOString(),
    }),
  );
  await postToSlack(text);
  await db.doc(`fcOpsAlerts/${input.key}`).set(
    {
      level: input.level,
      title: input.title,
      message: input.message,
      lastSentAt: FieldValue.serverTimestamp(),
      ...(input.meta ?? {}),
    },
    { merge: true },
  );
}

export async function runOpsAlertScan(): Promise<{ aiTotal: number; aiFallbackRate: number; clientErrors: number; budgetRatio: number; cleanupStale: boolean }> {
  const requestId = newRequestId();
  const startedAt = Date.now();
  const now = new Date();
  const [ai, clientErrors, budget, cleanup] = await Promise.all([
    collectAiMetrics(new Date(now.getTime() - HOUR)),
    collectClientErrorMetrics(new Date(now.getTime() - 5 * 60 * 1000)),
    readBudgetInfo(),
    latestCleanupInfo(now),
  ]);

  if (ai.total >= 10 && ai.fallbackRate > 20) {
    await sendAlert({
      key: 'ai-fallback',
      level: 'P2',
      title: 'AI 폴백·오류가 1시간 20%를 넘었어요',
      message: `최근 1시간 AI 호출 ${ai.total}건 중 폴백·오류 ${ai.fallback + ai.error}건(${ai.fallbackRate}%)입니다. 모델·예산·게이트웨이를 확인하세요.`,
      cooldownMs: HOUR,
      meta: { total: ai.total, fallback: ai.fallback, error: ai.error, rate: ai.fallbackRate },
    });
  }

  if (clientErrors.total >= 20) {
    const top = clientErrors.top[0];
    await sendAlert({
      key: 'client-errors',
      level: 'P2',
      title: '클라이언트 오류가 5분 동안 20건 넘게 발생했어요',
      message: `최근 5분 오류 ${clientErrors.total}건입니다.${top ? ` 상위 fingerprint ${top.fingerprint} (${top.route || '경로 없음'}).` : ''} 최근 배포를 확인하세요.`,
      cooldownMs: 30 * 60 * 1000,
      meta: {
        total: clientErrors.total,
        topFingerprint: top?.fingerprint ?? null,
        topRoute: top?.route ?? null,
      },
    });
  }

  if (budget.ratio >= 0.8) {
    await sendAlert({
      key: 'budget-80',
      level: 'P2',
      title: 'AI 월 예산이 80%를 넘었어요',
      message: `이번 달 AI 비용 $${budget.costUsd.toFixed(2)} / $${budget.limitUsd.toFixed(0)} (${Math.round(budget.ratio * 100)}%). AI 사건 생성·품질 검사 빈도를 줄이고 교사에게 안내하세요.`,
      cooldownMs: 24 * HOUR,
      meta: { costUsd: budget.costUsd, limitUsd: budget.limitUsd, ratio: budget.ratio },
    });
  }

  if (cleanup.lastRunAt && cleanup.stale) {
    await sendAlert({
      key: 'cleanup-stale',
      level: 'P2',
      title: '데이터 정리 작업이 36시간 넘게 실행되지 않았어요',
      message: `마지막 정리 작업은 ${cleanup.lastRunAt.toISOString()}입니다. Cloud Scheduler와 fcdCleanupExpired 로그를 확인하세요.`,
      cooldownMs: 24 * HOUR,
      meta: { lastRunAt: cleanup.lastRunAt.toISOString(), hoursSince: cleanup.hoursSince },
    });
  }

  console.log(
    JSON.stringify({
      severity: 'INFO',
      fn: 'fcdOpsAlertScan',
      requestId,
      durationMs: Date.now() - startedAt,
      meta: {
        aiTotal: ai.total,
        aiFallbackRate: ai.fallbackRate,
        clientErrors: clientErrors.total,
        budgetRatio: budget.ratio,
        cleanupStale: cleanup.stale,
      },
    }),
  );

  return {
    aiTotal: ai.total,
    aiFallbackRate: ai.fallbackRate,
    clientErrors: clientErrors.total,
    budgetRatio: budget.ratio,
    cleanupStale: cleanup.stale,
  };
}

export const fcdOpsAlertScan = onSchedule(
  {
    region: REGION,
    schedule: 'every 15 minutes',
    timeZone: 'Asia/Seoul',
    timeoutSeconds: 120,
    memory: '256MiB',
  },
  async () => {
    await runOpsAlertScan();
  },
);
