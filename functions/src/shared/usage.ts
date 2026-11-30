import { FieldValue } from 'firebase-admin/firestore';
import { db } from './firebase';
import { appError } from './errors';

export type AiUsageKind = 'student' | 'teacher';

export interface AiUsageContext {
  uid: string;
  kind: AiUsageKind;
  feature: string;
  classroomId?: string;
}

export interface AiUsageInfo {
  promptTokens: number;
  completionTokens: number;
  reasoningTokens: number;
  costUsd: number;
}

function numberValue(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

export function usageFromResponse(raw: unknown): AiUsageInfo {
  const usage = (raw ?? {}) as {
    prompt_tokens?: unknown;
    completion_tokens?: unknown;
    completion_tokens_details?: { reasoning_tokens?: unknown };
    opencode?: { list_cost?: unknown };
  };
  return {
    promptTokens: Math.round(numberValue(usage.prompt_tokens)),
    completionTokens: Math.round(numberValue(usage.completion_tokens)),
    reasoningTokens: Math.round(numberValue(usage.completion_tokens_details?.reasoning_tokens)),
    costUsd: Math.max(0, numberValue(usage.opencode?.list_cost)),
  };
}

function kstDate(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Seoul',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

function kstMonth(): string {
  return kstDate().slice(0, 7);
}

export function dailyLimitFor(kind: AiUsageKind): number {
  const raw = kind === 'teacher' ? process.env.TEACHER_DAILY_CALL_LIMIT : process.env.STUDENT_DAILY_CALL_LIMIT;
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : kind === 'teacher' ? 80 : 30;
}

export async function checkDailyQuota(uid: string, kind: AiUsageKind): Promise<void> {
  const snap = await db.doc(`fcAiUsage/${uid}_${kstDate()}`).get();
  if (!snap.exists) return;
  if (Number(snap.data()?.calls ?? 0) >= dailyLimitFor(kind)) {
    throw appError('QUOTA_EXCEEDED');
  }
}

export function monthlyBudgetLimit(): number {
  const parsed = Number(process.env.AI_MONTHLY_BUDGET_USD);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 40;
}

export async function checkBudget(): Promise<void> {
  const snap = await db.doc('fcSystem/aiBudget').get();
  if (!snap.exists) return;
  const data = snap.data() ?? {};
  if (data.month !== kstMonth()) return;
  if (Number(data.costUsd ?? 0) >= monthlyBudgetLimit()) {
    throw appError('AI_UNAVAILABLE', '이번 달 AI 사용이 한도에 도달했어요. 선생님께 알려 주세요.');
  }
}

export async function recordAiUsage(args: AiUsageContext & {
  usage: AiUsageInfo;
  model: string;
  sessionId: string;
}): Promise<void> {
  const date = kstDate();
  const month = kstMonth();
  const { usage } = args;

  await db.doc(`fcAiUsage/${args.uid}_${date}`).set(
    {
      uid: args.uid,
      date,
      kind: args.kind,
      feature: args.feature,
      classroomId: args.classroomId ?? null,
      calls: FieldValue.increment(1),
      promptTokens: FieldValue.increment(usage.promptTokens),
      completionTokens: FieldValue.increment(usage.completionTokens),
      reasoningTokens: FieldValue.increment(usage.reasoningTokens),
      costUsd: FieldValue.increment(usage.costUsd),
      lastModel: args.model,
      updatedAt: FieldValue.serverTimestamp(),
    },
    { merge: true },
  );

  const budgetRef = db.doc('fcSystem/aiBudget');
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(budgetRef);
    const current = snap.exists ? snap.data() ?? {} : {};
    const monthCost = current.month === month ? Number(current.costUsd ?? 0) : 0;
    tx.set(
      budgetRef,
      {
        month,
        costUsd: monthCost + usage.costUsd,
        calls: Number(current.month === month ? current.calls ?? 0 : 0) + 1,
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true },
    );
  });

  console.log(
    JSON.stringify({
      severity: 'INFO',
      fn: 'aiUsage',
      feature: args.feature,
      model: args.model,
      promptTokens: usage.promptTokens,
      completionTokens: usage.completionTokens,
      costUsd: usage.costUsd,
      sessionId: args.sessionId,
    }),
  );
}

function dateValue(value: unknown): Date | null {
  if (!value) return null;
  if (value instanceof Date) return value;
  if (typeof value === 'object' && value !== null) {
    const candidate = value as { toDate?: () => Date; seconds?: number };
    if (typeof candidate.toDate === 'function') return candidate.toDate();
    if (typeof candidate.seconds === 'number') return new Date(candidate.seconds * 1000);
  }
  return null;
}

export async function usageSummary(
  uid: string,
  classroomId?: string | null,
): Promise<{
  today: { calls: number; promptTokens: number; completionTokens: number; costUsd: number };
  month: { calls: number; costUsd: number };
  budget: { limitUsd: number; usedUsd: number; ratio: number };
  aiHealth: { total: number; success: number; fallback: number; error: number; fallbackRate: number };
  ops: { clientErrors7d: number; lastCleanupAt: string | null; cleanupStale: boolean };
}> {
  const today = kstDate();
  const month = kstMonth();
  const todaySnap = await db.doc(`fcAiUsage/${uid}_${today}`).get();
  const todayData = todaySnap.data() ?? {};
  const monthSnap = await db.collection('fcAiUsage').where('uid', '==', uid).limit(40).get();
  let calls = 0;
  let costUsd = 0;
  for (const doc of monthSnap.docs) {
    const data = doc.data();
    if (typeof data.date === 'string' && data.date.startsWith(month)) {
      calls += Number(data.calls ?? 0);
      costUsd += Number(data.costUsd ?? 0);
    }
  }

  const health = { total: 0, success: 0, fallback: 0, error: 0, fallbackRate: 0 };
  if (classroomId) {
    const events = await db.collection('fcAiEvents').where('classroomId', '==', classroomId).limit(300).get();
    const cutoff = Date.now() - 7 * 24 * 60 * 60 * 1000;
    for (const doc of events.docs) {
      const data = doc.data();
      const createdAt = data.createdAt?.toDate?.() as Date | undefined;
      if (!createdAt || createdAt.getTime() < cutoff) continue;
      health.total += 1;
      if (data.outcome === 'success') health.success += 1;
      else if (data.outcome === 'fallback') health.fallback += 1;
      else if (data.outcome === 'error') health.error += 1;
    }
    health.fallbackRate = health.total > 0 ? Math.round(((health.fallback + health.error) / health.total) * 100) : 0;
  }

  const limitUsd = monthlyBudgetLimit();
  const budgetSnap = await db.doc('fcSystem/aiBudget').get();
  const budgetData = budgetSnap.data() ?? {};
  const appBudgetUsed =
    budgetData.month === month ? Number(budgetData.costUsd ?? 0) : 0;

  const cutoff = Date.now() - 7 * 24 * 60 * 60 * 1000;
  let clientErrors7d = 0;
  if (classroomId) {
    const errors = await db.collection('fcClientErrors').where('classroomId', '==', classroomId).limit(300).get();
    clientErrors7d = errors.docs.filter((doc) => {
      const createdAt = dateValue(doc.data().createdAt);
      return Boolean(createdAt && createdAt.getTime() >= cutoff);
    }).length;
  }

  const cleanupSnap = await db.collection('fcAuditLogs').where('action', '==', 'cleanupExpired').limit(20).get();
  let lastCleanupAt: Date | null = null;
  for (const doc of cleanupSnap.docs) {
    const createdAt = dateValue(doc.data().createdAt);
    if (createdAt && (!lastCleanupAt || createdAt.getTime() > lastCleanupAt.getTime())) lastCleanupAt = createdAt;
  }
  const cleanupHours = lastCleanupAt ? (Date.now() - lastCleanupAt.getTime()) / (60 * 60 * 1000) : null;

  return {
    today: {
      calls: Number(todayData.calls ?? 0),
      promptTokens: Number(todayData.promptTokens ?? 0),
      completionTokens: Number(todayData.completionTokens ?? 0),
      costUsd: Number(todayData.costUsd ?? 0),
    },
    month: { calls, costUsd },
    budget: {
      limitUsd,
      usedUsd: appBudgetUsed,
      ratio: Math.min(1, appBudgetUsed / limitUsd),
    },
    aiHealth: health,
    ops: {
      clientErrors7d,
      lastCleanupAt: lastCleanupAt?.toISOString() ?? null,
      cleanupStale: cleanupHours !== null && cleanupHours >= 36,
    },
  };
}
