import { onCall } from 'firebase-functions/v2/https';
import { FieldValue } from 'firebase-admin/firestore';
import { auth, db } from '../shared/firebase';
import { newRequestId } from '../shared/errors';
import { logEvent } from '../shared/logger';
import { BASE_OPTIONS } from '../shared/options';
import { geminiKeyCheckSchema, parseInput } from '../shared/validate';
import { failCallable } from '../shared/callable';
import { verifyGeminiKey } from '../ai/gemini';
import { geminiKeyHash, resolveTeacherUidForKeyHash } from '../shared/teacherKeys';
import type {
  GeminiKeySignInRequest,
  GeminiKeySignInResponse,
} from '../../../shared/contracts/case';

/**
 * Google 로그인 대신 Gemini API 키로 교사 계정을 만들고 로그인한다.
 * 키 원문은 저장하지 않고 해시만 계정 연결에 쓰며, 같은 키는 같은 교사 UID로 이어진다.
 */
export const fcdGeminiKeySignIn = onCall(
  { ...BASE_OPTIONS, timeoutSeconds: 30 },
  async (request): Promise<GeminiKeySignInResponse> => {
    const requestId = newRequestId();
    const startedAt = Date.now();

    try {
      const input = parseInput(geminiKeyCheckSchema, request.data) as GeminiKeySignInRequest;
      const apiKey = input.apiKey.trim();
      const model = await verifyGeminiKey(apiKey, requestId);
      const hash = geminiKeyHash(apiKey);
      const { uid, created } = await resolveTeacherUidForKeyHash(hash);

      const profileRef = db.doc(`fcUsers/${uid}`);
      const profileSnap = await profileRef.get();
      if (!profileSnap.exists) {
        await profileRef.set(
          {
            role: 'teacher',
            email: null,
            displayName: '선생님',
            label: '선생님',
            classroomId: null,
            classroomName: null,
            active: true,
            createdAt: FieldValue.serverTimestamp(),
            updatedAt: FieldValue.serverTimestamp(),
          },
          { merge: true },
        );
      } else {
        await profileRef.set(
          {
            role: 'teacher',
            active: true,
            updatedAt: FieldValue.serverTimestamp(),
          },
          { merge: true },
        );
      }

      const token = await auth.createCustomToken(uid);

      logEvent({
        fn: 'fcdGeminiKeySignIn',
        requestId,
        uid,
        durationMs: Date.now() - startedAt,
        meta: { model, created, newProfile: !profileSnap.exists },
      });

      return { token, uid, model };
    } catch (error) {
      failCallable(error, { fn: 'fcdGeminiKeySignIn', requestId, startedAt });
    }
  },
);
