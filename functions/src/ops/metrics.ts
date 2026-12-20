import { Timestamp } from 'firebase-admin/firestore';
import { db } from '../shared/firebase';

export interface AiMetrics {
  total: number;
  success: number;
  fallback: number;
  error: number;
  fallbackRate: number;
  byFeature: Record<string, { total: number; success: number; fallback: number; error: number }>;
}

export interface ClientErrorMetricRow {
  fingerprint: string;
  count: number;
  route: string;
  message: string;
}

export interface ClientErrorMetrics {
  total: number;
  top: ClientErrorMetricRow[];
  /** 하루 50건을 넘은(51건 이상) fingerprint. P3 알림·일일 리포트에 쓴다. */
  p3: ClientErrorMetricRow[];
}

export interface SessionMetrics {
  started: number;
  completed: number;
  completionRate: number;
  submitted: number;
  activeStudents: number;
  averageDurationMinutes: number | null;
  averages: {
    total: number | null;
    recall: number | null;
    precision: number | null;
    evidence: number | null;
    classification: number | null;
    reasoning: number | null;
  };
}

export interface CleanupInfo {
  lastRunAt: Date | null;
  hoursSince: number | null;
  stale: boolean;
}

export interface UsageMetricsInfo {
  calls: number;
  promptTokens: number;
  completionTokens: number;
  reasoningTokens: number;
}

export function toDate(value: unknown): Date | null {
  if (!value) return null;
  if (value instanceof Date) return value;
  if (typeof value === 'object' && value !== null) {
    const candidate = value as { toDate?: () => Date; seconds?: number };
    if (typeof candidate.toDate === 'function') return candidate.toDate();
    if (typeof candidate.seconds === 'number') return new Date(candidate.seconds * 1000);
  }
  return null;
}

function numberValue(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

export function kstDate(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Seoul',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

/** 한국 시간 기준 오늘 00:00을 UTC Date로 돌려준다. */
export function kstDayStart(now = new Date()): Date {
  const offsetMs = 9 * 60 * 60 * 1000;
  const kst = new Date(now.getTime() + offsetMs);
  return new Date(
    Date.UTC(kst.getUTCFullYear(), kst.getUTCMonth(), kst.getUTCDate()) - offsetMs,
  );
}

export async function collectAiMetrics(start: Date, limit = 1000, end = new Date()): Promise<AiMetrics> {
  const snap = await db
    .collection('fcAiEvents')
    .where('createdAt', '>=', Timestamp.fromDate(start))
    .where('createdAt', '<', Timestamp.fromDate(end))
    .limit(limit)
    .get();
  const metrics: AiMetrics = {
    total: 0,
    success: 0,
    fallback: 0,
    error: 0,
    fallbackRate: 0,
    byFeature: {},
  };

  for (const doc of snap.docs) {
    const data = doc.data();
    const outcome = data.outcome as string;
    if (outcome !== 'success' && outcome !== 'fallback' && outcome !== 'error') continue;
    metrics.total += 1;
    if (outcome === 'success') metrics.success += 1;
    else if (outcome === 'fallback') metrics.fallback += 1;
    else metrics.error += 1;
    const feature = typeof data.feature === 'string' ? data.feature : 'unknown';
    const featureMetrics = metrics.byFeature[feature] ?? { total: 0, success: 0, fallback: 0, error: 0 };
    featureMetrics.total += 1;
    if (outcome === 'success') featureMetrics.success += 1;
    else if (outcome === 'fallback') featureMetrics.fallback += 1;
    else featureMetrics.error += 1;
    metrics.byFeature[feature] = featureMetrics;
  }

  metrics.fallbackRate =
    metrics.total > 0 ? Math.round(((metrics.fallback + metrics.error) / metrics.total) * 1000) / 10 : 0;
  return metrics;
}

export async function collectClientErrorMetrics(start: Date, limit = 1000, end = new Date()): Promise<ClientErrorMetrics> {
  const snap = await db
    .collection('fcClientErrors')
    .where('createdAt', '>=', Timestamp.fromDate(start))
    .where('createdAt', '<', Timestamp.fromDate(end))
    .limit(limit)
    .get();
  const grouped = new Map<string, { count: number; route: string; message: string }>();

  for (const doc of snap.docs) {
    const data = doc.data();
    const fingerprint = typeof data.fingerprint === 'string' ? data.fingerprint : doc.id;
    const route = typeof data.route === 'string' ? data.route.slice(0, 160) : '';
    const message = typeof data.message === 'string' ? data.message.slice(0, 120) : '';
    const current = grouped.get(fingerprint) ?? { count: 0, route, message };
    current.count += 1;
    grouped.set(fingerprint, current);
  }

  const sorted = [...grouped.entries()]
    .map(([fingerprint, value]) => ({ fingerprint, ...value }))
    .sort((a, b) => b.count - a.count);

  return {
    total: snap.size,
    top: sorted.slice(0, 5),
    p3: sorted.filter((item) => item.count > 50).slice(0, 10),
  };
}

function average(values: number[]): number | null {
  if (values.length === 0) return null;
  return Math.round(values.reduce((sum, value) => sum + value, 0) / values.length);
}

export async function collectSessionMetrics(start: Date, end = new Date()): Promise<SessionMetrics> {
  const [startedSnap, submittedSnap] = await Promise.all([
    db
      .collection('fcCaseSessions')
      .where('startedAt', '>=', Timestamp.fromDate(start))
      .where('startedAt', '<', Timestamp.fromDate(end))
      .limit(2000)
      .get(),
    db
      .collection('fcCaseSessions')
      .where('submittedAt', '>=', Timestamp.fromDate(start))
      .where('submittedAt', '<', Timestamp.fromDate(end))
      .limit(2000)
      .get(),
  ]);

  const students = new Set<string>();
  const durations: number[] = [];
  const totals: number[] = [];
  const recalls: number[] = [];
  const precisions: number[] = [];
  const evidences: number[] = [];
  const classifications: number[] = [];
  const reasonings: number[] = [];
  let completed = 0;

  for (const doc of startedSnap.docs) {
    const data = doc.data();
    if (typeof data.studentUid === 'string') students.add(data.studentUid);
    if (data.status !== 'report') continue;
    completed += 1;
    const startedAt = toDate(data.startedAt);
    const submittedAt = toDate(data.submittedAt);
    if (startedAt && submittedAt && submittedAt.getTime() >= startedAt.getTime()) {
      durations.push(submittedAt.getTime() - startedAt.getTime());
    }
    const scores = (data.scores ?? {}) as Record<string, unknown>;
    const total = numberValue(scores.total);
    if (scores.total !== undefined) totals.push(total);
    if (scores.recall !== undefined) recalls.push(numberValue(scores.recall));
    if (scores.precision !== undefined) precisions.push(numberValue(scores.precision));
    if (scores.evidence !== undefined) evidences.push(numberValue(scores.evidence));
    if (scores.classification !== undefined) classifications.push(numberValue(scores.classification));
    if (scores.reasoning !== undefined) reasonings.push(numberValue(scores.reasoning));
  }

  const started = startedSnap.size;
  return {
    started,
    completed,
    completionRate: started > 0 ? Math.round((completed / started) * 1000) / 10 : 0,
    submitted: submittedSnap.size,
    activeStudents: students.size,
    averageDurationMinutes:
      durations.length > 0
        ? Math.round((durations.reduce((sum, value) => sum + value, 0) / durations.length / 60_000) * 10) / 10
        : null,
    averages: {
      total: average(totals),
      recall: average(recalls),
      precision: average(precisions),
      evidence: average(evidences),
      classification: average(classifications),
      reasoning: average(reasonings),
    },
  };
}

export async function latestCleanupInfo(now = new Date()): Promise<CleanupInfo> {
  const snap = await db.collection('fcAuditLogs').where('action', '==', 'cleanupExpired').limit(20).get();
  let lastRunAt: Date | null = null;
  for (const doc of snap.docs) {
    const createdAt = toDate(doc.data().createdAt);
    if (createdAt && (!lastRunAt || createdAt.getTime() > lastRunAt.getTime())) lastRunAt = createdAt;
  }
  const hoursSince = lastRunAt
    ? Math.round(((now.getTime() - lastRunAt.getTime()) / (60 * 60 * 1000)) * 10) / 10
    : null;
  return {
    lastRunAt,
    hoursSince,
    stale: lastRunAt ? (hoursSince ?? 0) >= 36 : true,
  };
}

/** 하루 동안 각 교사의 BYOK Gemini 키로 발생한 호출·토큰 합계. */
export async function collectUsageMetrics(date: string): Promise<UsageMetricsInfo> {
  const snap = await db.collection('fcAiUsage').where('date', '==', date).limit(5000).get();
  const totals: UsageMetricsInfo = { calls: 0, promptTokens: 0, completionTokens: 0, reasoningTokens: 0 };
  for (const doc of snap.docs) {
    const data = doc.data();
    totals.calls += numberValue(data.calls);
    totals.promptTokens += numberValue(data.promptTokens);
    totals.completionTokens += numberValue(data.completionTokens);
    totals.reasoningTokens += numberValue(data.reasoningTokens);
  }
  return totals;
}
