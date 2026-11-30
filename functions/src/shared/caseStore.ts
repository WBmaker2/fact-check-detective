import { FieldValue, type WriteBatch } from 'firebase-admin/firestore';
import { db } from './firebase';
import { appError } from './errors';
import type {
  CaseAnswerKey,
  CaseSource,
  ClassroomInfo,
  FactCase,
  GradeBand,
} from '../../../shared/contracts/case';
import { BUILTIN_CASES, builtinAnswerKey, builtinCaseForClassroom } from '../../../shared/defaultCases';
import type { FcUserProfile } from './auth';

export interface CaseBundle {
  case: FactCase;
  sources: CaseSource[];
  answerKey: CaseAnswerKey;
}

export async function getCase(caseId: string): Promise<FactCase | null> {
  const snap = await db.doc(`fcCases/${caseId}`).get();
  if (!snap.exists) return null;
  const data = snap.data() ?? {};
  return { ...(data as FactCase), id: snap.id };
}

export async function getSources(caseId: string): Promise<CaseSource[]> {
  const snap = await db.collection(`fcCases/${caseId}/sources`).get();
  return snap.docs
    .map((doc) => ({ ...(doc.data() as CaseSource), id: doc.id }))
    .sort((a, b) => a.id.localeCompare(b.id));
}

export async function getAnswerKey(caseId: string): Promise<CaseAnswerKey | null> {
  const snap = await db.doc(`fcCaseAnswers/${caseId}`).get();
  if (!snap.exists) return null;
  const data = snap.data() ?? {};
  return { ...(data as CaseAnswerKey), caseId };
}

export async function getBundle(caseId: string): Promise<CaseBundle | null> {
  const [factCase, sources, answerKey] = await Promise.all([
    getCase(caseId),
    getSources(caseId),
    getAnswerKey(caseId),
  ]);
  if (!factCase || !answerKey) return null;
  return { case: factCase, sources, answerKey };
}

export async function requireCaseForTeacher(profile: FcUserProfile, caseId: string): Promise<CaseBundle> {
  const bundle = await getBundle(caseId);
  if (!bundle) throw appError('CASE_NOT_FOUND');
  if (profile.role !== 'admin' && bundle.case.classroomId !== profile.classroomId) {
    throw appError('FORBIDDEN');
  }
  return bundle;
}

export async function getClassroom(classroomId: string): Promise<(ClassroomInfo & { teacherId?: string; caseCounter?: number; status?: string }) | null> {
  const snap = await db.doc(`fcClassrooms/${classroomId}`).get();
  if (!snap.exists) return null;
  const data = snap.data() ?? {};
  return {
    id: snap.id,
    name: String(data.name ?? ''),
    code: String(data.code ?? ''),
    grade: Number(data.grade ?? 5) as GradeBand,
    memberCount: Number(data.memberCount ?? 0),
    teacherId: typeof data.teacherId === 'string' ? data.teacherId : undefined,
    caseCounter: Number(data.caseCounter ?? 0),
    status: typeof data.status === 'string' ? data.status : undefined,
  };
}

export async function allocateCaseNumber(classroomId: string): Promise<string> {
  const ref = db.doc(`fcClassrooms/${classroomId}`);
  const next = await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw appError('CLASS_NOT_FOUND');
    const current = Number(snap.data()?.caseCounter ?? 0);
    tx.update(ref, { caseCounter: current + 1, updatedAt: FieldValue.serverTimestamp() });
    return current + 1;
  });
  return `CASE #${String(next).padStart(3, '0')}`;
}

export function caseNumberForIndex(index: number): string {
  return `CASE #${String(index).padStart(3, '0')}`;
}

/** 학급을 만들 때 기본 사건 4개를 같은 batch에 넣는다. */
export function addBuiltinCasesToBatch(
  batch: WriteBatch,
  options: { classroomId: string; teacherId: string },
): number {
  BUILTIN_CASES.forEach((item, index) => {
    const caseRef = db.collection('fcCases').doc();
    const factCase = builtinCaseForClassroom(item, {
      id: caseRef.id,
      classroomId: options.classroomId,
      teacherId: options.teacherId,
      caseNumber: caseNumberForIndex(index + 1),
    });
    batch.set(caseRef, {
      ...factCase,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
      publishedAt: FieldValue.serverTimestamp(),
    });
    for (const source of item.sources) {
      batch.set(caseRef.collection('sources').doc(source.id), source);
    }
    const answer = builtinAnswerKey(item, caseRef.id);
    batch.set(db.doc(`fcCaseAnswers/${caseRef.id}`), {
      ...answer,
      approvedBy: options.teacherId,
      approvedAt: FieldValue.serverTimestamp(),
    });
  });
  return BUILTIN_CASES.length;
}

export async function cloneCaseForClassroom(options: {
  sourceCaseId: string;
  classroomId: string;
  teacherId: string;
}): Promise<string> {
  const bundle = await getBundle(options.sourceCaseId);
  if (!bundle) throw appError('CASE_NOT_FOUND');
  const caseNumber = await allocateCaseNumber(options.classroomId);
  const caseRef = db.collection('fcCases').doc();
  const newCase: FactCase = {
    ...bundle.case,
    id: caseRef.id,
    classroomId: options.classroomId,
    teacherId: options.teacherId,
    caseNumber,
    status: 'review',
    createdAt: undefined,
    updatedAt: undefined,
    publishedAt: undefined,
  };
  const batch = db.batch();
  batch.set(caseRef, {
    ...newCase,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
    publishedAt: null,
  });
  for (const source of bundle.sources) {
    batch.set(caseRef.collection('sources').doc(source.id), source);
  }
  batch.set(db.doc(`fcCaseAnswers/${caseRef.id}`), {
    ...bundle.answerKey,
    caseId: caseRef.id,
    approvedBy: null,
    approvedAt: null,
    promptVersion: bundle.case.promptVersion,
  });
  await batch.commit();
  return caseRef.id;
}
