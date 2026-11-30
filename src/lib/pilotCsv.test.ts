import { describe, expect, it } from 'vitest';
import { toCsv } from './csv';
import { PILOT_CSV_COLUMNS, pilotCsvRow } from './pilotCsv';
import type { CaseSession } from '../../shared/contracts/case';

function session(): CaseSession {
  return {
    id: 'session-1',
    caseId: 'case-1',
    classroomId: 'class-1',
    studentUid: 'student-1',
    studentLabel: '수사관1',
    status: 'report',
    startedAt: new Date('2026-12-01T00:00:00Z'),
    submittedAt: new Date('2026-12-01T00:35:00Z'),
    flags: [],
    hintsUsed: 2,
    evaluation: {
      flags: [
        {
          claimId: 'claim-1',
          isFalse: true,
          errorTypeCorrect: true,
          quoteFound: true,
          relevance: 90,
          evidenceScore: 100,
          sourceCorrect: true,
          verdictScore: 80,
          strengths: [],
          improvements: [],
        },
      ],
      missedClaimIds: [],
      falsePositiveClaimIds: [],
      coachNote: '',
      engine: 'rules',
    },
    scores: {
      recall: 80,
      precision: 90,
      evidence: 85,
      classification: 70,
      reasoning: 75,
      total: 82,
      rank: '명탐정',
    },
    report: {
      caseNumber: 'CASE #001',
      rank: '명탐정',
      total: 82,
      caught: [
        {
          claimId: 'claim-1',
          claim: '주장',
          errorType: 'factual_error',
          answerErrorType: 'factual_error',
          studentVerdict: '판정',
          sourceQuote: '인용',
          explanation: '설명',
          evidenceScore: 100,
        },
      ],
      missed: [],
      falseAlarms: [],
      nextCase: null,
      coachNote: '',
    },
    promptVersion: 'v1',
  };
}

describe('파일럿 CSV', () => {
  it('점수·소요 시간·quoteFound를 한 줄에 담는다', () => {
    const row = pilotCsvRow(session(), { caseNumber: 'CASE #001', title: '도서관 대출 규칙' });
    expect(row).toMatchObject({
      student: '수사관1',
      caseNumber: 'CASE #001',
      caseTitle: '도서관 대출 규칙',
      status: '제출 완료',
      durationMinutes: 35,
      rank: '명탐정',
      total: 82,
      recall: 80,
      precision: 90,
      evidence: 85,
      classification: 70,
      reasoning: 75,
      quoteFoundRate: 100,
      quoteFoundCount: 1,
      quoteFoundTotal: 1,
      caught: 1,
      missed: 0,
      falseAlarms: 0,
      hints: 2,
    });
  });

  it('CSV 헤더에 파일럿 지표가 들어간다', () => {
    const csv = toCsv([pilotCsvRow(session())], PILOT_CSV_COLUMNS);
    expect(csv).toContain('quoteFound(%)');
    expect(csv).toContain('recall(%)');
    expect(csv).toContain('소요 시간(분)');
    expect(csv).toContain('35');
  });

  it('수사 중 기록은 빈 점수로 내보낸다', () => {
    const row = pilotCsvRow({
      ...session(),
      status: 'investigating',
      submittedAt: null,
      scores: undefined,
      report: undefined,
      evaluation: undefined,
    });
    expect(row.status).toBe('수사 중');
    expect(row.durationMinutes).toBe('');
    expect(row.recall).toBe('');
    expect(row.quoteFoundRate).toBe('');
  });
});
