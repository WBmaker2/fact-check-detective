export type AppErrorCode =
  | 'AI_BUSY'
  | 'AI_UNAVAILABLE'
  | 'AI_EMPTY'
  | 'AI_INVALID_JSON'
  | 'AI_KEY_MISSING'
  | 'AI_KEY_INVALID'
  | 'CASE_NOT_FOUND'
  | 'CASE_NOT_READY'
  | 'CLASS_NOT_FOUND'
  | 'CLASS_FULL'
  | 'INVALID_NICKNAME'
  | 'INVALID_INPUT'
  | 'NOT_ALLOWLISTED'
  | 'QUOTA_EXCEEDED'
  | 'SESSION_CLOSED'
  | 'UNAUTHENTICATED'
  | 'FORBIDDEN'
  | 'INTERNAL';

export interface CallableErrorDetails {
  appCode?: AppErrorCode;
  retryable?: boolean;
  requestId?: string;
}

export interface AppErrorEnvelope {
  error: {
    code: AppErrorCode;
    message: string;
    retryable: boolean;
    requestId: string;
  };
}
