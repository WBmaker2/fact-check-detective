import { describe, expect, it } from 'vitest';
import {
  formatPilotMarkdown,
  quoteFoundStats,
  sessionDurationMinutes,
  summarizePilotSessions,
  type PilotSessionInput,
} from './pilotReport';

function session(patch: Partial<PilotSessionInput> = {}): PilotSessionInput {
  return {
    caseId: 'case-1',
    caseNumber: 'CASE #001',
    caseTitle: '도서관 대출 규칙',
    status: 'report',
    startedAt: new Date('2026-12-01T00:00:00Z'),
    submittedAt: new Date('2026-12-01T00:30:00Z'),
    scores: { total: 80, recall: 80, precision: 90, evidence: 85, classification: 70, reasoning: 75 },
    hintsUsed: 1,
    evaluation: { flags: [{ quoteFound: true }, { quoteFound: true }] },
    ...patch,
  };
}

describe('파일럿 리포트 집계', () => {
  it('완료율·소요 시간·점수·quoteFound를 계산한다', () => {
    const report = summarizePilotSessions(
      [
        session(),
        session({
          startedAt: new Date('2026-12-01T01:00:00Z'),
          submittedAt: new Date('2026-12-01T01:40:00Z'),
          scores: { total: 68, recall: 60, precision: 70, evidence: 75, classification: 80, reasoning: 70 },
          hintsUsed: 2,
          evaluation: { flags: [{ quoteFound: true }, { quoteFound: false }] },
        }),
        session({
          caseId: 'case-2',
          caseNumber: null,
          caseTitle: null,
          status: 'investigating',
          startedAt: new Date('2026-12-02T00:00:00Z'),
          submittedAt: null,
          scores: null,
          hintsUsed: 0,
          evaluation: null,
        }),
        session({
          caseId: 'case-2',
          caseNumber: 'CASE #002',
          caseTitle: '여름 축제',
          startedAt: new Date('2026-12-02T02:00:00Z'),
          submittedAt: new Date('2026-12-02T01:30:00Z'),
          scores: { total: 88, recall: 90, precision: 80, evidence: 95, classification: 90, reasoning: 85 },
          hintsUsed: 3,
          evaluation: { flags: [{ quoteFound: true }] },
        }),
      ],
      {
        classroomId: 'demo-class',
        classroomName: '테스트 학급',
        periodStart: new Date('2026-12-01T00:00:00Z'),
        periodEnd: new Date('2026-12-02T23:59:59Z'),
        days: 2,
        ai: { total: 20, success: 19, fallback: 1, error: 0, fallbackRate: 5 },
        clientErrors: { total: 2, top: [{ fingerprint: 'fp-1', count: 2, route: '/teacher' }] },
      },
    );

    expect(report.sessions.started).toBe(4);
    expect(report.sessions.completed).toBe(3);
    expect(report.sessions.completionRate).toBe(75);
    expect(report.sessions.averageDurationMinutes).toBe(35);
    expect(report.sessions.averages.recall).toBe(76.7);
    expect(report.sessions.averages.precision).toBe(80);
    expect(report.sessions.averages.evidence).toBe(85);
    expect(report.sessions.hints.total).toBe(6);
    expect(report.sessions.hints.averagePerCompleted).toBe(2);
    expect(report.sessions.quoteFound).toEqual({ found: 4, total: 5, rate: 80 });
    expect(report.perCase).toHaveLength(2);
    expect(report.perCase[0]).toMatchObject({
      caseId: 'case-1',
      started: 2,
      completed: 2,
      completionRate: 100,
      averageDurationMinutes: 35,
      quoteFound: { found: 3, total: 4, rate: 75 },
    });
    expect(report.perCase[1]).toMatchObject({
      caseId: 'case-2',
      caseNumber: 'CASE #002',
      title: '여름 축제',
      started: 2,
      completed: 1,
      completionRate: 50,
      averageDurationMinutes: null,
    });
    expect(report.perDay.map((day) => day.date)).toEqual(['2026-12-01', '2026-12-02']);
    expect(report.perDay[1].started).toBe(2);
    expect(report.perDay[1].completed).toBe(1);
    expect(report.criteria.find((item) => item.key === 'completion')?.status).toBe('fail');
    expect(report.criteria.find((item) => item.key === 'recall')?.status).toBe('pass');
    expect(report.criteria.find((item) => item.key === 'quoteFound')?.status).toBe('pass');
    expect(report.criteria.find((item) => item.key === 'duration')?.status).toBe('pass');
    expect(report.criteria.find((item) => item.key === 'aiFallback')?.status).toBe('pass');
    expect(report.criteria.find((item) => item.key === 'techBlock')?.status).toBe('manual');
  });

  it('기록이 없어도 안전하게 빈 리포트를 만든다', () => {
    const report = summarizePilotSessions([]);
    expect(report.sessions.started).toBe(0);
    expect(report.sessions.completed).toBe(0);
    expect(report.sessions.averageDurationMinutes).toBeNull();
    expect(report.sessions.averages.recall).toBeNull();
    expect(report.criteria.find((item) => item.key === 'completion')?.status).toBe('manual');
    expect(report.perCase).toHaveLength(0);
    expect(report.perDay).toHaveLength(0);
    expect(formatPilotMarkdown(report)).toContain('기록 없음');
  });

  it('Markdown에 성공 기준과 결정 게이트를 담는다', () => {
    const markdown = formatPilotMarkdown(summarizePilotSessions([session()]));
    expect(markdown).toContain('# 팩트체크 수사대 파일럿 리포트');
    expect(markdown).toContain('## 성공 기준');
    expect(markdown).toContain('quoteFound');
    expect(markdown).toContain('## 결정 게이트');
    expect(markdown).toContain('수동 확인');
  });
});

describe('파일럿 계산 도우미', () => {
  it('quoteFound 비율을 계산한다', () => {
    expect(quoteFoundStats([{ quoteFound: true }, { quoteFound: false }, {}])).toEqual({
      found: 1,
      total: 3,
      rate: 33.3,
    });
    expect(quoteFoundStats(null)).toEqual({ found: 0, total: 0, rate: null });
  });

  it('소요 시간이 음수이거나 없으면 null을 돌려준다', () => {
    expect(sessionDurationMinutes(new Date('2026-12-01T00:00:00Z'), new Date('2026-12-01T00:30:00Z'))).toBe(30);
    expect(sessionDurationMinutes(new Date('2026-12-01T01:00:00Z'), new Date('2026-12-01T00:30:00Z'))).toBeNull();
    expect(sessionDurationMinutes(null, new Date())).toBeNull();
  });
});
