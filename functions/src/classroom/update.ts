import { onCall } from 'firebase-functions/v2/https';
import { FieldValue } from 'firebase-admin/firestore';
import { db } from '../shared/firebase';
import { requireTeacher } from '../shared/auth';
import { appError, newRequestId } from '../shared/errors';
import { logEvent } from '../shared/logger';
import { BASE_OPTIONS } from '../shared/options';
import { classroomUpdateSchema, parseInput } from '../shared/validate';
import { failCallable } from '../shared/callable';
import type {
  ClassroomUpdateRequest,
  ClassroomUpdateResponse,
  GradeBand,
} from '../../../shared/contracts/case';

interface ClassroomDoc {
  name: string;
  code: string;
  grade: GradeBand;
  memberCount?: number;
  status?: string;
  teacherId?: string;
}

export const fcdClassroomUpdate = onCall(
  { ...BASE_OPTIONS, timeoutSeconds: 15 },
  async (request): Promise<ClassroomUpdateResponse> => {
    const requestId = newRequestId();
    const startedAt = Date.now();
    const uid = request.auth?.uid;

    try {
      const profile = await requireTeacher(uid);
      if (!profile.classroomId) throw appError('INVALID_INPUT', '학급이 없어요.', requestId);
      const input = parseInput(classroomUpdateSchema, request.data) as ClassroomUpdateRequest;
      const ref = db.doc(`fcClassrooms/${profile.classroomId}`);
      const snap = await ref.get();
      if (!snap.exists) throw appError('CLASS_NOT_FOUND', undefined, requestId);
      const data = snap.data() as ClassroomDoc;
      if (data.teacherId && data.teacherId !== profile.uid && profile.role !== 'admin') {
        throw appError('FORBIDDEN', undefined, requestId);
      }

      await ref.update({
        name: input.name,
        grade: input.grade,
        updatedAt: FieldValue.serverTimestamp(),
      });
      await db.doc(`fcUsers/${profile.uid}`).set(
        { classroomName: input.name, updatedAt: FieldValue.serverTimestamp() },
        { merge: true },
      );
      await db.collection('fcAuditLogs').add({
        action: 'updateClassroom',
        actorUid: profile.uid,
        classroomId: profile.classroomId,
        name: input.name,
        grade: input.grade,
        createdAt: FieldValue.serverTimestamp(),
      });

      logEvent({
        fn: 'fcdClassroomUpdate',
        requestId,
        uid,
        durationMs: Date.now() - startedAt,
        meta: { classroomId: profile.classroomId, grade: input.grade },
      });

      return {
        classroom: {
          id: profile.classroomId,
          name: input.name,
          code: data.code,
          grade: input.grade,
          memberCount: Number(data.memberCount ?? 0),
        },
      };
    } catch (error) {
      failCallable(error, { fn: 'fcdClassroomUpdate', requestId, uid, startedAt });
    }
  },
);
