import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  where,
} from 'firebase/firestore';
import { db } from './firebase';
import { toDate } from './profile';
import type { TeacherSourceInput } from '../../shared/contracts/case';

export interface LibrarySource extends TeacherSourceInput {
  id: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

const LIBRARY_COLLECTION = 'fcTeacherSources';

function toLibrarySource(id: string, data: Record<string, unknown>): LibrarySource {
  return {
    id,
    type: data.type === 'survey' || data.type === 'interview' || data.type === 'dataset' || data.type === 'social' || data.type === 'article'
      ? data.type
      : 'notice',
    title: typeof data.title === 'string' ? data.title : '교사 자료',
    publisher: typeof data.publisher === 'string' ? data.publisher : '',
    date: typeof data.date === 'string' ? data.date : '',
    reliability: data.reliability === 'secondary' || data.reliability === 'opinion' ? data.reliability : 'primary',
    body: typeof data.body === 'string' ? data.body : '',
    createdAt: data.createdAt,
    updatedAt: data.updatedAt,
  };
}

/** 교사가 저장한 자료 카드를 최근 순으로 읽는다. 원본 파일은 저장하지 않는다. */
export async function listTeacherSources(teacherId: string): Promise<LibrarySource[]> {
  const snap = await getDocs(
    query(collection(db, LIBRARY_COLLECTION), where('teacherId', '==', teacherId), limit(50)),
  );
  return snap.docs
    .map((item) => toLibrarySource(item.id, item.data() as Record<string, unknown>))
    .sort((a, b) => {
      const aTime = toDate(a.updatedAt ?? a.createdAt)?.getTime() ?? 0;
      const bTime = toDate(b.updatedAt ?? b.createdAt)?.getTime() ?? 0;
      return bTime - aTime;
    })
    .slice(0, 30);
}

export async function saveTeacherSource(
  teacherId: string,
  classroomId: string | null,
  source: TeacherSourceInput,
): Promise<string> {
  const ref = await addDoc(collection(db, LIBRARY_COLLECTION), {
    teacherId,
    classroomId,
    type: source.type,
    title: source.title.trim().slice(0, 100),
    publisher: source.publisher.trim().slice(0, 80),
    date: source.date.trim().slice(0, 20),
    reliability: source.reliability,
    body: source.body.trim().slice(0, 2000),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return ref.id;
}

export async function deleteTeacherSource(sourceId: string): Promise<void> {
  await deleteDoc(doc(db, LIBRARY_COLLECTION, sourceId));
}
