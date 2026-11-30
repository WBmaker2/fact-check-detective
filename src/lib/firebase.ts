import { getApps, getApp, initializeApp } from 'firebase/app';
import { getAuth, connectAuthEmulator } from 'firebase/auth';
import { getFirestore, connectFirestoreEmulator } from 'firebase/firestore';
import { getFunctions, connectFunctionsEmulator } from 'firebase/functions';
import {
  getToken,
  initializeAppCheck,
  ReCaptchaEnterpriseProvider,
  type AppCheck,
} from 'firebase/app-check';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

if (!firebaseConfig.apiKey || !firebaseConfig.projectId) {
  throw new Error('Firebase 웹 설정이 없습니다. .env 파일을 확인해 주세요.');
}

export const app = getApps().length ? getApp() : initializeApp(firebaseConfig);

const globalFlags = globalThis as typeof globalThis & {
  __fcdEmulatorsConnected__?: boolean;
  __fcdAppCheckInitialized__?: boolean;
};
const useEmulators = import.meta.env.VITE_USE_EMULATORS === '1';
const recaptchaSiteKey = import.meta.env.VITE_RECAPTCHA_SITE_KEY;
const databaseId = import.meta.env.VITE_FIRESTORE_DATABASE_ID || 'factcheck';

let appCheckInstance: AppCheck | null = null;
if (recaptchaSiteKey && !useEmulators && !globalFlags.__fcdAppCheckInitialized__) {
  appCheckInstance = initializeAppCheck(app, {
    provider: new ReCaptchaEnterpriseProvider(recaptchaSiteKey),
    isTokenAutoRefreshEnabled: true,
  });
  globalFlags.__fcdAppCheckInitialized__ = true;
}

export const appCheck = appCheckInstance;

export async function ensureAppCheckToken(): Promise<void> {
  if (!appCheckInstance) return;
  try {
    await getToken(appCheckInstance, false);
  } catch {
    // 토큰을 못 받아도 호출은 진행한다. 서버가 최종 판단한다.
  }
}

export const auth = getAuth(app);
export const db = getFirestore(app, databaseId);
export const functions = getFunctions(app, 'asia-northeast3');

if (useEmulators && !globalFlags.__fcdEmulatorsConnected__) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
  connectFunctionsEmulator(functions, '127.0.0.1', 5001);
  globalFlags.__fcdEmulatorsConnected__ = true;
}
