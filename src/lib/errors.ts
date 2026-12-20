import type { AppErrorCode, CallableErrorDetails } from '../../shared/contracts/errors';

export class AppError extends Error {
  readonly code: AppErrorCode | 'UNKNOWN';
  readonly retryable: boolean;
  readonly requestId: string;

  constructor(args: { code?: AppErrorCode; message: string; retryable?: boolean; requestId?: string }) {
    super(args.message);
    this.name = 'AppError';
    this.code = args.code ?? 'UNKNOWN';
    this.retryable = args.retryable ?? false;
    this.requestId = args.requestId ?? '';
  }
}

const FALLBACK: Partial<Record<AppErrorCode, string>> = {
  AI_BUSY: '수사관들이 몰려서 잠깐 기다려야 해요.',
  AI_UNAVAILABLE: '수사대가 잠깐 쉬고 있어요.',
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
  QUOTA_EXCEEDED: '오늘은 여기까지! 내일 다시 만나요.',
  SESSION_CLOSED: '이미 제출한 사건이에요.',
  UNAUTHENTICATED: '로그인이 필요해요.',
  FORBIDDEN: '이 사건에 접근할 수 없어요.',
  INTERNAL: '잠시 문제가 생겼어요. 다시 시도해 주세요.',
};

export function toAppError(error: unknown): AppError {
  if (error instanceof AppError) return error;
  const raw = error as {
    message?: string;
    details?: CallableErrorDetails;
    code?: string;
  };
  const details = raw?.details;
  const message = typeof raw?.message === 'string' ? raw.message : '';
  const cleanedMessage = message.replace(/\s*\[\d{3}\]\s*$/, '');
  const hasKorean = /[가-힣]/.test(cleanedMessage);
  const code = details?.appCode;
  const isAppCheckFailure = raw?.code === 'functions/unauthenticated';
  const isNetwork = raw?.code === 'functions/unavailable' || raw?.code === 'auth/network-request-failed';
  const fallback = isAppCheckFailure
    ? '앱을 새로고침한 뒤 다시 시도해 주세요.'
    : isNetwork
      ? '연결이 불안정해요. 잠시 뒤 다시 시도해 주세요.'
      : (code && FALLBACK[code]) || '잠시 문제가 생겼어요. 다시 시도해 주세요.';
  return new AppError({
    code,
    message: hasKorean ? cleanedMessage : fallback,
    retryable: details?.retryable ?? isNetwork,
    requestId: details?.requestId ?? '',
  });
}
