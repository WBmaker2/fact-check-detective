import type { CaseSession, FactCase } from '../../shared/contracts/case';
import { quoteFoundStats, sessionDurationMinutes } from '../../shared/pilotReport';
import type { CsvColumn } from './csv';
import { timeLabel, toDate } from './profile';

export interface PilotCsvRow {
  student: string;
  caseNumber: string;
  caseTitle: string;
  status: string;
  startedAt: string;
  submittedAt: string;
  durationMinutes: number | '';
  rank: string;
  total: number | '';
  recall: number | '';
  precision: number | '';
  evidence: number | '';
  classification: number | '';
  reasoning: number | '';
  quoteFoundRate: number | '';
  quoteFoundCount: number;
  quoteFoundTotal: number;
  caught: number;
  missed: number;
  falseAlarms: number;
  hints: number;
}

/** 교사 CSV 한 줄. 파일럿 분석에 필요한 점수·소요 시간·quoteFound를 함께 담는다. */
export function pilotCsvRow(
  session: CaseSession,
  factCase?: Pick<FactCase, 'caseNumber' | 'title'>,
): PilotCsvRow {
  const duration = sessionDurationMinutes(toDate(session.startedAt), toDate(session.submittedAt));
  const quoteFound = quoteFoundStats(session.evaluation?.flags);
  return {
    student: session.studentLabel,
    caseNumber: factCase?.caseNumber ?? session.report?.caseNumber ?? '',
    caseTitle: factCase?.title ?? '',
    status: session.status === 'report' ? '제출 완료' : '수사 중',
    startedAt: timeLabel(session.startedAt),
    submittedAt: timeLabel(session.submittedAt),
    durationMinutes: duration ?? '',
    rank: session.report?.rank ?? session.scores?.rank ?? '',
    total: session.scores?.total ?? '',
    recall: session.scores?.recall ?? '',
    precision: session.scores?.precision ?? '',
    evidence: session.scores?.evidence ?? '',
    classification: session.scores?.classification ?? '',
    reasoning: session.scores?.reasoning ?? '',
    quoteFoundRate: quoteFound.rate ?? '',
    quoteFoundCount: quoteFound.found,
    quoteFoundTotal: quoteFound.total,
    caught: session.report?.caught.length ?? 0,
    missed: session.report?.missed.length ?? 0,
    falseAlarms: session.report?.falseAlarms.length ?? 0,
    hints: session.hintsUsed,
  };
}

export const PILOT_CSV_COLUMNS: CsvColumn<PilotCsvRow>[] = [
  { key: 'student', label: '별명' },
  { key: 'caseNumber', label: '사건 번호' },
  { key: 'caseTitle', label: '사건 제목' },
  { key: 'status', label: '상태' },
  { key: 'startedAt', label: '시작 시각' },
  { key: 'submittedAt', label: '제출 시각' },
  { key: 'durationMinutes', label: '소요 시간(분)' },
  { key: 'rank', label: '등급' },
  { key: 'total', label: '총점' },
  { key: 'recall', label: 'recall(%)' },
  { key: 'precision', label: 'precision(%)' },
  { key: 'evidence', label: 'evidence(%)' },
  { key: 'classification', label: 'classification(%)' },
  { key: 'reasoning', label: 'reasoning(%)' },
  { key: 'quoteFoundRate', label: 'quoteFound(%)' },
  { key: 'quoteFoundCount', label: '인용 확인 수' },
  { key: 'quoteFoundTotal', label: '인용 전체 수' },
  { key: 'caught', label: '잡은 오류' },
  { key: 'missed', label: '놓친 오류' },
  { key: 'falseAlarms', label: '헛짚은 주장' },
  { key: 'hints', label: '힌트 사용' },
];
