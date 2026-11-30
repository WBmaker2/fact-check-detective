import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { collection, doc, getDoc, getDocs, query, where } from 'firebase/firestore';
import { SiteShell } from '../../components/layout/SiteShell';
import { Alert } from '../../components/ui/Alert';
import { Icon } from '../../components/ui/Icon';
import { PaperCard } from '../../components/ui/PaperCard';
import { StickerButton } from '../../components/ui/StickerButton';
import { Tag } from '../../components/ui/Tag';
import { LoadingScreen } from '../../components/ui/Loading';
import { ErrorTypeBadge } from '../../components/case/SourcePanel';
import { useAuth } from '../../app/providers';
import { db } from '../../lib/firebase';
import { api } from '../../lib/functions';
import { AppError, toAppError } from '../../lib/errors';
import { GRADE_LABEL } from '../../lib/format';
import { timeLabel } from '../../lib/profile';
import { dateForFile, downloadCsv, toCsv } from '../../lib/csv';
import type {
  CaseSession,
  ClassroomInfo,
  ErrorType,
  FactCase,
  GradeBand,
  UsageSummaryResponse,
} from '../../../shared/contracts/case';

interface ClassroomDoc extends ClassroomInfo {
  teacherId?: string;
  status?: string;
}

export function TeacherDashboard() {
  const { profile, refreshProfile } = useAuth();
  const [classroom, setClassroom] = useState<ClassroomDoc | null>(null);
  const [cases, setCases] = useState<FactCase[]>([]);
  const [sessions, setSessions] = useState<CaseSession[]>([]);
  const [usage, setUsage] = useState<UsageSummaryResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<AppError | null>(null);

  const [name, setName] = useState('');
  const [grade, setGrade] = useState<GradeBand>(5);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<AppError | null>(null);

  async function loadDashboard() {
    if (!profile?.classroomId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const classroomSnap = await getDoc(doc(db, 'fcClassrooms', profile.classroomId));
      const caseSnap = await getDocs(
        query(collection(db, 'fcCases'), where('classroomId', '==', profile.classroomId)),
      );
      const sessionSnap = await getDocs(
        query(collection(db, 'fcCaseSessions'), where('classroomId', '==', profile.classroomId)),
      );
      setClassroom(
        classroomSnap.exists()
          ? ({ id: classroomSnap.id, ...(classroomSnap.data() as Omit<ClassroomDoc, 'id'>) })
          : null,
      );
      setCases(
        caseSnap.docs
          .map((item) => ({ ...(item.data() as FactCase), id: item.id }))
          .sort((a, b) => a.caseNumber.localeCompare(b.caseNumber)),
      );
      setSessions(
        sessionSnap.docs.map((item) => ({ ...(item.data() as CaseSession), id: item.id })),
      );
      const usageSummary = await api.usageSummary().catch(() => null);
      setUsage(usageSummary);
      setError(null);
    } catch (caught) {
      setError(toAppError(caught));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadDashboard();
  }, [profile?.classroomId]);

  async function createClassroom(event: FormEvent) {
    event.preventDefault();
    setCreateError(null);
    if (name.trim().length < 2) {
      setCreateError(new AppError({ code: 'INVALID_INPUT', message: '학급 이름을 2글자 이상 적어 주세요.' }));
      return;
    }
    setCreating(true);
    try {
      await api.classroomCreate({ name: name.trim(), grade });
      await refreshProfile();
      await loadDashboard();
    } catch (caught) {
      setCreateError(toAppError(caught));
    } finally {
      setCreating(false);
    }
  }

  const publishedCases = cases.filter((item) => item.status === 'published');
  const reportSessions = sessions
    .filter((item) => item.status === 'report')
    .sort((a, b) => String(b.submittedAt ?? '').localeCompare(String(a.submittedAt ?? '')));
  const studentCount = classroom?.memberCount ?? 0;
  const expected = studentCount * publishedCases.length;
  const completion = expected > 0 ? Math.round((reportSessions.length / expected) * 100) : 0;
  const averageScore = reportSessions.length
    ? Math.round(reportSessions.reduce((sum, item) => sum + (item.scores?.total ?? 0), 0) / reportSessions.length)
    : 0;

  const weakTypes = useMemo(() => {
    const counts = new Map<ErrorType, number>();
    for (const session of reportSessions) {
      for (const missed of session.report?.missed ?? []) {
        if (!missed.errorType) continue;
        counts.set(missed.errorType, (counts.get(missed.errorType) ?? 0) + 1);
      }
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4);
  }, [reportSessions]);

  function exportSessions() {
    const rows = [...sessions]
      .sort((a, b) => String(b.submittedAt ?? b.startedAt ?? '').localeCompare(String(a.submittedAt ?? a.startedAt ?? '')))
      .map((session) => {
        const factCase = cases.find((item) => item.id === session.caseId);
        return {
          student: session.studentLabel,
          caseNumber: factCase?.caseNumber ?? session.report?.caseNumber ?? '',
          caseTitle: factCase?.title ?? '',
          status: session.status === 'report' ? '제출 완료' : '수사 중',
          submittedAt: timeLabel(session.submittedAt),
          rank: session.report?.rank ?? session.scores?.rank ?? '',
          total: session.scores?.total ?? '',
          caught: session.report?.caught.length ?? 0,
          missed: session.report?.missed.length ?? 0,
          falseAlarms: session.report?.falseAlarms.length ?? 0,
          hints: session.hintsUsed,
        };
      });
    if (rows.length === 0) {
      setError(new AppError({ code: 'INVALID_INPUT', message: '내보낼 학생 기록이 아직 없어요.' }));
      return;
    }
    const csv = toCsv(rows, [
      { key: 'student', label: '별명' },
      { key: 'caseNumber', label: '사건 번호' },
      { key: 'caseTitle', label: '사건 제목' },
      { key: 'status', label: '상태' },
      { key: 'submittedAt', label: '제출 시각' },
      { key: 'rank', label: '등급' },
      { key: 'total', label: '총점' },
      { key: 'caught', label: '잡은 오류' },
      { key: 'missed', label: '놓친 오류' },
      { key: 'falseAlarms', label: '헛짚은 주장' },
      { key: 'hints', label: '힌트 사용' },
    ]);
    downloadCsv(`팩트체크-수사기록-${dateForFile()}.csv`, csv);
  }

  const helpStudents = useMemo(() => {
    const byStudent = new Map<string, { label: string; missed: number; lastAt: unknown }>();
    for (const session of reportSessions) {
      const missed = session.report?.missed.length ?? 0;
      if (missed < 2) continue;
      const prev = byStudent.get(session.studentUid);
      byStudent.set(session.studentUid, {
        label: session.studentLabel || prev?.label || '학생',
        missed: Math.max(missed, prev?.missed ?? 0),
        lastAt: prev?.lastAt ?? session.submittedAt,
      });
    }
    return [...byStudent.values()].sort((a, b) => b.missed - a.missed).slice(0, 5);
  }, [reportSessions]);

  if (loading) {
    return (
      <SiteShell>
        <LoadingScreen label="학급 사건함을 열고 있어요" />
      </SiteShell>
    );
  }

  if (!profile?.classroomId) {
    return (
      <SiteShell>
        <div className="container narrow">
          <PaperCard tint="manila" className="create-class-card">
            <span className="eyebrow">SET UP YOUR CLASS</span>
            <h1>우리 반 수사대를 만들어 볼까요?</h1>
            <p className="muted">
              학급 이름과 학년을 정하면 6자리 학급 코드가 생기고, 기본 사건 4개가 자동으로 배정돼요.
            </p>
            {createError ? <Alert requestId={createError.requestId}>{createError.message}</Alert> : null}
            <form className="stack" onSubmit={createClassroom}>
              <div className="field">
                <label htmlFor="class-name">학급 이름</label>
                <input
                  id="class-name"
                  className="input"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  placeholder="예: 푸른솔초 5학년 2반"
                  maxLength={30}
                  required
                />
                <span className="field__hint">실제 학교 이름 대신 수업용 이름을 써도 괜찮아요.</span>
              </div>
              <div className="field">
                <label>학급 학년</label>
                <div className="grade-picker">
                  {([4, 5, 6] as GradeBand[]).map((item) => (
                    <button
                      key={item}
                      type="button"
                      className={`grade-option${grade === item ? ' is-selected' : ''}`}
                      onClick={() => setGrade(item)}
                    >
                      <strong>{GRADE_LABEL[item]}</strong>
                      <small>{item === 4 ? '쉬운 사건 · 자료 3개' : item === 5 ? '기본 사건 · 자료 4개' : '도전 사건 · 자료 5개'}</small>
                    </button>
                  ))}
                </div>
              </div>
              <StickerButton type="submit" size="lg" block pulse loading={creating} iconAfter="arrow-right">
                우리 반 수사대 만들기
              </StickerButton>
            </form>
            <p className="tiny muted" style={{ marginTop: 14 }}>
              교사 허용 목록은 티칭 랩과 같은 Firebase 프로젝트의 목록을 사용해요.
            </p>
          </PaperCard>
        </div>
      </SiteShell>
    );
  }

  return (
    <SiteShell>
      <div className="container teacher-dashboard">
        <header className="page-head">
          <div>
            <span className="eyebrow">TEACHER DESK · {classroom ? GRADE_LABEL[classroom.grade] : '수사대'}</span>
            <h1>{classroom?.name ?? '우리 반'} 수사 상황</h1>
            <p className="muted">
              학급 코드 <strong className="mono">{classroom?.code ?? '—'}</strong> · 학생 {studentCount}명 · 공개 사건 {publishedCases.length}개
            </p>
          </div>
          <div className="page-head__actions">
            <Link to="/teacher/guide" className="btn btn--outline">
              <Icon name="book" width={17} height={17} /> 교사 가이드
            </Link>
            <Link to="/teacher/cases" className="btn btn--outline">
              <Icon name="folder" width={17} height={17} /> 사건 파일
            </Link>
            <Link to="/teacher/cases/new" className="btn btn--primary btn-pulse">
              <Icon name="plus" width={17} height={17} /> 사건 만들기
            </Link>
          </div>
        </header>

        {error ? <Alert requestId={error.requestId}>{error.message}</Alert> : null}

        {usage && ((usage.budget.ratio >= 0.8) || (usage.aiHealth.fallbackRate >= 10) || usage.ops?.cleanupStale) ? (
          <div className="ops-banner" role="status">
            <span className="ops-banner__icon"><Icon name="alert" width={20} height={20} /></span>
            <div>
              <strong>수업 전에 운영 상태를 확인해 주세요.</strong>
              {usage.budget.ratio >= 0.8 ? (
                <p>AI 월 예산이 {Math.round(usage.budget.ratio * 100)}% 사용됐어요. AI 사건 생성은 잠시 줄여 주세요.</p>
              ) : null}
              {usage.aiHealth.fallbackRate >= 10 ? (
                <p>최근 7일 AI 폴백·오류가 {usage.aiHealth.fallbackRate}%예요. 기본 사건과 규칙 채점으로 수업을 이어갈 수 있어요.</p>
              ) : null}
              {usage.ops?.cleanupStale ? <p>데이터 정리 작업이 36시간 넘게 실행되지 않았어요.</p> : null}
            </div>
            <Link to="/teacher/settings" className="link-button">설정에서 보기</Link>
          </div>
        ) : null}

        <div className="stat-grid">
          <PaperCard className="stat-card">
            <span className="stat-card__icon"><Icon name="users" width={22} height={22} /></span>
            <span className="tiny muted">학생</span>
            <strong>{studentCount}<small>명</small></strong>
          </PaperCard>
          <PaperCard className="stat-card">
            <span className="stat-card__icon"><Icon name="check-circle" width={22} height={22} /></span>
            <span className="tiny muted">완료율</span>
            <strong>{completion}<small>%</small></strong>
            <span className="tiny muted">
              {expected > 0 ? `완료 ${reportSessions.length} / 예상 ${expected}` : '학생 입장 전'}
            </span>
          </PaperCard>
          <PaperCard className="stat-card">
            <span className="stat-card__icon"><Icon name="target" width={22} height={22} /></span>
            <span className="tiny muted">평균 점수</span>
            <strong>{averageScore}<small>점</small></strong>
            <span className="tiny muted">교사 화면에만 보여요</span>
          </PaperCard>
          <PaperCard className="stat-card">
            <span className="stat-card__icon"><Icon name="clock" width={22} height={22} /></span>
            <span className="tiny muted">진행 중</span>
            <strong>{sessions.filter((item) => item.status === 'investigating').length}<small>명</small></strong>
            <span className="tiny muted">아직 제출 전</span>
          </PaperCard>
        </div>

        <div className="teacher-grid-2">
          <PaperCard className="insight-card">
            <div className="row row--between">
              <div>
                <span className="eyebrow">CLASS INSIGHT</span>
                <h2>우리 반이 자주 놓친 오류 유형</h2>
              </div>
              <Tag tone="teal">익명 집계</Tag>
            </div>
            {weakTypes.length === 0 ? (
              <p className="empty-note">학생들이 사건을 제출하면 오류 유형 약점이 여기에 쌓여요.</p>
            ) : (
              <div className="weak-list">
                {weakTypes.map(([type, count]) => (
                  <div key={type} className="weak-row">
                    <ErrorTypeBadge type={type} small />
                    <div className="weak-row__bar"><span style={{ width: `${Math.min(100, count * 20)}%` }} /></div>
                    <strong>{count}회</strong>
                  </div>
                ))}
              </div>
            )}
            <p className="tiny muted">다음 수업에서 이 유형을 함께 풀어 보세요.</p>
          </PaperCard>

          <PaperCard className="insight-card">
            <div className="row row--between">
              <div>
                <span className="eyebrow">SUPPORT</span>
                <h2>도움이 필요할 수 있는 학생</h2>
              </div>
              <Tag tone="paper">교사만</Tag>
            </div>
            {helpStudents.length === 0 ? (
              <p className="empty-note">아직 놓친 오류가 많은 학생이 없어요.</p>
            ) : (
              <ul className="help-list">
                {helpStudents.map((student) => (
                  <li key={`${student.label}-${student.missed}`}>
                    <span className="avatar-chip">{student.label.slice(0, 1)}</span>
                    <div>
                      <strong>{student.label}</strong>
                      <p className="tiny muted">놓친 오류 {student.missed}개 · {timeLabel(student.lastAt)}</p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
            <p className="tiny muted">점수 순위가 아니라, 다시 설명해 줄 학생을 찾는 목록이에요.</p>
          </PaperCard>
        </div>

        <div className="teacher-grid-2">
          <PaperCard className="recent-card">
            <div className="row row--between">
              <h2>최근 제출</h2>
              <div className="row" style={{ gap: 6 }}>
                <button type="button" className="btn btn--sm btn--outline" onClick={exportSessions}>
                  <Icon name="upload" width={15} height={15} /> CSV
                </button>
                <Link to="/teacher/cases" className="link-button">사건 파일 보기</Link>
              </div>
            </div>
            {reportSessions.length === 0 ? (
              <p className="empty-note">아직 제출한 학생이 없어요. 학급 코드를 학생에게 알려 주세요.</p>
            ) : (
              <div className="recent-list">
                {reportSessions.slice(0, 6).map((session) => {
                  const factCase = cases.find((item) => item.id === session.caseId);
                  return (
                    <Link key={session.id} to={`/teacher/sessions/${session.id}`} className="recent-row">
                      <span className="avatar-chip">{session.studentLabel.slice(0, 1)}</span>
                      <div className="recent-row__main">
                        <strong>{session.studentLabel}</strong>
                        <span className="tiny muted">{factCase?.title ?? session.report?.caseNumber ?? '사건'}</span>
                      </div>
                      <div className="recent-row__right">
                        <Tag tone="teal">{session.report?.rank ?? '수사관'}</Tag>
                        <span className="tiny muted">{timeLabel(session.submittedAt)}</span>
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}
          </PaperCard>

          <PaperCard tint="sun" className="case-status-card">
            <div className="row row--between">
              <h2>사건 공개 상태</h2>
              <Link to="/teacher/cases" className="link-button">전체 보기</Link>
            </div>
            <ul className="status-list">
              {cases.slice(0, 5).map((item) => (
                <li key={item.id}>
                  <span className="mono tiny">{item.caseNumber}</span>
                  <span className="status-list__title">{item.title}</span>
                  <Tag tone={item.status === 'published' ? 'teal' : item.status === 'review' ? 'sun' : 'muted'}>
                    {item.status === 'published' ? '공개' : item.status === 'review' ? '검토' : '보관'}
                  </Tag>
                </li>
              ))}
            </ul>
            <Link to="/teacher/settings" className="btn btn--sm btn--outline" style={{ marginTop: 8 }}>
              <Icon name="settings" width={16} height={16} /> 학급 설정
            </Link>
          </PaperCard>
        </div>

        <div className="rank-note">
          <Icon name="info" width={19} height={19} />
          <p>
            <strong>학급 순위는 제공하지 않습니다.</strong> 점수 등수 대신 완료율, 오류 유형 약점, 도움이 필요한 학생을 보여 줘요.
            점수 경쟁보다 근거를 정확히 찾는 습관을 만들기 위해서입니다.
          </p>
        </div>
      </div>
    </SiteShell>
  );
}
