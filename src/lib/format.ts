import type {
  CaseReport,
  CaseScores,
  CaseStatus,
  Difficulty,
  GradeBand,
  Reliability,
  SourceType,
} from '../../shared/contracts/case';
import { dateLabel } from './profile';

export const GRADE_LABEL: Record<GradeBand, string> = {
  4: '4학년',
  5: '5학년',
  6: '6학년',
};

export const DIFFICULTY_LABEL: Record<Difficulty, string> = {
  trainee: '수습 수사관',
  investigator: '정식 수사관',
  ace: '특급 수사관',
};

export const CASE_STATUS_LABEL: Record<CaseStatus, string> = {
  draft: '작성 중',
  review: '검토 대기',
  published: '공개 중',
  archived: '보관',
};

export const RELIABILITY_LABEL: Record<Reliability, string> = {
  primary: '1차 자료',
  secondary: '2차 자료',
  opinion: '의견 자료',
};

export const SOURCE_TYPE_LABEL: Record<SourceType, string> = {
  notice: '공지문',
  survey: '설문',
  interview: '인터뷰',
  dataset: '통계',
  social: 'SNS',
  article: '기사',
};

export function rankTone(rank: CaseScores['rank']): string {
  if (rank === '명탐정') return 'gold';
  if (rank === '수석 수사관') return 'teal';
  if (rank === '수사관') return 'ink';
  return 'muted';
}

export function reportSummary(report: CaseReport): string {
  return `잡은 오류 ${report.caught.length}개 · 놓친 오류 ${report.missed.length}개 · 헛짚은 주장 ${report.falseAlarms.length}개`;
}

export function shortDate(value: unknown): string {
  return dateLabel(value) || '날짜 없음';
}

export function percent(value: number): string {
  return `${Math.round(value)}%`;
}

export function classLabel(grade: GradeBand, name: string): string {
  return `${GRADE_LABEL[grade]} · ${name}`;
}
