import './projectSettings';

export const REGION = 'asia-northeast3';

const IS_EMULATOR = process.env.FUNCTIONS_EMULATOR === 'true';

export const BASE_OPTIONS = {
  region: REGION,
  enforceAppCheck: process.env.ENFORCE_APP_CHECK === '1' && !IS_EMULATOR,
  maxInstances: 20,
} as const;

/** AI 기능은 서버 시크릿을 쓰지 않는다. Gemini 키는 교사 브라우저에서 요청마다 전달받는다. */
export const AI_OPTIONS = {
  ...BASE_OPTIONS,
  memory: '512MiB' as const,
};
