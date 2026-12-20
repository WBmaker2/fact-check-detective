import { onCall } from 'firebase-functions/v2/https';
import { requireTeacher } from '../shared/auth';
import { newRequestId } from '../shared/errors';
import { logEvent } from '../shared/logger';
import { BASE_OPTIONS } from '../shared/options';
import { geminiKeyCheckSchema, parseInput } from '../shared/validate';
import { failCallable } from '../shared/callable';
import { verifyGeminiKey } from '../ai/gemini';
import { geminiKeyHash, linkTeacherKey } from '../shared/teacherKeys';
import type {
  GeminiKeyCheckRequest,
  GeminiKeyCheckResponse,
} from '../../../shared/contracts/case';

/** 로그인 팝업에서 계정을 만들기 전에 Gemini API 키 연결만 미리 확인한다. */
export const fcdGeminiKeyVerify = onCall(
  { ...BASE_OPTIONS, timeoutSeconds: 30 },
  async (request): Promise<GeminiKeyCheckResponse> => {
    const requestId = newRequestId();
    const startedAt = Date.now();

    try {
      const input = parseInput(geminiKeyCheckSchema, request.data) as GeminiKeyCheckRequest;
      const model = await verifyGeminiKey(input.apiKey.trim(), requestId);
      logEvent({
        fn: 'fcdGeminiKeyVerify',
        requestId,
        durationMs: Date.now() - startedAt,
        meta: { ok: true, model },
      });
      return { ok: true, model };
    } catch (error) {
      failCallable(error, { fn: 'fcdGeminiKeyVerify', requestId, startedAt });
    }
  },
);

/** 교사가 입력한 Gemini API 키를 서버에 저장하지 않고 한 번만 확인한다. */
export const fcdGeminiKeyCheck = onCall(
  { ...BASE_OPTIONS, timeoutSeconds: 30 },
  async (request): Promise<GeminiKeyCheckResponse> => {
    const requestId = newRequestId();
    const startedAt = Date.now();
    const uid = request.auth?.uid;

    try {
      const profile = await requireTeacher(uid);
      const input = parseInput(geminiKeyCheckSchema, request.data) as GeminiKeyCheckRequest;
      const apiKey = input.apiKey.trim();
      const model = await verifyGeminiKey(apiKey, requestId);
      await linkTeacherKey(geminiKeyHash(apiKey), profile.uid, requestId);
      logEvent({
        fn: 'fcdGeminiKeyCheck',
        requestId,
        uid,
        durationMs: Date.now() - startedAt,
        meta: { ok: true, model },
      });
      return { ok: true, model };
    } catch (error) {
      failCallable(error, { fn: 'fcdGeminiKeyCheck', requestId, uid, startedAt });
    }
  },
);
