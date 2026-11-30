#!/usr/bin/env node
import { spawn, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';

const candidates = [
  process.env.JAVA_HOME,
  '/opt/homebrew/opt/openjdk@21/libexec/openjdk.jdk/Contents/Home',
  '/usr/lib/jvm/java-21-openjdk-amd64',
  '/usr/lib/jvm/java-21-openjdk',
].filter(Boolean);
const javaHome = candidates.find((candidate) => existsSync(candidate));
if (!javaHome) {
  console.error('Java 21을 찾지 못했어요. JAVA_HOME을 지정해 주세요.');
  process.exit(1);
}

const env = { ...process.env, JAVA_HOME: javaHome };
const build = spawnSync('npm', ['--prefix', 'functions', 'run', 'build'], {
  stdio: 'inherit',
  env,
});
if (build.status !== 0) process.exit(build.status ?? 1);

const child = spawn(
  'firebase',
  ['emulators:start', '--only', 'auth,firestore,functions', '--project', 'teaching-lab-wbmaker2-dev'],
  { stdio: 'inherit', env, detached: process.platform !== 'win32' },
);

function stop(signal) {
  if (!child.pid || child.killed) return;
  try {
    if (process.platform !== 'win32') process.kill(-child.pid, signal);
    else child.kill(signal);
  } catch {
    // 이미 끝난 프로세스는 무시한다.
  }
}

process.on('SIGTERM', () => stop('SIGTERM'));
process.on('SIGINT', () => stop('SIGINT'));
child.on('exit', (code) => process.exit(code ?? 0));
