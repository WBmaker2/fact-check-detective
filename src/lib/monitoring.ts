import { auth } from './firebase';
import { api } from './functions';

let installed = false;
let lastFingerprint = '';
let lastReportedAt = 0;

function safeText(value: unknown, max = 500): string {
  const text = value instanceof Error ? value.message : String(value ?? '');
  return text.slice(0, max);
}

export function reportClientError(error: unknown, context = 'window'): void {
  if (!auth.currentUser) return;
  const message = safeText(error);
  if (!message) return;
  const route = `${window.location.pathname}${window.location.search}`.slice(0, 200);
  const fingerprint = `${message}|${route}|${context}`;
  const now = Date.now();
  if (fingerprint === lastFingerprint && now - lastReportedAt < 60_000) return;
  lastFingerprint = fingerprint;
  lastReportedAt = now;

  void api
    .logClientError({
      message,
      stack: error instanceof Error ? error.stack?.slice(0, 1500) : undefined,
      route,
      userAgent: navigator.userAgent.slice(0, 300),
      appVersion: import.meta.env.VITE_APP_VERSION ?? '0.1.0',
    })
    .catch(() => undefined);
}

export function installGlobalErrorReporting(): void {
  if (installed || typeof window === 'undefined') return;
  installed = true;
  window.addEventListener('error', (event) => {
    reportClientError(event.error ?? event.message, 'window.error');
  });
  window.addEventListener('unhandledrejection', (event) => {
    reportClientError(event.reason, 'unhandledrejection');
  });
}
