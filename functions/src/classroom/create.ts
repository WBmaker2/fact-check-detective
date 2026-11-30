import { onCall } from 'firebase-functions/v2/https';
import { FieldValue } from 'firebase-admin/firestore';
import { db } from '../shared/firebase';
import { requireTeacher } from '../shared/auth';
import { appError, newRequestId } from '../shared/errors';
import { logEvent } from '../shared/logger';
import { BASE_OPTIONS } from '../shared/options';
import { classroomCreateSchema, parseInput } from '../shared/validate';
import { failCallable } from '../shared/callable';
import { addBuiltinCasesToBatch } from '../shared/caseStore';
import type {
  ClassroomCreateRequest,
  ClassroomCreateResponse,
  GradeBand,
} from '../../../shared/contracts/case';

interface ClassroomDoc {
  name: string;
  code: string;
  grade: GradeBand;
  memberCount?: number;
  teacherEmail?: string;
}

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function makeCode(): string {
  let code = '';
  for (let i = 0; i < 6; i += 1) {
    code += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
  }
  return code;
}

export const fcdClassroomCreate = onCall(
  { ...BASE_OPTIONS, timeoutSeconds: 20 },
  async (request): Promise<ClassroomCreateResponse> => {
    const requestId = newRequestId();
    const startedAt = Date.now();
    const uid = request.auth?.uid;

    try {
      const profile = await requireTeacher(uid);
      const input = parseInput(classroomCreateSchema, request.data) as ClassroomCreateRequest;

      if (profile.classroomId) {
        const existing = await db.doc(`fcClassrooms/${profile.classroomId}`).get();
        if (existing.exists) {
          const data = existing.data() as ClassroomDoc;
          return {
            classroom: {
              id: existing.id,
              name: data.name,
              code: data.code,
              grade: data.grade,
              memberCount: Number(data.memberCount ?? 0),
            },
            created: false,
          };
        }
      }

      let code = '';
      for (let attempt = 0; attempt < 6; attempt += 1) {
        const candidate = makeCode();
        const found = await db.collection('fcClassrooms').where('code', '==', candidate).limit(1).get();
        if (found.empty) {
          code = candidate;
          break;
        }
      }
      if (!code) throw appError('INTERNAL', '학급 코드를 만들지 못했어요. 다시 시도해 주세요.', requestId);

      const ref = db.collection('fcClassrooms').doc();
      const classroom: ClassroomDoc = {
        name: input.name,
        code,
        grade: input.grade,
        memberCount: 0,
        teacherEmail: profile.email ?? '',
      };

      const batch = db.batch();
      batch.set(ref, {
        ...classroom,
        memberLimit: 40,
        status: 'active',
        teacherId: profile.uid,
        caseCounter: 4,
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      });
      batch.set(
        db.doc(`fcUsers/${profile.uid}`),
        {
          classroomId: ref.id,
          classroomName: classroom.name,
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true },
      );
      addBuiltinCasesToBatch(batch, { classroomId: ref.id, teacherId: profile.uid });
      await batch.commit();

      logEvent({
        fn: 'fcdClassroomCreate',
        requestId,
        uid,
        durationMs: Date.now() - startedAt,
        meta: { classroomId: ref.id, grade: input.grade },
      });

      return {
        classroom: {
          id: ref.id,
          name: classroom.name,
          code: classroom.code,
          grade: classroom.grade,
          memberCount: 0,
        },
        created: true,
      };
    } catch (error) {
      failCallable(error, { fn: 'fcdClassroomCreate', requestId, uid, startedAt });
    }
  },
);
