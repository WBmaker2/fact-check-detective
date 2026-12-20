import { execFileSync } from 'node:child_process';
import { test as setup } from '@playwright/test';

async function waitFor(url: string, timeoutMs: number): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  let lastError: unknown = null;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(2_000) });
      if (response.status < 500) return;
    } catch (error) {
      lastError = error;
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error(`에뮬레이터가 제때 뜨지 않았어요: ${url} (${String(lastError)})`);
}

setup('에뮬레이터에 교사·학급·사건을 넣는다', async () => {
  setup.setTimeout(150_000);
  await waitFor('http://127.0.0.1:9099', 90_000);
  await waitFor('http://127.0.0.1:8080', 90_000);
  await waitFor('http://127.0.0.1:5001', 90_000);
  execFileSync('node', ['scripts/seed-emulator.mjs'], {
    stdio: 'inherit',
    env: {
      ...process.env,
      FIRESTORE_EMULATOR_HOST: '127.0.0.1:8080',
      FIREBASE_AUTH_EMULATOR_HOST: '127.0.0.1:9099',
      GCLOUD_PROJECT: 'teaching-lab-wbmaker2-dev',
    },
  });
});
