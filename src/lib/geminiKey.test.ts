import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearGeminiKey, loadGeminiKey, loadPublicPcMode, saveGeminiKey } from './geminiKey';

const KEY = 'fcd:gemini-api-key:teacher-1';

function createMemoryStorage() {
  const store = new Map<string, string>();
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => void store.set(key, value),
    removeItem: (key: string) => void store.delete(key),
  };
}

let local: ReturnType<typeof createMemoryStorage>;
let session: ReturnType<typeof createMemoryStorage>;

beforeEach(() => {
  local = createMemoryStorage();
  session = createMemoryStorage();
  vi.stubGlobal('localStorage', local);
  vi.stubGlobal('sessionStorage', session);
  vi.stubGlobal('window', { localStorage: local, sessionStorage: session });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('Gemini API 키 저장', () => {
  it('공용 PC는 기본으로 해제되어 있고 키를 계속 기억한다', () => {
    expect(loadPublicPcMode()).toBe(false);
    saveGeminiKey('teacher-1', ' AIza-new ', false);
    expect(local.getItem(KEY)).toBe('AIza-new');
    expect(session.getItem(KEY)).toBeNull();
    expect(loadGeminiKey('teacher-1')).toBe('AIza-new');
  });

  it('공용 PC를 체크하면 창을 닫을 때 지워지는 저장소에만 남긴다', () => {
    local.setItem(KEY, 'AIza-old');
    saveGeminiKey('teacher-1', 'AIza-new', true);
    expect(loadPublicPcMode()).toBe(true);
    expect(session.getItem(KEY)).toBe('AIza-new');
    expect(local.getItem(KEY)).toBeNull();
    expect(loadGeminiKey('teacher-1')).toBe('AIza-new');
  });

  it('공용 PC 체크를 풀면 다시 계속 기억한다', () => {
    saveGeminiKey('teacher-1', 'AIza-new', true);
    saveGeminiKey('teacher-1', 'AIza-new', false);
    expect(loadPublicPcMode()).toBe(false);
    expect(local.getItem(KEY)).toBe('AIza-new');
    expect(session.getItem(KEY)).toBeNull();
  });

  it('키를 지우면 두 저장소 모두에서 사라진다', () => {
    session.setItem(KEY, 'AIza-session');
    local.setItem(KEY, 'AIza-local');
    clearGeminiKey('teacher-1');
    expect(session.getItem(KEY)).toBeNull();
    expect(local.getItem(KEY)).toBeNull();
  });
});
