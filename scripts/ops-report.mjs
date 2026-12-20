#!/usr/bin/env node
/**
 * 운영자용 일일 리포트 CLI.
 * `fcOpsDaily` 문서를 읽어 최근 며칠의 수업·AI·오류·토큰 사용량을 보여 준다.
 *
 * 사용:
 *   gcloud auth application-default login
 *   npm run ops:report -- --project teaching-lab-wbmaker2 --days 7
 */
import { applicationDefault, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

const args = process.argv.slice(2);
function argValue(name, fallback) {
  const prefix = `--${name}=`;
  const inline = args.find((item) => item.startsWith(prefix));
  if (inline) return inline.slice(prefix.length);
  const index = args.indexOf(`--${name}`);
  return index >= 0 && args[index + 1] ? args[index + 1] : fallback;
}

const projectId =
  argValue('project') ||
  process.env.GCLOUD_PROJECT ||
  process.env.GOOGLE_CLOUD_PROJECT ||
  'teaching-lab-wbmaker2';
const days = Math.max(1, Math.min(31, Number(argValue('days', '7')) || 7));
const databaseId = process.env.FIRESTORE_DATABASE_ID || 'factcheck';
const json = args.includes('--json');

function percent(value) {
  return typeof value === 'number' ? `${value}%` : '-';
}

function number(value, digits = 0) {
  return typeof value === 'number' ? value.toFixed(digits) : '-';
}

try {
  const app = initializeApp({ credential: applicationDefault(), projectId });
  const db = getFirestore(app, databaseId);
  const [snap, weeklySnap] = await Promise.all([
    db.collection('fcOpsDaily').orderBy('date', 'desc').limit(days).get(),
    db.collection('fcOpsWeekly').orderBy('weekStart', 'desc').limit(Math.min(4, days)).get(),
  ]);

  if (snap.empty) {
    console.log(`운영 리포트가 아직 없어요. (${projectId}, ${databaseId})`);
    console.log('fcdOpsDaily 함수가 매일 04:10(KST)에 실행되는지 확인하세요.');
    process.exit(0);
  }

  const rows = snap.docs.map((doc) => doc.data());
  const weeks = weeklySnap.docs.map((doc) => doc.data());
  if (json) {
    console.log(JSON.stringify({ daily: rows, weekly: weeks }, null, 2));
    process.exit(0);
  }

  console.log(`팩트체크 수사대 운영 리포트 · ${projectId} · 최근 ${rows.length}일`);
  for (const row of rows) {
    const sessions = row.sessions ?? {};
    const ai = row.ai ?? {};
    const errors = row.clientErrors ?? {};
    const usage = row.usage ?? {};
    const cleanup = row.cleanup ?? {};
    console.log('');
    console.log(`■ ${row.date ?? '날짜 없음'}`);
    console.log(
      `  수업: 시작 ${sessions.started ?? 0} / 완료 ${sessions.completed ?? 0} (${percent(sessions.completionRate)}) · 제출 ${sessions.submitted ?? 0} · 평균 ${number(sessions.averageDurationMinutes, 1)}분`,
    );
    console.log(
      `  점수: 총점 ${number(sessions.averages?.total)} · recall ${percent(sessions.averages?.recall)} · precision ${percent(sessions.averages?.precision)} · evidence ${percent(sessions.averages?.evidence)}`,
    );
    console.log(
      `  AI: 호출 ${ai.total ?? 0} · 성공 ${ai.success ?? 0} · 폴백 ${ai.fallback ?? 0} · 오류 ${ai.error ?? 0} · 폴백률 ${percent(ai.fallbackRate)}`,
    );
    console.log(`  화면 오류: ${errors.total ?? 0}건`);
    for (const item of errors.top ?? []) {
      console.log(`    - ${item.fingerprint} · ${item.count}건 · ${item.route || '경로 없음'}`);
    }
    if ((errors.p3 ?? []).length > 0) {
      console.log(`  P3 fingerprint: ${errors.p3.length}개 (하루 50건 초과)`);
      for (const item of errors.p3) {
        console.log(`    ! ${item.fingerprint} · ${item.count}건 · ${item.route || '경로 없음'}`);
      }
    }
    console.log(
      `  AI(BYOK): 호출 ${usage.calls ?? ai.total ?? 0} · 입력 토큰 ${usage.promptTokens ?? 0} · 출력 토큰 ${usage.completionTokens ?? 0} · 폴백률 ${percent(ai.fallbackRate)}`,
    );
    console.log(
      `  정리: ${cleanup.lastRunAt ?? '기록 없음'}${cleanup.stale ? ' · 36시간 초과' : ''}`,
    );
  }

  if (weeks.length > 0) {
    console.log('');
    console.log('■ 주간 요약');
    for (const week of weeks) {
      const sessions = week.sessions ?? {};
      const ai = week.ai ?? {};
      const errors = week.clientErrors ?? {};
      console.log(
        `  ${week.weekStart ?? '?'} ~ ${week.weekEnd ?? '?'} · 시작 ${sessions.started ?? 0} / 완료 ${sessions.completed ?? 0} (${percent(sessions.completionRate)}) · AI 폴백률 ${percent(ai.fallbackRate)} · 화면 오류 ${errors.total ?? 0}건 · 토큰 ${usage.promptTokens ?? 0}+${usage.completionTokens ?? 0}`,
      );
      if ((errors.p3 ?? []).length > 0) {
        console.log(`    P3 fingerprint ${errors.p3.length}개: ${errors.p3.map((item) => item.fingerprint).join(', ')}`);
      }
    }
  }
} catch (error) {
  console.error('운영 리포트를 읽지 못했어요.');
  console.error(error instanceof Error ? error.message : error);
  console.error('gcloud auth application-default login 후 다시 실행해 주세요.');
  process.exit(1);
}
