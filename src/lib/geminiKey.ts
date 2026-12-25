const STORAGE_PREFIX = 'fcd:gemini-api-key:';
const PUBLIC_PC_STORAGE = 'fcd:public-pc';

export const GEMINI_MODEL_LABEL = 'Gemini 3.5 Flash-Lite';
export const GEMINI_KEY_HELP_URL = 'https://aistudio.google.com/app/apikey';

function storageKey(uid: string): string {
  return `${STORAGE_PREFIX}${uid}`;
}

/** 공용 PC를 체크하면 창을 닫을 때 키를 지우고, 아니면 이 브라우저에 계속 기억한다. */
export function loadPublicPcMode(): boolean {
  try {
    return window.localStorage.getItem(PUBLIC_PC_STORAGE) === 'true';
  } catch {
    return false;
  }
}

export function loadGeminiKey(uid: string | undefined | null): string {
  if (!uid || typeof window === 'undefined') return '';
  try {
    const sessionKey = window.sessionStorage.getItem(storageKey(uid))?.trim();
    if (sessionKey) return sessionKey;
    return window.localStorage.getItem(storageKey(uid))?.trim() ?? '';
  } catch {
    return '';
  }
}

export function saveGeminiKey(uid: string, apiKey: string, publicPc = loadPublicPcMode()): void {
  const key = storageKey(uid);
  window.localStorage.setItem(PUBLIC_PC_STORAGE, publicPc ? 'true' : 'false');
  window.localStorage.removeItem(key);
  window.sessionStorage.removeItem(key);
  (publicPc ? window.sessionStorage : window.localStorage).setItem(key, apiKey.trim());
}

export function clearGeminiKey(uid: string): void {
  try {
    window.localStorage.removeItem(storageKey(uid));
    window.sessionStorage.removeItem(storageKey(uid));
  } catch {
    // 저장소 접근이 막힌 브라우저에서는 지울 것이 없다.
  }
}

export function maskGeminiKey(apiKey: string): string {
  const trimmed = apiKey.trim();
  if (trimmed.length <= 8) return '••••••••';
  return `${trimmed.slice(0, 4)}••••••••${trimmed.slice(-4)}`;
}

export function isEmulatorMode(): boolean {
  return import.meta.env.DEV && import.meta.env.VITE_USE_EMULATORS === '1';
}
