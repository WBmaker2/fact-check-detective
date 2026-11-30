import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { collection, doc, getDoc, getDocs, orderBy, query, where } from 'firebase/firestore';
import { SiteShell } from '../../components/layout/SiteShell';
import { Alert } from '../../components/ui/Alert';
import { Icon } from '../../components/ui/Icon';
import { PaperCard } from '../../components/ui/PaperCard';
import { Tag } from '../../components/ui/Tag';
import { LoadingScreen } from '../../components/ui/Loading';
import { CaseFolder } from '../../components/case/CaseFolder';
import { ErrorTypeBadge } from '../../components/case/SourcePanel';
import { useAuth } from '../../app/providers';
import { db } from '../../lib/firebase';
import { api } from '../../lib/functions';
import { GRADE_LABEL } from '../../lib/format';
import type {
  CaseSession,
  ClassroomInfo,
  ErrorType,
  FactCase,
} from '../../../shared/contracts/case';

interface ClassroomDoc extends ClassroomInfo {
  teacherId?: string;
}

export function StudentHome() {
  const { profile } = useAuth();
  const [classroom, setClassroom] = useState<ClassroomDoc | null>(null);
  const [cases, setCases] = useState<FactCase[]>([]);
  const [sessions, setSessions] = useState<CaseSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [rejoinCode, setRejoinCode] = useState('');
  const [codeCopied, setCodeCopied] = useState(false);

  useEffect(() => {
    let active = true;
    async function load() {
      if (!profile?.classroomId) {
        setLoading(false);
        return;
      }
      try {
        const classroomSnap = await getDoc(doc(db, 'fcClassrooms', profile.classroomId));
        const caseSnap = await getDocs(
          query(
            collection(db, 'fcCases'),
            where('classroomId', '==', profile.classroomId),
            where('status', '==', 'published'),
            orderBy('updatedAt', 'desc'),
          ),
        );
        const sessionSnap = await getDocs(
          query(
            collection(db, 'fcCaseSessions'),
            where('studentUid', '==', profile.uid),
            orderBy('startedAt', 'desc'),
          ),
        );
        if (!active) return;
        setClassroom(
          classroomSnap.exists()
            ? ({ id: classroomSnap.id, ...(classroomSnap.data() as Omit<ClassroomDoc, 'id'>) })
            : null,
        );
        setCases(
          caseSnap.docs.map((item) => ({ ...(item.data() as FactCase), id: item.id })),
        );
        setSessions(
          sessionSnap.docs.map((item) => ({ ...(item.data() as CaseSession), id: item.id })),
        );
      } catch (caught) {
        if (active) {
          setError(
            caught instanceof Error
              ? '사건 목록을 불러오지 못했어요. 잠시 뒤 새로고침해 주세요.'
              : '사건 목록을 불러오지 못했어요.',
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [profile?.classroomId, profile?.uid]);

  useEffect(() => {
    if (!profile?.uid) return;
    const key = `fcd-rejoin-${profile.uid}`;
    const stored = window.localStorage.getItem(key);
    if (stored) {
      setRejoinCode(stored);
      return;
    }
    api.issueRejoinCode()
      .then((result) => {
        window.localStorage.setItem(key, result.code);
        setRejoinCode(result.code);
      })
      .catch(() => undefined);
  }, [profile?.uid]);

  async function copyRejoinCode() {
    if (!rejoinCode) return;
    try {
      await navigator.clipboard.writeText(rejoinCode);
      setCodeCopied(true);
      window.setTimeout(() => setCodeCopied(false), 1800);
    } catch {
      setCodeCopied(false);
    }
  }

  const sessionByCase = useMemo(() => {
    const map = new Map<string, CaseSession>();
    for (const session of sessions) {
      if (!map.has(session.caseId)) map.set(session.caseId, session);
    }
    return map;
  }, [sessions]);

  const grade = classroom?.grade ?? 5;
  const gradeCases = cases.filter((item) => item.gradeBand === grade);
  const solvedSessions = sessions.filter((item) => item.status === 'report');
  const caughtTotal = solvedSessions.reduce((sum, item) => sum + (item.report?.caught.length ?? 0), 0);

  const typeCounts = useMemo(() => {
    const counts = new Map<ErrorType, number>();
    for (const session of solvedSessions) {
      for (const caught of session.report?.caught ?? []) {
        counts.set(caught.errorType, (counts.get(caught.errorType) ?? 0) + 1);
      }
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3);
  }, [solvedSessions]);

  const todayCase =
    gradeCases.find((item) => sessionByCase.get(item.id)?.status !== 'report') ?? gradeCases[0] ?? cases[0];
  const remainingCases = cases.filter((item) => item.id !== todayCase?.id);

  if (loading) {
    return (
      <SiteShell>
        <LoadingScreen label="오늘의 사건 파일을 찾고 있어요" />
      </SiteShell>
    );
  }

  return (
    <SiteShell>
      <div className="container student-home">
        <header className="student-hero">
          <div>
            <span className="eyebrow">DETECTIVE DESK · {classroom ? GRADE_LABEL[classroom.grade] : '수사대'}</span>
            <h1>{profile?.label ?? '수사관'} 수사관, 오늘의 사건이 도착했어요</h1>
            <p className="muted">
              {classroom?.name ?? '우리 학급'} · 학급 코드 <strong className="mono">{classroom?.code ?? '—'}</strong>
            </p>
          </div>
          <PaperCard tint="manila" className="student-hero__ticket">
            <div className="ticket-row">
              <span className="tiny muted">수사한 사건</span>
              <strong>{solvedSessions.length}개</strong>
            </div>
            <div className="ticket-row">
              <span className="tiny muted">잡은 오류</span>
              <strong>{caughtTotal}개</strong>
            </div>
            <div className="ticket-row">
              <span className="tiny muted">오늘의 임무</span>
              <strong>{todayCase ? `${todayCase.errorCount ?? todayCase.claims.length}개` : '대기'}</strong>
            </div>
            <span className="ticket-stamp">READY</span>
          </PaperCard>
        </header>

        {error ? <Alert>{error}</Alert> : null}

        {rejoinCode ? (
          <PaperCard className="rejoin-card">
            <div className="rejoin-card__mark"><Icon name="key" width={22} height={22} /></div>
            <div className="rejoin-card__copy">
              <strong>내 이어하기 코드</strong>
              <p className="tiny muted">기기를 바꾸거나 브라우저 기록이 지워지면 이 8자리 코드로 기록을 이어요.</p>
            </div>
            <button type="button" className="rejoin-code" onClick={() => void copyRejoinCode()}>
              <span className="mono">{rejoinCode}</span>
              <span className="tiny"><Icon name="copy" width={15} height={15} /> {codeCopied ? '복사됨' : '복사'}</span>
            </button>
          </PaperCard>
        ) : null}

        {!todayCase ? (
          <PaperCard className="empty-state">
            <Icon name="folder" width={34} height={34} />
            <h2>아직 공개된 사건이 없어요</h2>
            <p>선생님이 사건을 공개하면 이곳에 사건 파일이 도착해요.</p>
          </PaperCard>
        ) : (
          <section className="today-case">
            <div className="section__head section__head--left">
              <span className="eyebrow">TODAY&apos;S CASE</span>
              <h2>오늘의 사건 파일</h2>
            </div>
            <div className="today-case__grid">
              <CaseFolder
                caseNumber={todayCase.caseNumber}
                title={todayCase.title}
                subtitle={todayCase.subtitle}
                gradeBand={todayCase.gradeBand}
                difficulty={todayCase.difficulty}
                sourceCount={todayCase.sourceCount}
                errorCount={todayCase.errorCount}
                estimatedMinutes={todayCase.estimatedMinutes}
                to={
                  sessionByCase.get(todayCase.id)?.status === 'report'
                    ? `/student/report/${sessionByCase.get(todayCase.id)?.id}`
                    : `/student/case/${todayCase.id}`
                }
                solvedRank={
                  sessionByCase.get(todayCase.id)?.status === 'report'
                    ? sessionByCase.get(todayCase.id)?.report?.rank
                    : undefined
                }
                footer={
                  sessionByCase.get(todayCase.id)?.status === 'report'
                    ? '수사 완료 · 보고서 다시 보기'
                    : sessionByCase.get(todayCase.id)?.status === 'investigating'
                      ? '수사 중 · 이어서 하기'
                      : '사건 열기'
                }
              />
              <PaperCard tint="sun" className="mission-card">
                <Tag tone="stamp">MISSION</Tag>
                <h3>기사에서 오류 {todayCase.errorCount ?? todayCase.claims.length}개를 찾아라</h3>
                <ol className="mission-list">
                  <li><span>1</span> 기사를 읽고 이상한 주장을 클릭해요.</li>
                  <li><span>2</span> 오류 유형을 고르고 자료에서 근거 문장을 찾아요.</li>
                  <li><span>3</span> “자료에 따르면 …”으로 판정 노트를 써요.</li>
                </ol>
                <p className="tiny muted">
                  자료 {todayCase.sourceCount}개 · 예상 {todayCase.estimatedMinutes}분
                </p>
              </PaperCard>
            </div>
          </section>
        )}

        {remainingCases.length > 0 ? (
          <section className="section">
            <div className="section__head section__head--left">
              <span className="eyebrow">CASE ARCHIVE</span>
              <h2>다른 사건 파일</h2>
              <p className="muted">학년에 맞는 사건을 먼저 보여 줘요. 다른 학년 사건은 도전 과제예요.</p>
            </div>
            <div className="case-grid">
              {remainingCases.map((item) => {
                const session = sessionByCase.get(item.id);
                const solved = session?.status === 'report';
                return (
                  <CaseFolder
                    key={item.id}
                    caseNumber={item.caseNumber}
                    title={item.title}
                    subtitle={item.subtitle}
                    gradeBand={item.gradeBand}
                    difficulty={item.difficulty}
                    sourceCount={item.sourceCount}
                    errorCount={item.errorCount}
                    estimatedMinutes={item.estimatedMinutes}
                    to={solved ? `/student/report/${session?.id}` : `/student/case/${item.id}`}
                    solvedRank={solved ? session?.report?.rank : undefined}
                    footer={
                      solved
                        ? '수사 완료 · 보고서 보기'
                        : session?.status === 'investigating'
                          ? '수사 중 · 이어서 하기'
                          : item.gradeBand === grade
                            ? '사건 열기'
                            : '도전 사건 · 다른 학년'
                    }
                  />
                );
              })}
            </div>
          </section>
        ) : null}

        <section className="student-lower">
          <PaperCard className="growth-card">
            <div className="row row--between">
              <div>
                <span className="eyebrow">MY GROWTH</span>
                <h2>내가 잡은 오류 유형</h2>
              </div>
              <Link to="/student/archive" className="btn btn--sm btn--outline">
                보관함
                <Icon name="arrow-right" width={16} height={16} />
              </Link>
            </div>
            {typeCounts.length === 0 ? (
              <p className="empty-note">첫 사건을 끝내면 내가 잡은 오류 유형이 여기에 쌓여요.</p>
            ) : (
              <div className="growth-bars">
                {typeCounts.map(([type, count]) => (
                  <div key={type} className="growth-bar">
                    <ErrorTypeBadge type={type} small />
                    <div className="growth-bar__track">
                      <span style={{ width: `${Math.min(100, count * 25)}%` }} />
                    </div>
                    <strong>{count}</strong>
                  </div>
                ))}
              </div>
            )}
          </PaperCard>
          <PaperCard tint="teal" className="rank-note rank-note--student">
            <Icon name="users" width={23} height={23} />
            <div>
              <strong>친구 등수는 없어요</strong>
              <p>이 앱은 반 순위를 보여주지 않아요. 대신 내가 어떤 오류를 잘 찾는지, 무엇을 더 연습하면 좋은지 보여 줘요.</p>
            </div>
          </PaperCard>
        </section>
      </div>
    </SiteShell>
  );
}
