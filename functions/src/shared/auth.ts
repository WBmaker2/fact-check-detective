import { db, legacyDb } from './firebase';
import { appError } from './errors';

export type Role = 'student' | 'teacher' | 'admin';

export interface FcUserProfile {
  uid: string;
  role: Role;
  classroomId: string | null;
  classroomName?: string | null;
  label: string;
  email?: string;
  displayName?: string;
  active?: boolean;
}

export async function loadProfile(uid: string): Promise<FcUserProfile | null> {
  const snap = await db.doc(`fcUsers/${uid}`).get();
  if (!snap.exists) return null;
  const data = snap.data() ?? {};
  const role = data.role as Role | undefined;
  if (!role) return null;
  return {
    uid,
    role,
    classroomId: typeof data.classroomId === 'string' ? data.classroomId : null,
    classroomName: typeof data.classroomName === 'string' ? data.classroomName : null,
    label: typeof data.label === 'string' ? data.label : '',
    email: typeof data.email === 'string' ? data.email : undefined,
    displayName: typeof data.displayName === 'string' ? data.displayName : undefined,
    active: data.active !== false,
  };
}

export function isAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  const normalized = email.trim().toLowerCase();
  if (!normalized) return false;
  return (process.env.ADMIN_EMAILS ?? '')
    .split(',')
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean)
    .includes(normalized);
}

async function allowlistEntryActive(email: string): Promise<boolean> {
  const normalized = email.trim().toLowerCase();
  const own = await db.doc(`fcTeacherAllowlist/${normalized}`).get();
  if (own.exists && own.data()?.active === true) return true;
  try {
    const legacy = await legacyDb.doc(`teacherAllowlist/${normalized}`).get();
    return legacy.exists && legacy.data()?.active === true;
  } catch {
    return false;
  }
}

export async function requireProfile(uid: string | undefined): Promise<FcUserProfile> {
  if (!uid) throw appError('UNAUTHENTICATED');
  const profile = await loadProfile(uid);
  if (!profile) throw appError('FORBIDDEN', '학급에 먼저 입장해 주세요.');
  return profile;
}

export async function requireStudent(
  uid: string | undefined,
): Promise<FcUserProfile & { classroomId: string }> {
  const profile = await requireProfile(uid);
  if (profile.role !== 'student' || !profile.classroomId) {
    throw appError('FORBIDDEN', '학생 계정으로만 이용할 수 있어요.');
  }
  return profile as FcUserProfile & { classroomId: string };
}

export async function requireTeacher(uid: string | undefined): Promise<FcUserProfile> {
  const profile = await requireProfile(uid);
  if (profile.role === 'admin' && isAdminEmail(profile.email)) return profile;
  if (profile.role !== 'teacher') {
    throw appError('FORBIDDEN', '선생님 계정으로만 이용할 수 있어요.');
  }
  if (profile.active === false) {
    throw appError('NOT_ALLOWLISTED', '선생님 이용이 중지되었어요. 관리자에게 문의해 주세요.');
  }
  if (profile.email && !(await allowlistEntryActive(profile.email))) {
    throw appError('NOT_ALLOWLISTED', '선생님 이용이 중지되었어요. 관리자에게 문의해 주세요.');
  }
  return profile;
}

export async function requireAdmin(uid: string | undefined): Promise<FcUserProfile> {
  const profile = await requireProfile(uid);
  if (profile.role !== 'admin' || !isAdminEmail(profile.email)) {
    throw appError('FORBIDDEN', '관리자 계정만 사용할 수 있어요.');
  }
  return profile;
}

export async function isAllowlistedTeacher(email: string): Promise<boolean> {
  return allowlistEntryActive(email);
}
