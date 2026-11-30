import { onSchedule } from 'firebase-functions/v2/scheduler';
import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { db } from '../shared/firebase';
import { newRequestId } from '../shared/errors';
import { logEvent } from '../shared/logger';
import { REGION } from '../shared/options';

const RETENTION_DAYS = Number(process.env.CASE_RETENTION_DAYS) || 30;
const USAGE_RETENTION_DAYS = 90;

function cutoffDate(days: number): Date {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000);
}

async function deleteOldSessions(): Promise<number> {
  let deleted = 0;
  const cutoff = Timestamp.fromDate(cutoffDate(RETENTION_DAYS));
  for (let round = 0; round < 10; round += 1) {
    const snap = await db
      .collection('fcCaseSessions')
      .where('startedAt', '<', cutoff)
      .limit(200)
      .get();
    if (snap.empty) break;
    const batch = db.batch();
    for (const doc of snap.docs) batch.delete(doc.ref);
    await batch.commit();
    deleted += snap.size;
  }
  return deleted;
}

async function deleteOldUsage(): Promise<number> {
  let deleted = 0;
  const cutoff = cutoffDate(USAGE_RETENTION_DAYS).toISOString().slice(0, 10);
  for (let round = 0; round < 10; round += 1) {
    const snap = await db
      .collection('fcAiUsage')
      .where('date', '<', cutoff)
      .limit(200)
      .get();
    if (snap.empty) break;
    const batch = db.batch();
    for (const doc of snap.docs) batch.delete(doc.ref);
    await batch.commit();
    deleted += snap.size;
  }
  return deleted;
}

/**
 * 수사 기록은 기본 30일, AI 사용량은 90일 뒤 자동 삭제한다.
 * 교사가 학생 기록 화면에서 즉시 삭제하는 경로는 fcdDeleteSession이 담당한다.
 */
export const fcdCleanupExpired = onSchedule(
  {
    region: REGION,
    schedule: 'every day 03:00',
    timeZone: 'Asia/Seoul',
    timeoutSeconds: 300,
    memory: '256MiB',
  },
  async () => {
    const requestId = newRequestId();
    const startedAt = Date.now();
    const [sessions, usage] = await Promise.all([deleteOldSessions(), deleteOldUsage()]);
    await db.collection('fcAuditLogs').add({
      action: 'cleanupExpired',
      deletedSessions: sessions,
      deletedUsage: usage,
      retentionDays: RETENTION_DAYS,
      createdAt: FieldValue.serverTimestamp(),
    });
    logEvent({
      fn: 'fcdCleanupExpired',
      requestId,
      durationMs: Date.now() - startedAt,
      meta: { deletedSessions: sessions, deletedUsage: usage, retentionDays: RETENTION_DAYS },
    });
  },
);
