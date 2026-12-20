import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';

process.env.FIRESTORE_EMULATOR_HOST ||= '127.0.0.1:8080';
process.env.FIREBASE_AUTH_EMULATOR_HOST ||= '127.0.0.1:9099';

const projectId = process.env.GCLOUD_PROJECT || 'teaching-lab-wbmaker2-dev';
if (getApps().length === 0) initializeApp({ projectId });

const db = getFirestore(getApps()[0], 'factcheck');

const here = dirname(fileURLToPath(import.meta.url));
const raw = JSON.parse(readFileSync(join(here, '..', 'shared', 'defaultCases.json'), 'utf8'));

const TEACHER_UID = 'dev-teacher';
export const E2E_TEACHER_KEY = 'AIzaSyE2E-Teacher-Key-1234567890';
const CLASSROOM_ID = 'demo-class';
const CLASS_CODE = 'TEST01';

function geminiKeyHash(apiKey) {
  return createHash('sha256')
    .update(`fact-check-detective:gemini-teacher-key:v1:${apiKey.trim()}`)
    .digest('hex');
}

async function main() {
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
      teacherEmail: null,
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
      email: null,
      displayName: '테스트 선생님',
      label: '테스트 선생님',
      classroomId: CLASSROOM_ID,
      classroomName: '테스트 수사대',
      active: true,
      updatedAt: FieldValue.serverTimestamp(),
    },
    { merge: true },
  );
  batch.set(
    db.doc(`fcTeacherKeyLinks/${geminiKeyHash(E2E_TEACHER_KEY)}`),
    {
      uid: TEACHER_UID,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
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
  console.log(`교사 Gemini 키: ${E2E_TEACHER_KEY}`);
  console.log(`사건: ${raw.cases.length}개`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
