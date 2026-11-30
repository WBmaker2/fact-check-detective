import { onCall } from 'firebase-functions/v2/https';
import { FieldValue, type Query } from 'firebase-admin/firestore';
import { db } from '../shared/firebase';
import { requireTeacher } from '../shared/auth';
import { appError, newRequestId } from '../shared/errors';
import { logEvent } from '../shared/logger';
import { BASE_OPTIONS } from '../shared/options';
import { deleteClassroomSchema, parseInput } from '../shared/validate';
import { failCallable } from '../shared/callable';
import type {
  DeleteClassroomRequest,
  DeleteClassroomResponse,
} from '../../../shared/contracts/case';

async function deleteQuery(ref: Query): Promise<number> {
  let deleted = 0;
  for (let round = 0; round < 20; round += 1) {
    const snap = await ref.limit(150).get();
    if (snap.empty) break;
    await Promise.all(snap.docs.map((doc) => db.recursiveDelete(doc.ref)));
    deleted += snap.size;
  }
  return deleted;
}

/** 사건 문서는 sources 하위 컬렉션과 별도 answers 문서를 함께 지운다. */
async function deleteCases(classroomId: string): Promise<number> {
  let deleted = 0;
  for (let round = 0; round < 20; round += 1) {
    const snap = await db.collection('fcCases').where('classroomId', '==', classroomId).limit(100).get();
    if (snap.empty) break;
    await Promise.all(
      snap.docs.map(async (doc) => {
        await db.recursiveDelete(doc.ref);
        await db.doc(`fcCaseAnswers/${doc.id}`).delete();
      }),
    );
    deleted += snap.size;
  }
  return deleted;
}

export const fcdDeleteClassroom = onCall(
  { ...BASE_OPTIONS, timeoutSeconds: 120, memory: '512MiB' },
  async (request): Promise<DeleteClassroomResponse> => {
    const requestId = newRequestId();
    const startedAt = Date.now();
    const uid = request.auth?.uid;

    try {
      const profile = await requireTeacher(uid);
      if (!profile.classroomId) throw appError('INVALID_INPUT', '학급이 없어요.', requestId);
      const input = parseInput(deleteClassroomSchema, request.data) as DeleteClassroomRequest;
      const classroomRef = db.doc(`fcClassrooms/${profile.classroomId}`);
      const classroomSnap = await classroomRef.get();
      if (!classroomSnap.exists) throw appError('CLASS_NOT_FOUND', undefined, requestId);
      const classroom = classroomSnap.data() ?? {};
      if (classroom.teacherId && classroom.teacherId !== profile.uid && profile.role !== 'admin') {
        throw appError('FORBIDDEN', undefined, requestId);
      }
      if (String(classroom.code ?? '').toUpperCase() !== input.confirmCode.trim().toUpperCase()) {
        throw appError('INVALID_INPUT', '학급 코드가 일치하지 않아요.', requestId);
      }

      const [cases, sessions, rejoinCodes, users, usage, aiEvents, clientErrors, teacherSources] = await Promise.all([
        deleteCases(profile.classroomId),
        deleteQuery(db.collection('fcCaseSessions').where('classroomId', '==', profile.classroomId)),
        deleteQuery(db.collection('fcRejoinCodes').where('classroomId', '==', profile.classroomId)),
        deleteQuery(db.collection('fcUsers').where('classroomId', '==', profile.classroomId)),
        deleteQuery(db.collection('fcAiUsage').where('classroomId', '==', profile.classroomId)),
        deleteQuery(db.collection('fcAiEvents').where('classroomId', '==', profile.classroomId)),
        deleteQuery(db.collection('fcClientErrors').where('classroomId', '==', profile.classroomId)),
        deleteQuery(db.collection('fcTeacherSources').where('classroomId', '==', profile.classroomId)),
      ]);

      // 교사 프로필은 남기고 학급 연결만 해제한다. (users 삭제 루프에서 함께 지워졌을 수 있음)
      await db.doc(`fcUsers/${profile.uid}`).set(
        {
          role: profile.role,
          email: profile.email ?? null,
          displayName: profile.displayName ?? profile.label,
          label: profile.label,
          classroomId: null,
          classroomName: null,
          active: true,
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true },
      );
      await db.recursiveDelete(classroomRef);

      await db.collection('fcAuditLogs').add({
        action: 'deleteClassroom',
        actorUid: profile.uid,
        classroomId: profile.classroomId,
        deletedCases: cases,
        deletedSessions: sessions,
        deletedRejoinCodes: rejoinCodes,
        deletedUsers: users,
        deletedUsage: usage,
        deletedAiEvents: aiEvents,
        deletedClientErrors: clientErrors,
        deletedTeacherSources: teacherSources,
        createdAt: FieldValue.serverTimestamp(),
      });

      logEvent({
        fn: 'fcdDeleteClassroom',
        requestId,
        uid,
        durationMs: Date.now() - startedAt,
        meta: { classroomId: profile.classroomId, cases, sessions, users, clientErrors, teacherSources },
      });

      return { deleted: true };
    } catch (error) {
      failCallable(error, { fn: 'fcdDeleteClassroom', requestId, uid, startedAt });
    }
  },
);
