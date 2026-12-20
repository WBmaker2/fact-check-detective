const STORAGE_PREFIX = 'fcd:gemini-api-key:';

export const GEMINI_MODEL_LABEL = 'Gemini 3.5 Flash-Lite';
export const GEMINI_KEY_HELP_URL = 'https://aistudio.google.com/app/apikey';

function storageKey(uid: string): string {
  return `${STORAGE_PREFIX}${uid}`;
}

export function loadGeminiKey(uid: string | undefined | null): string {
  if (!uid || typeof window === 'undefined') return '';
  try {
    return window.localStorage.getItem(storageKey(uid))?.trim() ?? '';
  } catch {
    return '';
  }
}

export function saveGeminiKey(uid: string, apiKey: string): void {
  window.localStorage.setItem(storageKey(uid), apiKey.trim());
}

export function clearGeminiKey(uid: string): void {
  try {
    window.localStorage.removeItem(storageKey(uid));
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
