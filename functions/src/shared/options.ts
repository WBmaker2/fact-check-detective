export const REGION = 'asia-northeast3';

export const AI_SECRET_OPTIONS: { secrets?: string[] } = {
  secrets: ['OPENCODE_API_KEY'],
};

const IS_EMULATOR = process.env.FUNCTIONS_EMULATOR === 'true';

export const BASE_OPTIONS = {
  region: REGION,
  enforceAppCheck: process.env.ENFORCE_APP_CHECK === '1' && !IS_EMULATOR,
  maxInstances: 20,
} as const;

export const AI_OPTIONS = {
  ...BASE_OPTIONS,
  ...AI_SECRET_OPTIONS,
  memory: '512MiB' as const,
};
