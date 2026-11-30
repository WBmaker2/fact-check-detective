#!/usr/bin/env node
/**
 * 파일럿 결과를 학급 단위로 집계한다.
 *
 * 사용:
 *   npm run pilot:report -- --code TEST01 --days 14
 *   npm run pilot:report -- --classroom demo-class --days 14 --json
 *   npm run pilot:report -- --code TEST01 --markdown --out ./pilot-report.md
 *
 * 운영 프로젝트는 `gcloud auth application-default login`이 필요하다.
 * `FIRESTORE_EMULATOR_HOST`가 있으면 에뮬레이터를 읽는다.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { applicationDefault, initializeApp } from 'firebase-admin/app';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';
import {
  formatPilotMarkdown,
  summarizePilotSessions,
  type PilotAiSummary,
  type PilotClientErrorSummary,
  type PilotSessionInput,
} from '../shared/pilotReport';

const args = process.argv.slice(2);

function argValue(name: string, fallback?: string): string | undefined {
  const prefix = `--${name}=`;
  const inline = args.find((item) => item.startsWith(prefix));
  if (inline) return inline.slice(prefix.length);
  const index = args.indexOf(`--${name}`);
  return index >= 0 && args[index + 1] ? args[index + 1] : fallback;
}

function hasFlag(name: string): boolean {
  return args.includes(`--${name}`);
}

function toDate(value: unknown): Date | null {
  if (!value) return null;
  if (value instanceof Date) return value;
  if (typeof value === 'object' && value !== null) {
    const candidate = value as { toDate?: () => Date; seconds?: number };
    if (typeof candidate.toDate === 'function') return candidate.toDate();
    if (typeof candidate.seconds === 'number') return new Date(candidate.seconds * 1000);
  }
  return null;
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function usage(): void {
  console.log(`사용법:
  npm run pilot:report -- --code <학급코드> [옵션]
  npm run pilot:report -- --classroom <학급ID> [옵션]

옵션:
  --project <id>       기본값 teaching-lab-wbmaker2
  --days <n>           최근 n일 (기본 14, 최대 60)
  --json               JSON으로 출력
  --markdown           Markdown으로 출력 (기본)
  --out <path>         파일로 저장
  --help               도움말

예:
  npm run pilot:report -- --code TEST01 --days 14 --out pilot-report.md
`);
}

if (hasFlag('help')) {
  usage();
  process.exit(0);
}

const projectId =
  argValue('project') ||
  process.env.GCLOUD_PROJECT ||
  process.env.GOOGLE_CLOUD_PROJECT ||
  'teaching-lab-wbmaker2';
const databaseId = process.env.FIRESTORE_DATABASE_ID || 'factcheck';
const days = Math.max(1, Math.min(60, Number(argValue('days', '14')) || 14));
const classroomIdArg = argValue('classroom');
const classCode = argValue('code')?.trim().toUpperCase();
const json = hasFlag('json');
const outPath = argValue('out');
const emulator = Boolean(process.env.FIRESTORE_EMULATOR_HOST);

if (!classroomIdArg && !classCode) {
  console.error('학급 코드(--code) 또는 학급 ID(--classroom)를 지정해 주세요.\n');
  usage();
  process.exit(1);
}

async function main(): Promise<void> {
  const app = initializeApp(
    emulator ? { projectId } : { credential: applicationDefault(), projectId },
  );
  const db = getFirestore(app, databaseId);

  let classroomId = classroomIdArg ?? '';
  let classroomName: string | null = null;

  if (!classroomId && classCode) {
    const snap = await db
      .collection('fcClassrooms')
      .where('code', '==', classCode)
      .limit(1)
      .get();
    if (snap.empty) throw new Error(`학급 코드 ${classCode}를 찾지 못했어요.`);
    classroomId = snap.docs[0].id;
  }

  const classroomSnap = await db.doc(`fcClassrooms/${classroomId}`).get();
  if (classroomSnap.exists) {
    classroomName = String(classroomSnap.data()?.name ?? '') || null;
  }

  const end = new Date();
  const start = new Date(end.getTime() - days * 24 * 60 * 60 * 1000);

  const [sessionSnap, caseSnap, aiSnap, errorSnap] = await Promise.all([
    db
      .collection('fcCaseSessions')
      .where('startedAt', '>=', Timestamp.fromDate(start))
      .limit(5000)
      .get(),
    db.collection('fcCases').where('classroomId', '==', classroomId).limit(100).get(),
    db
      .collection('fcAiEvents')
      .where('createdAt', '>=', Timestamp.fromDate(start))
      .limit(5000)
      .get(),
    db
      .collection('fcClientErrors')
      .where('createdAt', '>=', Timestamp.fromDate(start))
      .limit(5000)
      .get(),
  ]);

  const caseTitles: Record<string, string> = {};
  for (const doc of caseSnap.docs) {
    const title = doc.data().title;
    if (typeof title === 'string') caseTitles[doc.id] = title;
  }

  const sessions: PilotSessionInput[] = sessionSnap.docs
    .filter((doc) => doc.data().classroomId === classroomId)
    .map((doc) => {
      const data = doc.data();
      const report = (data.report ?? {}) as { caseNumber?: unknown };
      return {
        caseId: String(data.caseId ?? ''),
        caseNumber: typeof report.caseNumber === 'string' ? report.caseNumber : null,
        caseTitle: caseTitles[String(data.caseId ?? '')] ?? null,
        status: data.status === 'report' ? 'report' : 'investigating',
        startedAt: toDate(data.startedAt),
        submittedAt: toDate(data.submittedAt),
        scores: (data.scores ?? null) as PilotSessionInput['scores'],
        hintsUsed: Number(data.hintsUsed ?? 0),
        evaluation: (data.evaluation ?? null) as PilotSessionInput['evaluation'],
      };
    });

  const ai: PilotAiSummary = { total: 0, success: 0, fallback: 0, error: 0, fallbackRate: null };
  for (const doc of aiSnap.docs) {
    const data = doc.data();
    if (data.classroomId !== classroomId) continue;
    const outcome = data.outcome as unknown;
    if (outcome !== 'success' && outcome !== 'fallback' && outcome !== 'error') continue;
    ai.total += 1;
    if (outcome === 'success') ai.success += 1;
    else if (outcome === 'fallback') ai.fallback += 1;
    else ai.error += 1;
  }
  ai.fallbackRate =
    ai.total > 0 ? round1(((ai.fallback + ai.error) / ai.total) * 100) : null;

  const groupedErrors = new Map<string, { fingerprint: string; count: number; route: string; message: string }>();
  let clientErrorTotal = 0;
  for (const doc of errorSnap.docs) {
    const data = doc.data();
    if (data.classroomId !== classroomId) continue;
    clientErrorTotal += 1;
    const fingerprint = typeof data.fingerprint === 'string' ? data.fingerprint : doc.id;
    const route = typeof data.route === 'string' ? data.route : '';
    const message = typeof data.message === 'string' ? data.message : '';
    const row = groupedErrors.get(fingerprint) ?? { fingerprint, count: 0, route, message };
    row.count += 1;
    groupedErrors.set(fingerprint, row);
  }
  const clientErrors: PilotClientErrorSummary = {
    total: clientErrorTotal,
    top: [...groupedErrors.values()].sort((a, b) => b.count - a.count).slice(0, 5),
  };

  const report = summarizePilotSessions(sessions, {
    classroomId,
    classroomName,
    periodStart: start,
    periodEnd: end,
    days,
    ai,
    clientErrors,
    caseTitles,
  });

  const content = json ? JSON.stringify(report, null, 2) : formatPilotMarkdown(report);
  if (outPath) {
    const absolute = resolve(outPath);
    await mkdir(dirname(absolute), { recursive: true });
    await writeFile(absolute, `${content}\n`, 'utf8');
    console.log(`파일럿 리포트를 저장했어요: ${absolute}`);
  } else {
    console.log(content);
  }
}

main().catch((error) => {
  console.error('파일럿 리포트를 만들지 못했어요.');
  console.error(error instanceof Error ? error.message : error);
  console.error('운영 프로젝트라면 `gcloud auth application-default login` 후 다시 실행해 주세요.');
  process.exit(1);
});
