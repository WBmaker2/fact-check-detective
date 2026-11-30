import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { doc, getDoc } from 'firebase/firestore';
import { SiteShell } from '../../components/layout/SiteShell';
import { Alert } from '../../components/ui/Alert';
import { Icon } from '../../components/ui/Icon';
import { Modal } from '../../components/ui/Modal';
import { PaperCard } from '../../components/ui/PaperCard';
import { StickerButton } from '../../components/ui/StickerButton';
import { Tag } from '../../components/ui/Tag';
import { LoadingScreen } from '../../components/ui/Loading';
import { CaseReportView } from '../../components/report/CaseReportView';
import { ErrorTypeBadge } from '../../components/case/SourcePanel';
import { db } from '../../lib/firebase';
import { api } from '../../lib/functions';
import { AppError, toAppError } from '../../lib/errors';
import { timeLabel } from '../../lib/profile';
import type { CaseSession, FactCase } from '../../../shared/contracts/case';

const SCORE_LABEL: Record<string, string> = {
  recall: '찾아낸 오류',
  precision: '정확도',
  evidence: '근거',
  classification: '유형 분류',
  reasoning: '판정 설명',
  total: '총점',
};

export function TeacherSessionReport() {
  const { sessionId = '' } = useParams();
  const navigate = useNavigate();
  const [session, setSession] = useState<CaseSession | null>(null);
  const [factCase, setFactCase] = useState<FactCase | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<AppError | null>(null);

  async function deleteRecord() {
    setDeleting(true);
    setDeleteError(null);
    try {
      await api.deleteSession({ sessionId });
      navigate('/teacher', { replace: true });
    } catch (caught) {
      setDeleteError(toAppError(caught));
      setDeleting(false);
    }
  }

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const snap = await getDoc(doc(db, 'fcCaseSessions', sessionId));
        if (!active) return;
        if (!snap.exists()) {
          setError('수사 기록을 찾을 수 없어요.');
          return;
        }
        const data = { ...(snap.data() as CaseSession), id: snap.id };
        setSession(data);
        const caseSnap = await getDoc(doc(db, 'fcCases', data.caseId));
        if (active && caseSnap.exists()) {
          setFactCase({ ...(caseSnap.data() as FactCase), id: caseSnap.id });
        }
      } catch {
        if (active) setError('수사 기록을 불러오지 못했어요.');
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [sessionId]);

  if (loading) {
    return (
      <SiteShell>
        <LoadingScreen label="학생 수사 기록을 열고 있어요" />
      </SiteShell>
    );
  }

  if (error || !session) {
    return (
      <SiteShell>
        <div className="container narrow">
          <Alert>{error || '수사 기록을 찾을 수 없어요.'}</Alert>
          <Link to="/teacher" className="btn btn--outline" style={{ marginTop: 16 }}>대시보드로</Link>
        </div>
      </SiteShell>
    );
  }

  return (
    <SiteShell>
      <div className="container report-page">
        <div className="desk__top">
          <Link to="/teacher" className="link-button">
            <Icon name="arrow-left" width={16} height={16} /> 대시보드
          </Link>
          <span className="tiny muted">교사용 기록 · 학생에게는 등급만 보여요.</span>
        </div>

        <header className="page-head">
          <div>
            <span className="eyebrow">STUDENT RECORD · {session.studentLabel}</span>
            <h1>{factCase?.title ?? '수사 기록'}</h1>
            <p className="muted">
              {factCase?.caseNumber ?? ''} · 제출 {timeLabel(session.submittedAt)} · 상태 {session.status === 'report' ? '제출 완료' : '수사 중'}
            </p>
          </div>
          <div className="page-head__actions">
            {factCase ? (
              <Link to={`/teacher/cases/${factCase.id}`} className="btn btn--outline">
                사건 파일 보기
                <Icon name="arrow-right" width={16} height={16} />
              </Link>
            ) : null}
            <button type="button" className="btn btn--ghost btn--danger-text" onClick={() => setDeleteOpen(true)}>
              <Icon name="x" width={16} height={16} /> 기록 삭제
            </button>
          </div>
        </header>

        {session.scores ? (
          <div className="score-grid">
            {(['recall', 'precision', 'evidence', 'classification', 'reasoning', 'total'] as const).map((key) => (
              <PaperCard key={key} className={`score-cell${key === 'total' ? ' score-cell--total' : ''}`}>
                <span className="tiny muted">{SCORE_LABEL[key]}</span>
                <strong>{session.scores?.[key] ?? 0}</strong>
                <span className="score-cell__bar"><i style={{ width: `${session.scores?.[key] ?? 0}%` }} /></span>
              </PaperCard>
            ))}
          </div>
        ) : null}

        {session.report ? <CaseReportView report={session.report} mode="teacher" coachNote={session.evaluation?.coachNote} /> : null}

        {session.evaluation ? (
          <section className="report-section">
            <div className="report-section__head">
              <h2><Icon name="sparkle" width={21} height={21} /> AI·규칙 평가 상세</h2>
              <Tag tone={session.evaluation.engine === 'ai' ? 'teal' : 'paper'}>
                {session.evaluation.engine === 'ai' ? 'AI 보조' : '규칙 채점'}
              </Tag>
            </div>
            <div className="evaluation-list">
              {session.evaluation.flags.map((flag) => {
                const claim = factCase?.claims.find((item) => item.id === flag.claimId);
                return (
                  <PaperCard key={flag.claimId} className="evaluation-card">
                    <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                      <ErrorTypeBadge type={session.flags.find((item) => item.claimId === flag.claimId)?.errorType ?? 'factual_error'} small />
                      {flag.errorTypeCorrect ? <Tag tone="teal">유형 정답</Tag> : <Tag tone="sun">유형 확인</Tag>}
                      {flag.quoteFound ? <Tag tone="teal">인용 확인</Tag> : <Tag tone="stamp">인용 없음</Tag>}
                    </div>
                    <strong>{claim?.text ?? flag.claimId}</strong>
                    <div className="evaluation-metrics">
                      <span>관련성 <strong>{flag.relevance}</strong></span>
                      <span>근거 <strong>{flag.evidenceScore}</strong></span>
                      <span>설명 <strong>{flag.verdictScore}</strong></span>
                    </div>
                    {flag.strengths.length ? <p className="tiny">잘한 점: {flag.strengths.join(' ')}</p> : null}
                    {flag.improvements.length ? <p className="tiny muted">보완: {flag.improvements.join(' ')}</p> : null}
                  </PaperCard>
                );
              })}
            </div>
          </section>
        ) : null}

        {!session.report ? (
          <PaperCard className="empty-state">
            <Icon name="clock" width={30} height={30} />
            <h2>아직 제출하지 않았어요</h2>
            <p>학생이 수사 중이에요. 제출하면 보고서와 점수가 이곳에 나타납니다.</p>
          </PaperCard>
        ) : null}
      </div>

      <Modal
        open={deleteOpen}
        onClose={() => {
          if (!deleting) setDeleteOpen(false);
        }}
        eyebrow="DELETE RECORD"
        title="이 수사 기록을 지울까요?"
        footer={
          <>
            <button type="button" className="btn btn--ghost" onClick={() => setDeleteOpen(false)} disabled={deleting}>
              취소
            </button>
            <StickerButton variant="danger" onClick={deleteRecord} loading={deleting} iconBefore="x">
              기록 삭제
            </StickerButton>
          </>
        }
      >
        <p className="muted">
          {session.studentLabel} 학생의 이 사건 수사 기록과 보고서가 바로 삭제돼요. 되돌릴 수 없습니다.
        </p>
        {deleteError ? <div style={{ marginTop: 12 }}><Alert requestId={deleteError.requestId}>{deleteError.message}</Alert></div> : null}
      </Modal>
    </SiteShell>
  );
}
