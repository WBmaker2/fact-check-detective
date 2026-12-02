import { onCall } from 'firebase-functions/v2/https';
import { FieldValue, type DocumentSnapshot } from 'firebase-admin/firestore';
import { db, legacyDb, toIso } from '../shared/firebase';
import {
  additionalAdminEmails,
  adminEmails,
  masterAdminEmails,
  requireAdmin,
  type FcUserProfile,
} from '../shared/auth';
import { appError, newRequestId } from '../shared/errors';
import { logEvent } from '../shared/logger';
import { BASE_OPTIONS } from '../shared/options';
import {
  adminTeacherCreateSchema,
  adminTeacherDeleteSchema,
  adminTeacherUpdateSchema,
  parseInput,
} from '../shared/validate';
import { failCallable } from '../shared/callable';
import type {
  AdminTeacherCreateRequest,
  AdminTeacherCreateResponse,
  AdminTeacherDeleteRequest,
  AdminTeacherDeleteResponse,
  AdminTeacherEntry,
  AdminTeacherListResponse,
  AdminTeacherUpdateRequest,
  AdminTeacherUpdateResponse,
  TeacherAllowlistSource,
} from '../../../shared/contracts/admin';

interface AllowlistData {
  active?: unknown;
  note?: unknown;
  email?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
}

interface AllowlistDocs {
  own: DocumentSnapshot;
  legacy: DocumentSnapshot | null;
}

function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}

function dataOf(snap: DocumentSnapshot | null): AllowlistData | undefined {
  return snap?.exists ? (snap.data() as AllowlistData) : undefined;
}

function noteOf(own?: AllowlistData, legacy?: AllowlistData): string {
  if (typeof own?.note === 'string') return own.note;
  if (typeof legacy?.note === 'string') return legacy.note;
  return '';
}

function latestIso(values: Array<string | null>): string | null {
  let latest: string | null = null;
  for (const value of values) {
    if (value && (!latest || value > latest)) latest = value;
  }
  return latest;
}

async function readAllowlist(email: string): Promise<AllowlistDocs> {
  const [own, legacy] = await Promise.all([
    db.doc(`fcTeacherAllowlist/${email}`).get(),
    legacyDb
      .doc(`teacherAllowlist/${email}`)
      .get()
      .catch((error) => {
        console.warn('legacy teacherAllowlist read failed', error);
        return null;
      }),
  ]);
  return { own, legacy };
}

function toEntry(email: string, own?: AllowlistData, legacy?: AllowlistData): AdminTeacherEntry | null {
  if (!own && !legacy) return null;
  const sources: TeacherAllowlistSource[] = [];
  if (own) sources.push('factcheck');
  if (legacy) sources.push('legacy');
  return {
    email,
    active: own?.active === true || legacy?.active === true,
    note: noteOf(own, legacy),
    sources,
    createdAt: toIso(own?.createdAt) ?? toIso(legacy?.createdAt),
    updatedAt: latestIso([toIso(own?.updatedAt), toIso(legacy?.updatedAt)]),
  };
}

function entryFromDocs(email: string, docs: AllowlistDocs): AdminTeacherEntry | null {
  return toEntry(email, dataOf(docs.own), dataOf(docs.legacy));
}

function protectedMessage(email: string): string {
  if (masterAdminEmails().includes(email)) {
    return '최고 관리자(마스터) 계정은 교사 목록에서 수정하거나 삭제할 수 없어요.';
  }
  return '관리자 권한이 있는 계정은 교사 목록에서 수정하거나 삭제할 수 없어요.';
}

/** 교사 허용 목록 변화를 교사 프로필의 active 값에도 반영해 화면 접근을 바로 막는다. */
async function syncTeacherProfile(email: string, active: boolean): Promise<void> {
  const snap = await db.collection('fcUsers').where('email', '==', email).get();
  const targets = snap.docs.filter((doc) => doc.data().role === 'teacher');
  if (targets.length === 0) return;
  const batch = db.batch();
  for (const doc of targets) {
    batch.set(
      doc.ref,
      { active, updatedAt: FieldValue.serverTimestamp() },
      { merge: true },
    );
  }
  await batch.commit();
}

async function writeAudit(
  profile: FcUserProfile,
  action: string,
  targetEmail: string,
  meta: Record<string, unknown> = {},
): Promise<void> {
  await db.collection('fcAuditLogs').add({
    action,
    actorUid: profile.uid,
    actorEmail: profile.email ?? null,
    targetEmail,
    ...meta,
    createdAt: FieldValue.serverTimestamp(),
  });
}

export const fcdAdminTeacherList = onCall(
  { ...BASE_OPTIONS, timeoutSeconds: 20 },
  async (request): Promise<AdminTeacherListResponse> => {
    const requestId = newRequestId();
    const startedAt = Date.now();
    const uid = request.auth?.uid;

    try {
      await requireAdmin(uid);

      const [ownSnap, legacySnap] = await Promise.all([
        db.collection('fcTeacherAllowlist').get(),
        legacyDb
          .collection('teacherAllowlist')
          .get()
          .catch((error) => {
            console.warn('legacy teacherAllowlist list failed', error);
            return null;
          }),
      ]);

      const emails = new Set<string>();
      for (const doc of ownSnap.docs) emails.add(normalizeEmail(doc.id));
      for (const doc of legacySnap?.docs ?? []) emails.add(normalizeEmail(doc.id));

      const protectedEmails = new Set(adminEmails());
      const teachers: AdminTeacherEntry[] = [];
      for (const email of emails) {
        if (protectedEmails.has(email)) continue;
        const docs = await readAllowlist(email);
        const entry = entryFromDocs(email, docs);
        if (entry) teachers.push(entry);
      }
      teachers.sort((a, b) => {
        if (a.active !== b.active) return a.active ? -1 : 1;
        return a.email.localeCompare(b.email);
      });

      logEvent({
        fn: 'fcdAdminTeacherList',
        requestId,
        uid,
        durationMs: Date.now() - startedAt,
        meta: { count: teachers.length },
      });

      return {
        teachers,
        masterEmails: masterAdminEmails(),
        adminEmails: additionalAdminEmails(),
      };
    } catch (error) {
      failCallable(error, { fn: 'fcdAdminTeacherList', requestId, uid, startedAt });
    }
  },
);

export const fcdAdminTeacherCreate = onCall(
  { ...BASE_OPTIONS, timeoutSeconds: 20 },
  async (request): Promise<AdminTeacherCreateResponse> => {
    const requestId = newRequestId();
    const startedAt = Date.now();
    const uid = request.auth?.uid;

    try {
      const profile = await requireAdmin(uid);
      const input = parseInput(adminTeacherCreateSchema, request.data) as AdminTeacherCreateRequest;
      const email = normalizeEmail(input.email);

      if (adminEmails().includes(email)) {
        throw appError('INVALID_INPUT', protectedMessage(email), requestId);
      }

      const existing = await readAllowlist(email);
      if (existing.own.exists || existing.legacy?.exists) {
        throw appError('INVALID_INPUT', '이미 등록된 교사 계정이에요. 목록에서 수정해 주세요.', requestId);
      }

      const active = input.active ?? true;
      await db.doc(`fcTeacherAllowlist/${email}`).set({
        email,
        active,
        note: input.note ?? '',
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
        addedBy: profile.uid,
        addedByEmail: profile.email ?? null,
      });

      await writeAudit(profile, 'adminCreateTeacher', email, { active });

      logEvent({
        fn: 'fcdAdminTeacherCreate',
        requestId,
        uid,
        durationMs: Date.now() - startedAt,
        meta: { targetEmail: email, active },
      });

      const entry = toEntry(email, { active, note: input.note ?? '' });
      if (!entry) throw appError('INTERNAL', undefined, requestId);
      return { teacher: entry, created: true };
    } catch (error) {
      failCallable(error, { fn: 'fcdAdminTeacherCreate', requestId, uid, startedAt });
    }
  },
);

export const fcdAdminTeacherUpdate = onCall(
  { ...BASE_OPTIONS, timeoutSeconds: 20 },
  async (request): Promise<AdminTeacherUpdateResponse> => {
    const requestId = newRequestId();
    const startedAt = Date.now();
    const uid = request.auth?.uid;

    try {
      const profile = await requireAdmin(uid);
      const input = parseInput(adminTeacherUpdateSchema, request.data) as AdminTeacherUpdateRequest;
      const email = normalizeEmail(input.email);

      if (adminEmails().includes(email)) {
        throw appError('INVALID_INPUT', protectedMessage(email), requestId);
      }

      const current = await readAllowlist(email);
      const ownData = dataOf(current.own);
      const legacyData = dataOf(current.legacy);
      if (!ownData && !legacyData) {
        throw appError('INVALID_INPUT', '등록된 교사 계정을 찾을 수 없어요.', requestId);
      }

      const nextEmail = input.nextEmail ? normalizeEmail(input.nextEmail) : email;
      if (adminEmails().includes(nextEmail)) {
        throw appError('INVALID_INPUT', protectedMessage(nextEmail), requestId);
      }

      const nextActive = input.active ?? (ownData?.active === true || legacyData?.active === true);
      const nextNote = input.note ?? noteOf(ownData, legacyData);

      if (nextEmail !== email) {
        const target = await readAllowlist(nextEmail);
        if (target.own.exists || target.legacy?.exists) {
          throw appError('INVALID_INPUT', '새 이메일이 이미 등록되어 있어요.', requestId);
        }
        const writes: Array<Promise<unknown>> = [];
        if (ownData) {
          writes.push(
            db.doc(`fcTeacherAllowlist/${nextEmail}`).set({
              ...ownData,
              email: nextEmail,
              active: nextActive,
              note: nextNote,
              createdAt: ownData.createdAt ?? FieldValue.serverTimestamp(),
              updatedAt: FieldValue.serverTimestamp(),
              updatedBy: profile.uid,
              updatedByEmail: profile.email ?? null,
            }),
          );
        }
        if (legacyData) {
          writes.push(
            legacyDb.doc(`teacherAllowlist/${nextEmail}`).set({
              ...legacyData,
              email: nextEmail,
              active: nextActive,
              note: nextNote,
              createdAt: legacyData.createdAt ?? FieldValue.serverTimestamp(),
              updatedAt: FieldValue.serverTimestamp(),
              updatedBy: profile.uid,
              updatedByEmail: profile.email ?? null,
            }),
          );
        }
        await Promise.all(writes);

        const deletes: Array<Promise<unknown>> = [];
        if (ownData) deletes.push(db.doc(`fcTeacherAllowlist/${email}`).delete());
        if (legacyData) deletes.push(legacyDb.doc(`teacherAllowlist/${email}`).delete());
        await Promise.all(deletes);

        await syncTeacherProfile(email, false);
      } else {
        const writes: Array<Promise<unknown>> = [];
        const payload = {
          email,
          active: nextActive,
          note: nextNote,
          updatedAt: FieldValue.serverTimestamp(),
          updatedBy: profile.uid,
          updatedByEmail: profile.email ?? null,
        };
        if (ownData) writes.push(db.doc(`fcTeacherAllowlist/${email}`).set(payload, { merge: true }));
        if (legacyData) writes.push(legacyDb.doc(`teacherAllowlist/${email}`).set(payload, { merge: true }));
        await Promise.all(writes);

        await syncTeacherProfile(email, nextActive);
      }

      await writeAudit(profile, 'adminUpdateTeacher', email, {
        nextEmail,
        active: nextActive,
        renamed: nextEmail !== email,
      });

      logEvent({
        fn: 'fcdAdminTeacherUpdate',
        requestId,
        uid,
        durationMs: Date.now() - startedAt,
        meta: { targetEmail: email, nextEmail, active: nextActive },
      });

      const updated = await readAllowlist(nextEmail);
      const entry = entryFromDocs(nextEmail, updated);
      if (!entry) throw appError('INTERNAL', undefined, requestId);
      return { teacher: entry };
    } catch (error) {
      failCallable(error, { fn: 'fcdAdminTeacherUpdate', requestId, uid, startedAt });
    }
  },
);

export const fcdAdminTeacherDelete = onCall(
  { ...BASE_OPTIONS, timeoutSeconds: 20 },
  async (request): Promise<AdminTeacherDeleteResponse> => {
    const requestId = newRequestId();
    const startedAt = Date.now();
    const uid = request.auth?.uid;

    try {
      const profile = await requireAdmin(uid);
      const input = parseInput(adminTeacherDeleteSchema, request.data) as AdminTeacherDeleteRequest;
      const email = normalizeEmail(input.email);

      if (adminEmails().includes(email)) {
        throw appError('INVALID_INPUT', protectedMessage(email), requestId);
      }

      const current = await readAllowlist(email);
      if (!current.own.exists && !current.legacy?.exists) {
        throw appError('INVALID_INPUT', '등록된 교사 계정을 찾을 수 없어요.', requestId);
      }

      const sources: TeacherAllowlistSource[] = [];
      const deletes: Array<Promise<unknown>> = [];
      if (current.own.exists) {
        sources.push('factcheck');
        deletes.push(current.own.ref.delete());
      }
      if (current.legacy?.exists) {
        sources.push('legacy');
        deletes.push(current.legacy.ref.delete());
      }
      await Promise.all(deletes);
      await syncTeacherProfile(email, false);
      await writeAudit(profile, 'adminDeleteTeacher', email, { sources });

      logEvent({
        fn: 'fcdAdminTeacherDelete',
        requestId,
        uid,
        durationMs: Date.now() - startedAt,
        meta: { targetEmail: email, sources },
      });

      return { deleted: true, sources };
    } catch (error) {
      failCallable(error, { fn: 'fcdAdminTeacherDelete', requestId, uid, startedAt });
    }
  },
);
