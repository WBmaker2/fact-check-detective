import { HttpsError } from 'firebase-functions/v2/https';
import { randomUUID } from 'node:crypto';
import type { AppErrorCode } from '../../../shared/contracts/errors';

const RETRYABLE: AppErrorCode[] = ['AI_BUSY', 'AI_UNAVAILABLE', 'AI_EMPTY', 'AI_INVALID_JSON', 'INTERNAL'];

const DEFAULT_MESSAGE: Record<AppErrorCode, string> = {
  AI_BUSY: '수사관들이 몰려서 잠깐 기다려야 해요.',
  AI_UNAVAILABLE: '수사대가 잠깐 쉬고 있어요. 잠시 뒤 다시 시도해 주세요.',
  AI_EMPTY: '사건 파일을 정리하다가 놓쳤어요. 다시 시도해 주세요.',
  AI_INVALID_JSON: '사건 파일 형식이 맞지 않아요. 다시 생성해 주세요.',
  AI_KEY_MISSING: '먼저 설정에서 Gemini API 키를 연결해 주세요.',
  AI_KEY_INVALID: 'Gemini API 키가 올바르지 않아요. 설정에서 다시 확인해 주세요.',
  CASE_NOT_FOUND: '사건 파일을 찾을 수 없어요.',
  CASE_NOT_READY: '아직 공개되지 않은 사건이에요.',
  CLASS_NOT_FOUND: '학급 코드를 다시 확인해 주세요.',
  CLASS_FULL: '이 학급은 자리가 다 찼어요. 선생님께 알려 주세요.',
  INVALID_NICKNAME: '별명은 2~10글자로 정해 주세요.',
  INVALID_INPUT: '입력한 내용을 다시 확인해 주세요.',
  NOT_ALLOWLISTED: '선생님 계정으로 등록되지 않았어요. 관리자에게 문의해 주세요.',
  QUOTA_EXCEEDED: '오늘 수사는 여기까지! 내일 다시 만나요.',
  SESSION_CLOSED: '이미 제출한 사건이에요. 수사 보고서를 확인해 주세요.',
  UNAUTHENTICATED: '로그인이 필요해요.',
  FORBIDDEN: '이 사건에 접근할 수 없어요.',
  INTERNAL: '잠시 문제가 생겼어요. 다시 시도해 주세요.',
};

export function appError(code: AppErrorCode, message?: string, requestId?: string): HttpsError {
  const status =
    code === 'UNAUTHENTICATED'
      ? 'unauthenticated'
      : code === 'FORBIDDEN' || code === 'NOT_ALLOWLISTED' || code === 'SESSION_CLOSED'
        ? 'permission-denied'
        : code === 'INVALID_INPUT' || code === 'INVALID_NICKNAME' || code === 'AI_KEY_INVALID'
          ? 'invalid-argument'
          : code === 'CLASS_NOT_FOUND' || code === 'CASE_NOT_FOUND'
            ? 'not-found'
            : code === 'CASE_NOT_READY' || code === 'AI_KEY_MISSING'
              ? 'failed-precondition'
              : code === 'QUOTA_EXCEEDED' || code === 'CLASS_FULL'
                ? 'resource-exhausted'
                : code.startsWith('AI_')
                  ? 'unavailable'
                  : 'internal';

  return new HttpsError(status, message ?? DEFAULT_MESSAGE[code], {
    appCode: code,
    retryable: RETRYABLE.includes(code),
    requestId: requestId ?? newRequestId(),
  });
}

export function newRequestId(): string {
  return `req_${randomUUID()}`;
}
