import { onSchedule } from 'firebase-functions/v2/scheduler';
import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { db } from '../shared/firebase';
import { newRequestId } from '../shared/errors';
import { logEvent } from '../shared/logger';
import { REGION } from '../shared/options';
import { retentionCutoff } from '../../../shared/retention';

const RETENTION_DAYS = Number(process.env.CASE_RETENTION_DAYS) || 30;
const USAGE_RETENTION_DAYS = 90;

function cutoffDate(days: number): Date {
  return retentionCutoff(days);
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

async function deleteExpiredRejoinCodes(): Promise<number> {
  let deleted = 0;
  const cutoff = Timestamp.fromDate(new Date());
  for (let round = 0; round < 5; round += 1) {
    const snap = await db
      .collection('fcRejoinCodes')
      .where('expiresAt', '<', cutoff)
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

async function deleteOldAiEvents(): Promise<number> {
  let deleted = 0;
  const cutoff = Timestamp.fromDate(cutoffDate(USAGE_RETENTION_DAYS));
  for (let round = 0; round < 5; round += 1) {
    const snap = await db
      .collection('fcAiEvents')
      .where('createdAt', '<', cutoff)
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

async function deleteOldClientErrors(): Promise<number> {
  let deleted = 0;
  const cutoff = Timestamp.fromDate(cutoffDate(USAGE_RETENTION_DAYS));
  for (let round = 0; round < 5; round += 1) {
    const snap = await db
      .collection('fcClientErrors')
      .where('createdAt', '<', cutoff)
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

async function deleteOldRejoinAttempts(): Promise<number> {
  let deleted = 0;
  const cutoff = cutoffDate(30).toISOString().slice(0, 10);
  for (let round = 0; round < 5; round += 1) {
    const snap = await db
      .collection('fcRejoinAttempts')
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
    const [sessions, usage, rejoinCodes, rejoinAttempts, aiEvents, clientErrors] = await Promise.all([
      deleteOldSessions(),
      deleteOldUsage(),
      deleteExpiredRejoinCodes(),
      deleteOldRejoinAttempts(),
      deleteOldAiEvents(),
      deleteOldClientErrors(),
    ]);
    await db.collection('fcAuditLogs').add({
      action: 'cleanupExpired',
      deletedSessions: sessions,
      deletedUsage: usage,
      deletedRejoinCodes: rejoinCodes,
      deletedRejoinAttempts: rejoinAttempts,
      deletedAiEvents: aiEvents,
      deletedClientErrors: clientErrors,
      retentionDays: RETENTION_DAYS,
      createdAt: FieldValue.serverTimestamp(),
    });
    logEvent({
      fn: 'fcdCleanupExpired',
      requestId,
      durationMs: Date.now() - startedAt,
      meta: {
        deletedSessions: sessions,
        deletedUsage: usage,
        deletedRejoinCodes: rejoinCodes,
        deletedRejoinAttempts: rejoinAttempts,
        deletedAiEvents: aiEvents,
        deletedClientErrors: clientErrors,
        retentionDays: RETENTION_DAYS,
      },
    });
  },
);
