import { onCall } from 'firebase-functions/v2/https';
import { createHash, randomInt } from 'node:crypto';
import { FieldValue } from 'firebase-admin/firestore';
import { auth, db } from '../shared/firebase';
import { requireStudent } from '../shared/auth';
import { appError, newRequestId } from '../shared/errors';
import { logEvent } from '../shared/logger';
import { BASE_OPTIONS } from '../shared/options';
import { parseInput, rejoinCodeSchema } from '../shared/validate';
import { failCallable } from '../shared/callable';
import type {
  RejoinWithCodeResponse,
  IssueRejoinCodeResponse,
} from '../../../shared/contracts/case';

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const CODE_LENGTH = 8;
const CODE_TTL_DAYS = 180;
const MAX_ATTEMPTS_PER_DAY = 12;

function normalizeCode(code: string): string {
  return code.trim().toUpperCase().replace(/[\s-]/g, '');
}

export function hashCode(code: string): string {
  return createHash('sha256').update(normalizeCode(code)).digest('hex');
}

function makeCode(): string {
  let code = '';
  for (let index = 0; index < CODE_LENGTH; index += 1) {
    code += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
  }
  return code;
}

function todayKey(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Seoul',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

/**
 * 학생별 이어하기 코드를 새로 발급한다. 코드 원문은 저장하지 않고 해시만 저장한다.
 * 이전 코드는 삭제해 한 학생이 유효한 코드를 하나만 갖게 한다.
 */
export async function issueRejoinCode(uid: string, classroomId: string): Promise<string> {
  let code = '';
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const candidate = makeCode();
    const hash = hashCode(candidate);
    const snap = await db.doc(`fcRejoinCodes/${hash}`).get();
    if (!snap.exists) {
      code = candidate;
      break;
    }
  }
  if (!code) throw appError('INTERNAL', '이어하기 코드를 만들지 못했어요. 다시 시도해 주세요.');

  const oldCodes = await db.collection('fcRejoinCodes').where('uid', '==', uid).limit(20).get();
  const batch = db.batch();
  for (const doc of oldCodes.docs) batch.delete(doc.ref);
  batch.set(db.doc(`fcRejoinCodes/${hashCode(code)}`), {
    uid,
    classroomId,
    createdAt: FieldValue.serverTimestamp(),
    expiresAt: new Date(Date.now() + CODE_TTL_DAYS * 24 * 60 * 60 * 1000),
    lastUsedAt: null,
  });
  await batch.commit();
  return code;
}

async function checkAttemptLimit(uid: string): Promise<void> {
  const ref = db.doc(`fcRejoinAttempts/${uid}_${todayKey()}`);
  const count = await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const next = Number(snap.data()?.count ?? 0) + 1;
    tx.set(
      ref,
      {
        uid,
        date: todayKey(),
        count: next,
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true },
    );
    return next;
  });
  if (count > MAX_ATTEMPTS_PER_DAY) {
    throw appError('QUOTA_EXCEEDED', '이어하기 시도가 너무 많아요. 내일 다시 시도해 주세요.');
  }
}

export const fcdIssueRejoinCode = onCall(
  { ...BASE_OPTIONS, timeoutSeconds: 15 },
  async (request): Promise<IssueRejoinCodeResponse> => {
    const requestId = newRequestId();
    const startedAt = Date.now();
    const uid = request.auth?.uid;
    try {
      const profile = await requireStudent(uid);
      const code = await issueRejoinCode(profile.uid, profile.classroomId);
      logEvent({
        fn: 'fcdIssueRejoinCode',
        requestId,
        uid,
        durationMs: Date.now() - startedAt,
      });
      return { code };
    } catch (error) {
      failCallable(error, { fn: 'fcdIssueRejoinCode', requestId, uid, startedAt });
    }
  },
);

export const fcdRejoinWithCode = onCall(
  { ...BASE_OPTIONS, timeoutSeconds: 20 },
  async (request): Promise<RejoinWithCodeResponse> => {
    const requestId = newRequestId();
    const startedAt = Date.now();
    const uid = request.auth?.uid;
    try {
      if (!uid) throw appError('UNAUTHENTICATED', undefined, requestId);
      const input = parseInput(rejoinCodeSchema, request.data) as { code: string };
      const code = normalizeCode(input.code);
      if (code.length !== CODE_LENGTH) {
        throw appError('INVALID_INPUT', '이어하기 코드는 8자리예요.', requestId);
      }
      await checkAttemptLimit(uid);

      const snap = await db.doc(`fcRejoinCodes/${hashCode(code)}`).get();
      if (!snap.exists) throw appError('CLASS_NOT_FOUND', '이어하기 코드를 다시 확인해 주세요.', requestId);
      const data = snap.data() ?? {};
      const expiresAt = data.expiresAt?.toDate?.() as Date | undefined;
      if (expiresAt && expiresAt.getTime() < Date.now()) {
        throw appError('CLASS_NOT_FOUND', '이어하기 코드가 만료되었어요.', requestId);
      }
      const oldUid = typeof data.uid === 'string' ? data.uid : '';
      const classroomId = typeof data.classroomId === 'string' ? data.classroomId : '';
      if (!oldUid || !classroomId) throw appError('CLASS_NOT_FOUND', undefined, requestId);

      const [profileSnap, classroomSnap] = await Promise.all([
        db.doc(`fcUsers/${oldUid}`).get(),
        db.doc(`fcClassrooms/${classroomId}`).get(),
      ]);
      if (!profileSnap.exists || !classroomSnap.exists) {
        throw appError('CLASS_NOT_FOUND', '이어할 기록을 찾을 수 없어요.', requestId);
      }
      const profile = profileSnap.data() ?? {};
      if (profile.role !== 'student' || profile.classroomId !== classroomId) {
        throw appError('CLASS_NOT_FOUND', '이어할 학생 기록을 찾을 수 없어요.', requestId);
      }

      const token = await auth.createCustomToken(oldUid);
      await snap.ref.update({ lastUsedAt: FieldValue.serverTimestamp() });
      logEvent({
        fn: 'fcdRejoinWithCode',
        requestId,
        uid,
        durationMs: Date.now() - startedAt,
        meta: { classroomId },
      });

      return {
        token,
        studentLabel: typeof profile.label === 'string' ? profile.label : '수사관',
        classroom: {
          id: classroomId,
          name: String(classroomSnap.data()?.name ?? ''),
          code: String(classroomSnap.data()?.code ?? ''),
          grade: Number(classroomSnap.data()?.grade ?? 5) as 4 | 5 | 6,
        },
      };
    } catch (error) {
      failCallable(error, { fn: 'fcdRejoinWithCode', requestId, uid, startedAt });
    }
  },
);
