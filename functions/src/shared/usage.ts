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
}

function numberValue(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

/** Gemini generateContent 응답의 usageMetadata를 토큰 수로 바꾼다. */
export function usageFromResponse(raw: unknown): AiUsageInfo {
  const usage = (raw ?? {}) as {
    promptTokenCount?: unknown;
    candidatesTokenCount?: unknown;
    thoughtsTokenCount?: unknown;
    prompt_tokens?: unknown;
    completion_tokens?: unknown;
  };
  return {
    promptTokens: Math.round(numberValue(usage.promptTokenCount ?? usage.prompt_tokens)),
    completionTokens: Math.round(numberValue(usage.candidatesTokenCount ?? usage.completion_tokens)),
    reasoningTokens: Math.round(numberValue(usage.thoughtsTokenCount)),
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

export async function recordAiUsage(args: AiUsageContext & {
  usage: AiUsageInfo;
  model: string;
  sessionId: string;
}): Promise<void> {
  const date = kstDate();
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
      lastModel: args.model,
      updatedAt: FieldValue.serverTimestamp(),
    },
    { merge: true },
  );

  console.log(
    JSON.stringify({
      severity: 'INFO',
      fn: 'aiUsage',
      feature: args.feature,
      model: args.model,
      promptTokens: usage.promptTokens,
      completionTokens: usage.completionTokens,
      reasoningTokens: usage.reasoningTokens,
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

function tokenTotals(data: Record<string, unknown>) {
  return {
    calls: Number(data.calls ?? 0),
    promptTokens: Number(data.promptTokens ?? 0),
    completionTokens: Number(data.completionTokens ?? 0),
    reasoningTokens: Number(data.reasoningTokens ?? 0),
  };
}

export async function usageSummary(
  uid: string,
  classroomId?: string | null,
): Promise<{
  today: { calls: number; promptTokens: number; completionTokens: number; reasoningTokens: number };
  month: { calls: number; promptTokens: number; completionTokens: number; reasoningTokens: number };
  aiHealth: { total: number; success: number; fallback: number; error: number; fallbackRate: number };
  ops: { clientErrors7d: number; lastCleanupAt: string | null; cleanupStale: boolean };
}> {
  const today = kstDate();
  const month = kstMonth();
  const todaySnap = await db.doc(`fcAiUsage/${uid}_${today}`).get();
  const todayData = todaySnap.data() ?? {};
  const monthSnap = await db.collection('fcAiUsage').where('uid', '==', uid).limit(40).get();
  const monthTotals = { calls: 0, promptTokens: 0, completionTokens: 0, reasoningTokens: 0 };
  for (const doc of monthSnap.docs) {
    const data = doc.data();
    if (typeof data.date === 'string' && data.date.startsWith(month)) {
      const totals = tokenTotals(data);
      monthTotals.calls += totals.calls;
      monthTotals.promptTokens += totals.promptTokens;
      monthTotals.completionTokens += totals.completionTokens;
      monthTotals.reasoningTokens += totals.reasoningTokens;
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
    today: tokenTotals(todayData),
    month: monthTotals,
    aiHealth: health,
    ops: {
      clientErrors7d,
      lastCleanupAt: lastCleanupAt?.toISOString() ?? null,
      cleanupStale: cleanupHours !== null && cleanupHours >= 36,
    },
  };
}
