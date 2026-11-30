import { onCall } from 'firebase-functions/v2/https';
import { FieldValue } from 'firebase-admin/firestore';
import { createHash } from 'node:crypto';
import { db } from '../shared/firebase';
import { appError, newRequestId } from '../shared/errors';
import { logEvent } from '../shared/logger';
import { BASE_OPTIONS } from '../shared/options';
import { clientErrorSchema, parseInput } from '../shared/validate';
import { failCallable } from '../shared/callable';
import type {
  ClientErrorReportRequest,
  ClientErrorReportResponse,
} from '../../../shared/contracts/case';

function sanitize(value: string): string {
  return value
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[email]')
    .replace(/\b01[016789][-\s]?\d{3,4}[-\s]?\d{4}\b/g, '[phone]')
    .replace(/\b\d{6}[-\s]?[1-4]\d{6}\b/g, '[resident-id]')
    .slice(0, 1500);
}

export const fcdLogClientError = onCall(
  { ...BASE_OPTIONS, timeoutSeconds: 10 },
  async (request): Promise<ClientErrorReportResponse> => {
    const requestId = newRequestId();
    const startedAt = Date.now();
    const uid = request.auth?.uid;
    try {
      if (!uid) throw appError('UNAUTHENTICATED', undefined, requestId);
      const input = parseInput(clientErrorSchema, request.data) as ClientErrorReportRequest;
      const recent = await db.collection('fcClientErrors').where('uid', '==', uid).limit(30).get();
      const cutoff = Date.now() - 60 * 60 * 1000;
      const recentCount = recent.docs.filter((doc) => {
        const createdAt = doc.data().createdAt?.toDate?.() as Date | undefined;
        return createdAt ? createdAt.getTime() > cutoff : false;
      }).length;
      if (recentCount >= 20) return { logged: false };

      const fingerprint = createHash('sha256')
        .update(`${input.message}|${input.route}`)
        .digest('hex')
        .slice(0, 16);
      const profileSnap = await db.doc(`fcUsers/${uid}`).get();
      const profileData = profileSnap.data() ?? {};
      const classroomId =
        typeof profileData.classroomId === 'string' ? profileData.classroomId : null;
      await db.collection('fcClientErrors').add({
        uid,
        classroomId,
        fingerprint,
        message: sanitize(input.message),
        stack: input.stack ? sanitize(input.stack) : null,
        route: input.route.slice(0, 200),
        userAgent: input.userAgent ? input.userAgent.slice(0, 300) : null,
        appVersion: input.appVersion ?? null,
        createdAt: FieldValue.serverTimestamp(),
        expiresAt: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000),
      });
      logEvent({
        fn: 'fcdLogClientError',
        requestId,
        uid,
        durationMs: Date.now() - startedAt,
        meta: { route: input.route.slice(0, 100), fingerprint },
      });
      return { logged: true };
    } catch (error) {
      failCallable(error, { fn: 'fcdLogClientError', requestId, uid, startedAt });
    }
  },
);
