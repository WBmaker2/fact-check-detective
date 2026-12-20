#!/usr/bin/env node
/**
 * 파일 업로드 E2E 실행기.
 * 에뮬레이터와 Vite를 직접 띄우고, 테스트가 끝나면 프로세스 그룹을 통째로 정리한다.
 * Playwright의 webServer를 쓰지 않아 Java 에뮬레이터가 남는 문제를 막는다.
 */
import { spawn, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';

const PORT = 5190;
const PROJECT = 'teaching-lab-wbmaker2-dev';
const JAVA_CANDIDATES = [
  process.env.JAVA_HOME,
  '/opt/homebrew/opt/openjdk@21/libexec/openjdk.jdk/Contents/Home',
  '/usr/lib/jvm/java-21-openjdk-amd64',
  '/usr/lib/jvm/java-21-openjdk',
].filter(Boolean);
const javaHome = JAVA_CANDIDATES.find((candidate) => existsSync(candidate));
if (!javaHome) {
  console.error('Java 21을 찾지 못했어요. JAVA_HOME을 지정해 주세요.');
  process.exit(1);
}

const env = { ...process.env, JAVA_HOME: javaHome };
const children = [];

function start(command, args) {
  const child = spawn(command, args, {
    stdio: 'inherit',
    env,
    detached: process.platform !== 'win32',
  });
  children.push(child);
  return child;
}

function stop(child, signal) {
  if (!child?.pid || child.killed) return;
  try {
    if (process.platform !== 'win32') process.kill(-child.pid, signal);
    else child.kill(signal);
  } catch {
    // 이미 끝난 프로세스는 무시한다.
  }
}

function cleanup() {
  for (const child of children) stop(child, 'SIGTERM');
  setTimeout(() => {
    for (const child of children) stop(child, 'SIGKILL');
  }, 3_000).unref();
}

async function waitFor(url, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  let lastError = null;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(2_000) });
      if (response.status < 500) return;
    } catch (error) {
      lastError = error;
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error(`${url} 준비 시간이 초과됐어요. (${String(lastError)})`);
}

let exitCode = 1;
try {
  const build = spawnSync('npm', ['--prefix', 'functions', 'run', 'build'], {
    stdio: 'inherit',
    env,
  });
  if (build.status !== 0) throw new Error('Functions 빌드에 실패했어요.');

  const emulators = start('firebase', [
    'emulators:start',
    '--only',
    'auth,firestore,functions',
    '--project',
    PROJECT,
  ]);
  emulators.on('exit', (code) => {
    if (code && code !== 0) console.error(`Firebase 에뮬레이터가 종료됐어요 (code ${code}).`);
  });

  start('npx', ['vite', '--mode', 'e2e', '--port', String(PORT), '--strictPort']);

  await Promise.all([
    waitFor('http://127.0.0.1:8080', 150_000),
    waitFor('http://127.0.0.1:9099', 150_000),
    waitFor('http://127.0.0.1:5001', 150_000),
    waitFor(`http://localhost:${PORT}`, 90_000),
  ]);

  const seed = spawnSync('node', ['scripts/seed-emulator.mjs'], {
    stdio: 'inherit',
    env: {
      ...env,
      FIRESTORE_EMULATOR_HOST: '127.0.0.1:8080',
      FIREBASE_AUTH_EMULATOR_HOST: '127.0.0.1:9099',
      GCLOUD_PROJECT: PROJECT,
    },
  });
  if (seed.status !== 0) throw new Error('에뮬레이터 시드에 실패했어요.');

  const test = spawnSync('npx', ['playwright', 'test'], {
    stdio: 'inherit',
    env,
  });
  exitCode = test.status ?? 1;

  // 5명 학생 리허설이 만든 세션으로 파일럿 리포트까지 생성해 실제 집계를 확인한다.
  if (exitCode === 0) {
    const report = spawnSync(
      'npx',
      ['tsx', 'scripts/pilot-report.ts', '--code', 'TEST01', '--days', '1', '--out', 'test-results/pilot-report.md'],
      {
        stdio: 'inherit',
        env: {
          ...env,
          FIRESTORE_EMULATOR_HOST: '127.0.0.1:8080',
          GCLOUD_PROJECT: PROJECT,
        },
      },
    );
    if (report.status !== 0) {
      console.error('5명 리허설 파일럿 리포트 생성에 실패했어요.');
      exitCode = report.status ?? 1;
    }
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  exitCode = 1;
} finally {
  cleanup();
  await new Promise((resolve) => setTimeout(resolve, 3_500));
}

process.exit(exitCode);
