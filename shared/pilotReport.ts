import type { CaseScores } from './contracts/case';

export interface PilotFlagLike {
  quoteFound?: boolean;
}

export interface PilotSessionInput {
  caseId: string;
  caseNumber?: string | null;
  caseTitle?: string | null;
  status: string;
  startedAt: Date | null;
  submittedAt: Date | null;
  scores?: Partial<CaseScores> | null;
  hintsUsed?: number;
  evaluation?: { flags?: PilotFlagLike[] } | null;
}

export interface PilotAiSummary {
  total: number;
  success: number;
  fallback: number;
  error: number;
  fallbackRate: number | null;
}

export interface PilotClientErrorRow {
  fingerprint: string;
  count: number;
  route?: string;
  message?: string;
}

export interface PilotClientErrorSummary {
  total: number;
  top: PilotClientErrorRow[];
}

export interface PilotAverages {
  total: number | null;
  recall: number | null;
  precision: number | null;
  evidence: number | null;
  classification: number | null;
  reasoning: number | null;
}

export interface PilotQuoteFound {
  found: number;
  total: number;
  rate: number | null;
}

export interface PilotSessionSummary {
  started: number;
  completed: number;
  completionRate: number;
  submitted: number;
  averageDurationMinutes: number | null;
  averages: PilotAverages;
  hints: { total: number; averagePerCompleted: number | null };
  quoteFound: PilotQuoteFound;
}

export interface PilotCaseSummary extends PilotSessionSummary {
  caseId: string;
  caseNumber: string;
  title: string;
}

export interface PilotDaySummary {
  date: string;
  started: number;
  completed: number;
  averageDurationMinutes: number | null;
  quoteFoundRate: number | null;
}

export type PilotCriterionStatus = 'pass' | 'fail' | 'manual';

export interface PilotCriterion {
  key: string;
  label: string;
  target: string;
  actual: string;
  status: PilotCriterionStatus;
  note?: string;
}

export interface PilotReport {
  generatedAt: string;
  classroomId: string | null;
  classroomName: string | null;
  period: { start: string | null; end: string | null; days: number };
  sessions: PilotSessionSummary;
  perCase: PilotCaseSummary[];
  perDay: PilotDaySummary[];
  ai: PilotAiSummary;
  clientErrors: PilotClientErrorSummary;
  criteria: PilotCriterion[];
}

export interface PilotSummaryOptions {
  classroomId?: string | null;
  classroomName?: string | null;
  periodStart?: Date | null;
  periodEnd?: Date | null;
  days?: number;
  ai?: PilotAiSummary | null;
  clientErrors?: PilotClientErrorSummary | null;
  caseTitles?: Record<string, string>;
  generatedAt?: Date;
}

const EMPTY_AI: PilotAiSummary = {
  total: 0,
  success: 0,
  fallback: 0,
  error: 0,
  fallbackRate: null,
};

const EMPTY_CLIENT_ERRORS: PilotClientErrorSummary = { total: 0, top: [] };

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function average(values: number[], digits = 1): number | null {
  if (values.length === 0) return null;
  const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
  return digits === 0 ? Math.round(mean) : round1(mean);
}

function percentage(numerator: number, denominator: number): number | null {
  if (denominator <= 0) return null;
  return round1((numerator / denominator) * 100);
}

function numberValue(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

export function kstDate(value: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Seoul',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(value);
}

export function formatKstDateTime(value: Date): string {
  return new Intl.DateTimeFormat('ko-KR', {
    timeZone: 'Asia/Seoul',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(value);
}

export function quoteFoundStats(flags: PilotFlagLike[] | null | undefined): PilotQuoteFound {
  const list = Array.isArray(flags) ? flags : [];
  const found = list.filter((flag) => flag.quoteFound === true).length;
  return { found, total: list.length, rate: percentage(found, list.length) };
}

export function sessionDurationMinutes(
  startedAt: Date | null | undefined,
  submittedAt: Date | null | undefined,
): number | null {
  if (!startedAt || !submittedAt) return null;
  const diff = submittedAt.getTime() - startedAt.getTime();
  if (diff < 0) return null;
  return round1(diff / 60_000);
}

function buildSessionSummary(sessions: PilotSessionInput[]): PilotSessionSummary {
  const completed = sessions.filter((session) => session.status === 'report');
  const durations = completed
    .map((session) => sessionDurationMinutes(session.startedAt, session.submittedAt))
    .filter((value): value is number => value !== null);
  const hints = completed.map((session) => Number(session.hintsUsed ?? 0)).filter((value) => Number.isFinite(value));
  const quoteFound = quoteFoundStats(
    completed.flatMap((session) => session.evaluation?.flags ?? []),
  );

  const totals: number[] = [];
  const recalls: number[] = [];
  const precisions: number[] = [];
  const evidences: number[] = [];
  const classifications: number[] = [];
  const reasonings: number[] = [];
  for (const session of completed) {
    const scores = session.scores ?? {};
    const total = numberValue(scores.total);
    const recall = numberValue(scores.recall);
    const precision = numberValue(scores.precision);
    const evidence = numberValue(scores.evidence);
    const classification = numberValue(scores.classification);
    const reasoning = numberValue(scores.reasoning);
    if (total !== null) totals.push(total);
    if (recall !== null) recalls.push(recall);
    if (precision !== null) precisions.push(precision);
    if (evidence !== null) evidences.push(evidence);
    if (classification !== null) classifications.push(classification);
    if (reasoning !== null) reasonings.push(reasoning);
  }

  return {
    started: sessions.length,
    completed: completed.length,
    completionRate: percentage(completed.length, sessions.length) ?? 0,
    submitted: completed.length,
    averageDurationMinutes: average(durations),
    averages: {
      total: average(totals),
      recall: average(recalls),
      precision: average(precisions),
      evidence: average(evidences),
      classification: average(classifications),
      reasoning: average(reasonings),
    },
    hints: {
      total: hints.reduce((sum, value) => sum + value, 0),
      averagePerCompleted: average(hints),
    },
    quoteFound,
  };
}

function buildPerCase(
  sessions: PilotSessionInput[],
  caseTitles: Record<string, string>,
): PilotCaseSummary[] {
  const groups = new Map<string, PilotSessionInput[]>();
  for (const session of sessions) {
    const key = session.caseId || 'unknown';
    const group = groups.get(key) ?? [];
    group.push(session);
    groups.set(key, group);
  }

  return [...groups.entries()]
    .map(([caseId, group]) => {
      const numbered = group.find((session) => session.caseNumber?.trim());
      const titled = group.find((session) => session.caseTitle?.trim());
      const summary = buildSessionSummary(group);
      return {
        ...summary,
        caseId,
        caseNumber: numbered?.caseNumber?.trim() || caseId,
        title: caseTitles[caseId] || titled?.caseTitle?.trim() || caseId,
      };
    })
    .sort((a, b) => a.caseNumber.localeCompare(b.caseNumber, 'ko'));
}

function buildPerDay(sessions: PilotSessionInput[]): PilotDaySummary[] {
  const groups = new Map<string, PilotSessionInput[]>();
  for (const session of sessions) {
    if (!session.startedAt) continue;
    const date = kstDate(session.startedAt);
    const group = groups.get(date) ?? [];
    group.push(session);
    groups.set(date, group);
  }

  return [...groups.entries()]
    .map(([date, group]) => {
      const summary = buildSessionSummary(group);
      return {
        date,
        started: summary.started,
        completed: summary.completed,
        averageDurationMinutes: summary.averageDurationMinutes,
        quoteFoundRate: summary.quoteFound.rate,
      };
    })
    .sort((a, b) => a.date.localeCompare(b.date));
}

function percentText(value: number | null): string {
  return value === null ? '데이터 없음' : `${value}%`;
}

function minutesText(value: number | null): string {
  return value === null ? '데이터 없음' : `${value}분`;
}

function criterion(
  key: string,
  label: string,
  target: string,
  actual: string,
  status: PilotCriterionStatus,
  note?: string,
): PilotCriterion {
  return { key, label, target, actual, status, ...(note ? { note } : {}) };
}

function buildCriteria(
  sessions: PilotSessionSummary,
  ai: PilotAiSummary,
): PilotCriterion[] {
  const criteria: PilotCriterion[] = [];
  const completion = sessions.started > 0 ? sessions.completionRate : null;
  criteria.push(
    criterion(
      'completion',
      '사건 완료율',
      '80% 이상',
      percentText(completion),
      completion === null ? 'manual' : completion >= 80 ? 'pass' : 'fail',
      completion === null ? '아직 시작한 수사 기록이 없어요.' : undefined,
    ),
  );

  const recall = sessions.averages.recall;
  criteria.push(
    criterion(
      'recall',
      '평균 recall',
      '60% 이상',
      percentText(recall),
      recall === null ? 'manual' : recall >= 60 ? 'pass' : 'fail',
      recall === null ? '제출된 점수가 없어요.' : undefined,
    ),
  );

  const precision = sessions.averages.precision;
  criteria.push(
    criterion(
      'precision',
      '평균 precision',
      '70% 이상',
      percentText(precision),
      precision === null ? 'manual' : precision >= 70 ? 'pass' : 'fail',
      precision === null ? '제출된 점수가 없어요.' : undefined,
    ),
  );

  const quoteFound = sessions.quoteFound.rate;
  criteria.push(
    criterion(
      'quoteFound',
      '자료 인용 확인(quoteFound)',
      '80% 이상',
      quoteFound === null ? '데이터 없음' : `${quoteFound}% (${sessions.quoteFound.found}/${sessions.quoteFound.total})`,
      quoteFound === null ? 'manual' : quoteFound >= 80 ? 'pass' : 'fail',
      quoteFound === null ? '평가된 인용문이 없어요.' : undefined,
    ),
  );

  const duration = sessions.averageDurationMinutes;
  criteria.push(
    criterion(
      'duration',
      '평균 소요 시간',
      '40분 이내',
      minutesText(duration),
      duration === null ? 'manual' : duration <= 40 ? 'pass' : 'fail',
      duration === null ? '시작·제출 시각이 있는 기록이 없어요.' : undefined,
    ),
  );

  const fallbackRate = ai.total > 0 ? ai.fallbackRate : null;
  criteria.push(
    criterion(
      'aiFallback',
      'AI 폴백·오류율',
      '10% 미만',
      percentText(fallbackRate),
      fallbackRate === null ? 'manual' : fallbackRate < 10 ? 'pass' : 'fail',
      fallbackRate === null ? 'AI 이벤트 기록이 없어요.' : undefined,
    ),
  );

  criteria.push(
    criterion(
      'techBlock',
      '수업 중 기술 차단',
      '5% 미만',
      '수동 확인',
      'manual',
      '교사 관찰 기록에서 입장·제출 실패 학생 수를 확인하세요.',
    ),
    criterion(
      'safety',
      '치명 안전 사고',
      '0건',
      '수동 확인',
      'manual',
      '교사 신고·품질 검수 기록을 확인하세요.',
    ),
    criterion(
      'teacherReuse',
      '교사 재사용 의향',
      '60% 이상',
      '수동 확인',
      'manual',
      '교사 인터뷰·설문 결과를 확인하세요.',
    ),
  );
  return criteria;
}

export function summarizePilotSessions(
  sessions: PilotSessionInput[],
  options: PilotSummaryOptions = {},
): PilotReport {
  const summary = buildSessionSummary(sessions);
  const ai = options.ai ?? EMPTY_AI;
  const clientErrors = options.clientErrors ?? EMPTY_CLIENT_ERRORS;
  const caseTitles = options.caseTitles ?? {};
  const generatedAt = options.generatedAt ?? new Date();
  const periodStart = options.periodStart ?? null;
  const periodEnd = options.periodEnd ?? null;

  return {
    generatedAt: generatedAt.toISOString(),
    classroomId: options.classroomId ?? null,
    classroomName: options.classroomName ?? null,
    period: {
      start: periodStart ? kstDate(periodStart) : null,
      end: periodEnd ? kstDate(periodEnd) : null,
      days: options.days ?? 0,
    },
    sessions: summary,
    perCase: buildPerCase(sessions, caseTitles),
    perDay: buildPerDay(sessions),
    ai,
    clientErrors,
    criteria: buildCriteria(summary, ai),
  };
}

function statusLabel(status: PilotCriterionStatus): string {
  if (status === 'pass') return '통과';
  if (status === 'fail') return '미달';
  return '수동 확인';
}

export function formatPilotMarkdown(report: PilotReport): string {
  const lines: string[] = [];
  const sessions = report.sessions;
  const period = report.period;
  lines.push('# 팩트체크 수사대 파일럿 리포트');
  lines.push('');
  lines.push(`- 생성: ${formatKstDateTime(new Date(report.generatedAt))} KST`);
  lines.push(`- 학급: ${report.classroomName ?? '이름 없음'}${report.classroomId ? ` (${report.classroomId})` : ''}`);
  lines.push(`- 기간: ${period.start ?? '?'} ~ ${period.end ?? '?'} (${period.days}일)`);
  lines.push(`- 시작/완료: ${sessions.started} / ${sessions.completed}명 (완료율 ${percentText(sessions.completionRate)})`);
  lines.push(`- 평균 소요 시간: ${minutesText(sessions.averageDurationMinutes)}`);
  lines.push(`- 제출 기록: ${sessions.submitted}건`);
  lines.push('');
  lines.push('## 성공 기준');
  lines.push('');
  lines.push('| 기준 | 목표 | 결과 | 판정 | 비고 |');
  lines.push('|---|---|---|---|---|');
  for (const item of report.criteria) {
    lines.push(
      `| ${item.label} | ${item.target} | ${item.actual} | ${statusLabel(item.status)} | ${item.note ?? ''} |`,
    );
  }
  lines.push('');
  lines.push('## 점수 평균');
  lines.push('');
  lines.push('| 총점 | recall | precision | evidence | classification | reasoning |');
  lines.push('|---|---|---|---|---|---|');
  lines.push(
    `| ${sessions.averages.total ?? '-'} | ${percentText(sessions.averages.recall)} | ${percentText(sessions.averages.precision)} | ${percentText(sessions.averages.evidence)} | ${percentText(sessions.averages.classification)} | ${percentText(sessions.averages.reasoning)} |`,
  );
  lines.push('');
  lines.push(
    `- quoteFound: ${sessions.quoteFound.found}/${sessions.quoteFound.total} (${percentText(sessions.quoteFound.rate)})`,
  );
  lines.push(
    `- 힌트: 총 ${sessions.hints.total}회 · 완료 학생 평균 ${sessions.hints.averagePerCompleted ?? '-'}회`,
  );
  lines.push('');

  lines.push('## 사건별');
  lines.push('');
  lines.push('| 사건 | 시작 | 완료 | 완료율 | 평균 시간 | recall | precision | quoteFound |');
  lines.push('|---|---|---|---|---|---|---|---|');
  for (const item of report.perCase) {
    lines.push(
      `| ${item.caseNumber} ${item.title} | ${item.started} | ${item.completed} | ${percentText(item.completionRate)} | ${minutesText(item.averageDurationMinutes)} | ${percentText(item.averages.recall)} | ${percentText(item.averages.precision)} | ${percentText(item.quoteFound.rate)} |`,
    );
  }
  if (report.perCase.length === 0) lines.push('| 기록 없음 | - | - | - | - | - | - | - |');
  lines.push('');

  lines.push('## 날짜별');
  lines.push('');
  lines.push('| 날짜 | 시작 | 완료 | 평균 시간 | quoteFound |');
  lines.push('|---|---|---|---|---|');
  for (const item of report.perDay) {
    lines.push(
      `| ${item.date} | ${item.started} | ${item.completed} | ${minutesText(item.averageDurationMinutes)} | ${percentText(item.quoteFoundRate)} |`,
    );
  }
  if (report.perDay.length === 0) lines.push('| 기록 없음 | - | - | - | - |');
  lines.push('');

  lines.push('## AI·화면 오류');
  lines.push('');
  lines.push(
    `- AI 호출 ${report.ai.total}건 · 성공 ${report.ai.success} · 폴백 ${report.ai.fallback} · 오류 ${report.ai.error} · 폴백률 ${percentText(report.ai.fallbackRate)}`,
  );
  lines.push(`- 화면 오류 ${report.clientErrors.total}건`);
  for (const item of report.clientErrors.top) {
    lines.push(`  - ${item.fingerprint} · ${item.count}건 · ${item.route || '경로 없음'}`);
  }
  lines.push('');
  lines.push('## 결정 게이트');
  lines.push('');
  lines.push('- [ ] 운영 유지 가능: must 수정만 하고 정식 운영');
  lines.push('- [ ] 조건부 운영: 특정 기능을 보완한 뒤 운영');
  lines.push('- [ ] 추가 파일럿 필요: 수업 흐름·난이도·기술 안정성 중 하나가 기준 미달');
  lines.push('');
  lines.push('> 이 리포트는 자동 집계입니다. 기술 차단·안전 사고·교사 재사용 의향은 수동 확인이 필요합니다.');
  return lines.join('\n');
}
