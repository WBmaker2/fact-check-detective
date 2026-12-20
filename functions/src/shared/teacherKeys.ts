import { createHash } from 'node:crypto';
import { FieldValue } from 'firebase-admin/firestore';
import { db } from './firebase';
import { appError } from './errors';

/** Gemini API 키 원문 대신 SHA-256 해시만 교사 계정 연결에 사용한다. */
export function geminiKeyHash(apiKey: string): string {
  return createHash('sha256')
    .update(`fact-check-detective:gemini-teacher-key:v1:${apiKey.trim()}`)
    .digest('hex');
}

export function teacherUidForKeyHash(hash: string): string {
  return `g_${hash.slice(0, 40)}`;
}

/** 키 해시로 교사 UID를 찾고, 처음이면 키 해시에 연결된 UID를 만든다. */
export async function resolveTeacherUidForKeyHash(hash: string): Promise<{ uid: string; created: boolean }> {
  const linkRef = db.doc(`fcTeacherKeyLinks/${hash}`);
  const linkSnap = await linkRef.get();
  const linkedUid = linkSnap.data()?.uid;
  if (typeof linkedUid === 'string' && linkedUid) {
    return { uid: linkedUid, created: false };
  }
  const uid = teacherUidForKeyHash(hash);
  await linkRef.set(
    {
      uid,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    },
    { merge: true },
  );
  return { uid, created: true };
}

/** 로그인한 교사 계정에 새 Gemini 키 해시를 연결한다. 다른 계정의 키면 거절한다. */
export async function linkTeacherKey(hash: string, uid: string, requestId: string): Promise<void> {
  const linkRef = db.doc(`fcTeacherKeyLinks/${hash}`);
  const linkSnap = await linkRef.get();
  const linkedUid = linkSnap.data()?.uid;
  if (typeof linkedUid === 'string' && linkedUid && linkedUid !== uid) {
    throw appError('INVALID_INPUT', '이미 다른 교사 계정에 연결된 Gemini API 키예요.', requestId);
  }
  if (!linkSnap.exists) {
    await linkRef.set({
      uid,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });
  } else {
    await linkRef.update({ updatedAt: FieldValue.serverTimestamp() });
  }
}
