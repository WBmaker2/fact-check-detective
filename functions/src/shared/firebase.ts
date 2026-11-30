import { getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { getAuth } from 'firebase-admin/auth';

if (getApps().length === 0) {
  initializeApp();
}

export const FIRESTORE_DATABASE_ID = process.env.FIRESTORE_DATABASE_ID ?? 'factcheck';

/** 팩트체크 수사대 전용 데이터베이스. */
export const db = getFirestore(getApps()[0], FIRESTORE_DATABASE_ID);

/** 티칭 랩의 기본 데이터베이스. 교사 허용 목록을 재사용할 때만 읽는다. */
export const legacyDb =
  FIRESTORE_DATABASE_ID === '(default)' ? db : getFirestore(getApps()[0]);

export const auth = getAuth();

export function toIso(value: unknown): string | null {
  if (!value) return null;
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'object' && value !== null && 'toDate' in value) {
    const fn = (value as { toDate?: () => Date }).toDate;
    if (typeof fn === 'function') return fn.call(value).toISOString();
  }
  return null;
}
