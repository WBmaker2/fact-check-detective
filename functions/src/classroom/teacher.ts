import { onCall } from 'firebase-functions/v2/https';
import { FieldValue } from 'firebase-admin/firestore';
import { db } from '../shared/firebase';
import { appError, newRequestId } from '../shared/errors';
import { isAdminEmail, isAllowlistedTeacher } from '../shared/auth';
import { logEvent } from '../shared/logger';
import { BASE_OPTIONS } from '../shared/options';
import { failCallable } from '../shared/callable';
import type { TeacherSignInResponse } from '../../../shared/contracts/case';

export const fcdTeacherSignIn = onCall(
  { ...BASE_OPTIONS, timeoutSeconds: 15 },
  async (request): Promise<TeacherSignInResponse> => {
    const requestId = newRequestId();
    const startedAt = Date.now();
    const uid = request.auth?.uid;

    try {
      if (!uid) throw appError('UNAUTHENTICATED', undefined, requestId);
      const token = (request.auth?.token ?? {}) as {
        email?: string;
        email_verified?: boolean;
        name?: string;
      };
      const email = typeof token.email === 'string' ? token.email.toLowerCase() : '';
      if (!email) throw appError('UNAUTHENTICATED', 'Google 계정으로 로그인해 주세요.', requestId);
      if (token.email_verified !== true) {
        throw appError('FORBIDDEN', '이메일 인증이 확인된 계정만 사용할 수 있어요.', requestId);
      }

      const isAdmin = isAdminEmail(email);
      if (!isAdmin && !(await isAllowlistedTeacher(email))) {
        throw appError('NOT_ALLOWLISTED', undefined, requestId);
      }

      let classroomId: string | null = null;
      let classroomName: string | null = null;
      const classroomQuery = await db.collection('fcClassrooms').where('teacherId', '==', uid).limit(1).get();
      if (!classroomQuery.empty) {
        classroomId = classroomQuery.docs[0].id;
        classroomName = String(classroomQuery.docs[0].data().name ?? '');
      }

      const displayName = typeof token.name === 'string' && token.name ? token.name : email.split('@')[0];
      const profile = {
        role: isAdmin ? ('admin' as const) : ('teacher' as const),
        email,
        displayName,
        label: displayName,
        classroomId,
        classroomName,
        active: true,
        updatedAt: FieldValue.serverTimestamp(),
      };
      await db.doc(`fcUsers/${uid}`).set(profile, { merge: true });

      logEvent({
        fn: 'fcdTeacherSignIn',
        requestId,
        uid,
        durationMs: Date.now() - startedAt,
        meta: { isAdmin, hasClassroom: Boolean(classroomId) },
      });

      return {
        profile: {
          uid,
          email,
          displayName,
          role: profile.role,
          classroomId,
          classroomName,
        },
      };
    } catch (error) {
      failCallable(error, { fn: 'fcdTeacherSignIn', requestId, uid, startedAt });
    }
  },
);
