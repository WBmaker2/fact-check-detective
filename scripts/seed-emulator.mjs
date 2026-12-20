import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { getAuth } from 'firebase-admin/auth';

process.env.FIRESTORE_EMULATOR_HOST ||= '127.0.0.1:8080';
process.env.FIREBASE_AUTH_EMULATOR_HOST ||= '127.0.0.1:9099';

const projectId = process.env.GCLOUD_PROJECT || 'teaching-lab-wbmaker2-dev';
if (getApps().length === 0) initializeApp({ projectId });

const db = getFirestore(getApps()[0], 'factcheck');
const legacyDb = getFirestore(getApps()[0]);
const auth = getAuth();

const here = dirname(fileURLToPath(import.meta.url));
const raw = JSON.parse(readFileSync(join(here, '..', 'shared', 'defaultCases.json'), 'utf8'));

const TEACHER_UID = 'dev-teacher';
const TEACHER_EMAIL = 'teacher@example.com';
const TEACHER_PASSWORD = 'factcheck1234';
const ADMIN_UID = 'dev-admin';
const ADMIN_EMAIL = 'admin@example.com';
const ADMIN_PASSWORD = 'factcheck1234';
const CLASSROOM_ID = 'demo-class';
const CLASS_CODE = 'TEST01';

async function ensureAuthUser(uid, email, password, displayName) {
  try {
    await auth.getUser(uid);
  } catch {
    await auth.createUser({
      uid,
      email,
      password,
      emailVerified: true,
      displayName,
    });
  }
}

async function ensureTeacherAuth() {
  await ensureAuthUser(TEACHER_UID, TEACHER_EMAIL, TEACHER_PASSWORD, '테스트 선생님');
  await ensureAuthUser(ADMIN_UID, ADMIN_EMAIL, ADMIN_PASSWORD, '테스트 관리자');
}

async function main() {
  await ensureTeacherAuth();

  const existingClassroom = await db.doc(`fcClassrooms/${CLASSROOM_ID}`).get();
  const existingCounter = Number(existingClassroom.data()?.caseCounter ?? 0);
  const members = await db.collection(`fcClassrooms/${CLASSROOM_ID}/members`).get();
  const batch = db.batch();
  batch.set(
    db.doc(`fcClassrooms/${CLASSROOM_ID}`),
    {
      name: '테스트 수사대',
      code: CLASS_CODE,
      grade: 5,
      memberCount: members.size,
      memberLimit: 40,
      status: 'active',
      teacherId: TEACHER_UID,
      teacherEmail: TEACHER_EMAIL,
      caseCounter: Math.max(existingCounter, raw.cases.length),
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    },
    { merge: true },
  );
  batch.set(
    db.doc(`fcUsers/${TEACHER_UID}`),
    {
      role: 'teacher',
      email: TEACHER_EMAIL,
      displayName: '테스트 선생님',
      label: '테스트 선생님',
      classroomId: CLASSROOM_ID,
      classroomName: '테스트 수사대',
      active: true,
      updatedAt: FieldValue.serverTimestamp(),
    },
    { merge: true },
  );
  batch.set(db.doc(`fcTeacherAllowlist/${TEACHER_EMAIL}`), { active: true, note: 'emulator seed' }, { merge: true });
  batch.set(legacyDb.doc(`teacherAllowlist/${TEACHER_EMAIL}`), { active: true, note: 'fact-check emulator seed' }, { merge: true });
  batch.set(
    db.doc(`fcUsers/${ADMIN_UID}`),
    {
      role: 'admin',
      email: ADMIN_EMAIL,
      displayName: '테스트 관리자',
      label: '테스트 관리자',
      classroomId: null,
      classroomName: null,
      active: true,
      updatedAt: FieldValue.serverTimestamp(),
    },
    { merge: true },
  );

  // 관리자 운영 화면 확인용 합성 데이터. 학생 이름·판정 원문은 넣지 않는다.
  batch.set(
    db.doc('fcOpsDaily/2026-11-29'),
    {
      date: '2026-11-29',
      sessions: {
        started: 28,
        completed: 25,
        completionRate: 89.3,
        submitted: 25,
        activeStudents: 28,
        averageDurationMinutes: 32.5,
        averages: { total: 78, recall: 72, precision: 81, evidence: 76, classification: 70, reasoning: 74 },
      },
      ai: { total: 42, success: 39, fallback: 2, error: 1, fallbackRate: 7.1, byFeature: {} },
      usage: { calls: 42, promptTokens: 82400, completionTokens: 16800, reasoningTokens: 2400 },
      clientErrors: {
        total: 58,
        top: [{ fingerprint: 'fp-upload-01', count: 52, route: '/teacher/cases/new', message: '테스트 오류' }],
        p3: [{ fingerprint: 'fp-upload-01', count: 52, route: '/teacher/cases/new', message: '테스트 오류' }],
      },
      cleanup: { lastRunAt: '2026-11-29T18:00:00.000Z', hoursSince: 10, stale: false },
      generatedAt: FieldValue.serverTimestamp(),
    },
    { merge: true },
  );
  batch.set(
    db.doc('fcOpsWeekly/2026-11-24'),
    {
      weekStart: '2026-11-24',
      weekEnd: '2026-11-30',
      days: 7,
      sessions: {
        started: 140,
        completed: 121,
        completionRate: 86.4,
        submitted: 121,
        activeStudents: 30,
        averageDurationMinutes: 33.2,
        averages: { total: 76, recall: 70, precision: 79, evidence: 75, classification: 69, reasoning: 72 },
      },
      ai: { total: 210, success: 191, fallback: 12, error: 7, fallbackRate: 9, byFeature: {} },
      usage: { calls: 210, promptTokens: 412000, completionTokens: 84000, reasoningTokens: 12000 },
      clientErrors: {
        total: 133,
        top: [{ fingerprint: 'fp-upload-01', count: 52, route: '/teacher/cases/new', message: '테스트 오류' }],
        p3: [{ fingerprint: 'fp-upload-01', count: 52, route: '/teacher/cases/new', message: '테스트 오류' }],
      },
      cleanup: { lastRunAt: '2026-11-29T18:00:00.000Z', hoursSince: 10, stale: false },
      daily: [],
      generatedAt: FieldValue.serverTimestamp(),
    },
    { merge: true },
  );
  batch.set(
    db.doc('fcOpsAlerts/ai-fallback'),
    {
      level: 'P2',
      key: 'ai-fallback',
      title: 'AI 폴백·오류가 1시간 20%를 넘었어요',
      message: '테스트 알림',
      lastSentAt: new Date(),
    },
    { merge: true },
  );

  raw.cases.forEach((item, index) => {
    const caseId = `demo-case-${index + 1}`;
    const caseRef = db.doc(`fcCases/${caseId}`);
    batch.set(
      caseRef,
      {
        ...item.case,
        id: caseId,
        classroomId: CLASSROOM_ID,
        teacherId: TEACHER_UID,
        caseNumber: `CASE #${String(index + 1).padStart(3, '0')}`,
        errorCount: item.answerKey.claims.filter((claim) => claim.isFalse).length,
        status: 'published',
        publishedAt: FieldValue.serverTimestamp(),
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true },
    );
    for (const source of item.sources) {
      batch.set(caseRef.collection('sources').doc(source.id), source, { merge: true });
    }
    batch.set(
      db.doc(`fcCaseAnswers/${caseId}`),
      {
        caseId,
        claims: item.answerKey.claims,
        hints: item.answerKey.hints,
        quality: item.quality,
        promptVersion: item.case.promptVersion,
        approvedBy: TEACHER_UID,
        approvedAt: FieldValue.serverTimestamp(),
      },
      { merge: true },
    );
  });

  await batch.commit();

  console.log('에뮬레이터 시드 완료');
  console.log(`학급 코드: ${CLASS_CODE}`);
  console.log(`교사 계정: ${TEACHER_EMAIL} / ${TEACHER_PASSWORD}`);
  console.log(`관리자 계정: ${ADMIN_EMAIL} / ${ADMIN_PASSWORD}`);
  console.log(`사건: ${raw.cases.length}개`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
