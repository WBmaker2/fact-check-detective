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
import webConfig from '../../shared/firebaseWebConfig.json';

// 공개용 웹 설정이다. 비밀이 아니며 접근 제한은 Firestore 규칙과 App Check가 맡는다.
// production 빌드는 운영, e2e는 가짜 설정, 나머지는 dev 프로젝트를 쓴다.
const MODE = import.meta.env.MODE;
const defaults: Partial<typeof webConfig.dev> =
  MODE === 'production' ? webConfig.prod : MODE === 'e2e' ? webConfig.e2e : webConfig.dev;
const env = import.meta.env;
const firebaseConfig = {
  apiKey: env.VITE_FIREBASE_API_KEY || defaults.apiKey,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN || defaults.authDomain,
  projectId: env.VITE_FIREBASE_PROJECT_ID || defaults.projectId,
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET || defaults.storageBucket,
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID || defaults.messagingSenderId,
  appId: env.VITE_FIREBASE_APP_ID || defaults.appId,
};

export const app = getApps().length ? getApp() : initializeApp(firebaseConfig);

const globalFlags = globalThis as typeof globalThis & {
  __fcdEmulatorsConnected__?: boolean;
  __fcdAppCheckInitialized__?: boolean;
};
const useEmulators = (env.VITE_USE_EMULATORS ?? (MODE === 'e2e' ? '1' : '0')) === '1';
const recaptchaSiteKey = env.VITE_RECAPTCHA_SITE_KEY || defaults.recaptchaSiteKey;
const databaseId = env.VITE_FIRESTORE_DATABASE_ID || 'factcheck';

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
