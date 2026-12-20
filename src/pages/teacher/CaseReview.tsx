import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { SiteShell } from '../../components/layout/SiteShell';
import { Alert } from '../../components/ui/Alert';
import { Icon } from '../../components/ui/Icon';
import { Modal } from '../../components/ui/Modal';
import { PaperCard } from '../../components/ui/PaperCard';
import { StickerButton } from '../../components/ui/StickerButton';
import { Tag } from '../../components/ui/Tag';
import { LoadingScreen } from '../../components/ui/Loading';
import { CaseHeader } from '../../components/case/CaseHeader';
import { ArticleBody } from '../../components/case/ArticleBody';
import { ErrorTypeBadge } from '../../components/case/SourcePanel';
import { SourceViewer } from '../../components/case/SourcePanel';
import { api } from '../../lib/functions';
import { AppError, toAppError } from '../../lib/errors';
import { GRADE_LABEL } from '../../lib/format';
import { isEmulatorMode, loadGeminiKey } from '../../lib/geminiKey';
import { useAuth } from '../../app/providers';
import { validateCaseBundle } from '../../../shared/scoring';
import type { CaseQuality, CaseReviewGetResponse } from '../../../shared/contracts/case';

const QUALITY_LABEL: Record<CaseQuality['verdict'], string> = {
  approve: '통과',
  review: '주의',
  reject: '반려',
};

function qualityTone(verdict: CaseQuality['verdict']): 'teal' | 'sun' | 'stamp' {
  if (verdict === 'approve') return 'teal';
  if (verdict === 'review') return 'sun';
  return 'stamp';
}

export function CaseReview() {
  const { caseId = '' } = useParams();
  const { profile } = useAuth();
  const [bundle, setBundle] = useState<CaseReviewGetResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<AppError | null>(null);
  const [actionError, setActionError] = useState<AppError | null>(null);
  const [notice, setNotice] = useState('');
  const [checking, setChecking] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [showAnswers, setShowAnswers] = useState(false);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const result = await api.caseReviewGet({ caseId });
        if (active) setBundle(result);
      } catch (caught) {
        if (active) setLoadError(toAppError(caught));
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [caseId]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(''), 3000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const validation = useMemo(
    () => (bundle ? validateCaseBundle(bundle.case, bundle.sources, bundle.answerKey) : null),
    [bundle],
  );

  async function runQuality() {
    setChecking(true);
    setActionError(null);
    try {
      const result = await api.caseQuality({
        caseId,
        geminiApiKey: profile ? loadGeminiKey(profile.uid) || undefined : undefined,
      });
      setBundle((current) =>
        current ? { ...current, answerKey: { ...current.answerKey, quality: result.quality } } : current,
      );
      setNotice(
        result.aiUsed
          ? 'AI 품질 검사를 마쳤어요.'
          : '규칙 기반 품질 검사로 마쳤어요. Gemini 키를 연결하면 AI 검수도 함께 해요.',
      );
    } catch (caught) {
      setActionError(toAppError(caught));
    } finally {
      setChecking(false);
    }
  }

  async function setPublished(publish: boolean) {
    setPublishing(true);
    setActionError(null);
    try {
      const result = await api.casePublish({ caseId, publish });
      setBundle((current) =>
        current ? { ...current, case: { ...current.case, status: result.status } } : current,
      );
      setConfirmOpen(false);
      setNotice(publish ? '사건을 공개했어요. 학생 화면에 나타납니다.' : '사건을 보관했어요.');
    } catch (caught) {
      setActionError(toAppError(caught));
      setConfirmOpen(false);
    } finally {
      setPublishing(false);
    }
  }

  if (loading) {
    return (
      <SiteShell>
        <LoadingScreen label="사건 파일을 검토하고 있어요" />
      </SiteShell>
    );
  }

  if (loadError || !bundle) {
    return (
      <SiteShell>
        <div className="container narrow">
          <Alert requestId={loadError?.requestId}>{loadError?.message ?? '사건 파일을 불러오지 못했어요.'}</Alert>
          <Link to="/teacher/cases" className="btn btn--outline" style={{ marginTop: 16 }}>사건 파일로</Link>
        </div>
      </SiteShell>
    );
  }

  const { case: factCase, sources, answerKey } = bundle;
  const quality = answerKey.quality;
  const canPublish =
    validation?.ok === true &&
    quality?.verdict !== 'reject' &&
    factCase.status !== 'published';
  const regenerateLink = `/teacher/cases/new?topic=${encodeURIComponent(factCase.topic)}&grade=${factCase.gradeBand}`;

  return (
    <SiteShell>
      <div className="container review-page">
        <div className="desk__top">
          <Link to="/teacher/cases" className="link-button">
            <Icon name="arrow-left" width={16} height={16} /> 사건 파일
          </Link>
          <span className="tiny muted">답안 키는 학생에게 공개되지 않아요.</span>
        </div>

        <CaseHeader
          caseNumber={factCase.caseNumber}
          title={factCase.title}
          subtitle={factCase.subtitle}
          outlet={factCase.article.outlet}
          date={factCase.article.date}
          author={factCase.article.author}
          gradeBand={factCase.gradeBand}
          status={factCase.status}
          right={
            <div className="review-actions">
              {factCase.status !== 'published' ? (
                <Link to={`/teacher/cases/${caseId}/edit`} className="btn btn--sm btn--outline">
                  <Icon name="edit" width={15} height={15} /> 수정
                </Link>
              ) : null}
              <Link to={regenerateLink} className="btn btn--sm btn--outline">
                <Icon name="refresh" width={15} height={15} /> 다시 만들기
              </Link>
              <button type="button" className="btn btn--sm btn--outline" onClick={runQuality} disabled={checking}>
                <Icon name="sparkle" width={15} height={15} /> {checking ? '검사 중' : 'AI 품질 검사'}
              </button>
              {factCase.status === 'published' ? (
                <button type="button" className="btn btn--sm btn--ghost" onClick={() => void setPublished(false)} disabled={publishing}>
                  보관하기
                </button>
              ) : (
                <button type="button" className="btn btn--sm btn--primary btn-pulse" onClick={() => setConfirmOpen(true)} disabled={!canPublish}>
                  승인하고 공개
                </button>
              )}
            </div>
          }
        />

        {notice ? <div className="toast" role="status">{notice}</div> : null}
        {actionError ? <div style={{ marginBottom: 12 }}><Alert requestId={actionError.requestId}>{actionError.message}</Alert></div> : null}
        {!loadGeminiKey(profile?.uid) && !isEmulatorMode() ? (
          <div style={{ marginBottom: 12 }}>
            <Alert variant="sun">
              Gemini API 키가 연결되지 않았어요. AI 품질 검사는 <Link to="/teacher/settings">설정에서 내 Gemini 키 연결</Link> 후 사용할 수 있어요.
            </Alert>
          </div>
        ) : null}

        <div className="review-grid">
          <div className="review-main">
            <PaperCard className="article-paper">
              <div className="article-paper__masthead">
                <span className="mono">{factCase.article.outlet}</span>
                <span className="tiny muted">{factCase.article.date}</span>
              </div>
              <h2>{factCase.title}</h2>
              <p className="article-paper__subtitle">{factCase.subtitle}</p>
              <p className="article-paper__byline">{factCase.article.author} 기자</p>
              <ArticleBody
                paragraphs={factCase.article.paragraphs}
                claims={factCase.claims}
                flaggedClaimIds={new Set()}
                readOnly
              />
            </PaperCard>

            <section className="review-section">
              <div className="section__head section__head--left">
                <span className="eyebrow">SOURCES</span>
                <h2>자료 {sources.length}개</h2>
              </div>
              <div className="source-stack">
                {sources.map((source, index) => (
                  <SourceViewer key={source.id} source={source} index={index} />
                ))}
              </div>
            </section>
          </div>

          <aside className="review-side">
            <PaperCard className={`quality-card quality-card--${qualityTone(quality?.verdict ?? 'review')}`}>
              <div className="row row--between">
                <div>
                  <span className="eyebrow">QUALITY CHECK</span>
                  <h2>품질 검사</h2>
                </div>
                <Tag tone={qualityTone(quality?.verdict ?? 'review')}>
                  {QUALITY_LABEL[quality?.verdict ?? 'review']}
                </Tag>
              </div>
              <div className="quality-score">
                <strong>{quality?.overall ?? '—'}</strong>
                <span>/ 100</span>
              </div>
              <div className="quality-bars">
                {quality
                  ? Object.entries(quality.scores).map(([key, value]) => (
                      <div key={key} className="quality-bar">
                        <span>{key === 'grounding' ? '근거' : key === 'clarity' ? '명확성' : key === 'curriculumFit' ? '교육과정' : key === 'safety' ? '안전' : '읽기 수준'}</span>
                        <div><i style={{ width: `${value}%` }} /></div>
                        <strong>{value}</strong>
                      </div>
                    ))
                  : null}
              </div>
              {quality?.flags.length ? (
                <ul className="quality-flags">
                  {quality.flags.map((flag) => (
                    <li key={`${flag.code}-${flag.message}`} className={`quality-flag quality-flag--${flag.severity}`}>
                      {flag.message}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="tiny muted">치명적인 문제가 발견되지 않았어요.</p>
              )}
              {quality?.suggestedEdits.length ? (
                <div className="quality-edits">
                  <strong className="tiny">제안</strong>
                  <ul>{quality.suggestedEdits.map((edit) => <li key={edit} className="tiny muted">{edit}</li>)}</ul>
                </div>
              ) : null}
            </PaperCard>

            <PaperCard className="checklist-card">
              <span className="eyebrow">TEACHER CHECKLIST</span>
              <h2>공개 전 확인</h2>
              <ul className="checklist">
                <li className={validation?.ok ? 'is-done' : 'is-warn'}>
                  <Icon name={validation?.ok ? 'check-circle' : 'alert'} width={18} height={18} />
                  모든 거짓 주장에 자료 근거가 있다
                </li>
                <li className={factCase.claims.every((claim) => claim.text.length > 0) ? 'is-done' : 'is-warn'}>
                  <Icon name="check-circle" width={18} height={18} />
                  기사 주장 문장이 문단에 그대로 있다
                </li>
                <li className={quality?.verdict !== 'reject' ? 'is-done' : 'is-warn'}>
                  <Icon name={quality?.verdict !== 'reject' ? 'check-circle' : 'alert'} width={18} height={18} />
                  치명적인 안전·근거 문제가 없다
                </li>
                <li className="is-done">
                  <Icon name="check-circle" width={18} height={18} />
                  실제 인물·단체·정치·종교가 없다
                </li>
              </ul>
              {validation && !validation.ok ? (
                <div className="alert alert--error" style={{ marginTop: 12 }}>
                  <Icon name="alert" width={18} height={18} />
                  <div>{validation.issues.slice(0, 3).map((issue) => <div key={issue}>{issue}</div>)}</div>
                </div>
              ) : null}
              {factCase.status !== 'published' ? (
                <StickerButton
                  variant="primary"
                  block
                  pulse={canPublish}
                  onClick={() => setConfirmOpen(true)}
                  disabled={!canPublish}
                  iconAfter="check"
                >
                  승인하고 공개
                </StickerButton>
              ) : (
                <button type="button" className="btn btn--outline btn--block" onClick={() => void setPublished(false)} disabled={publishing}>
                  학생 화면에서 보관하기
                </button>
              )}
              <p className="tiny muted">
                {canPublish
                  ? '공개하면 같은 학급 학생의 사건 목록에 나타나요.'
                  : validation?.ok === false
                    ? '근거 검사를 통과해야 공개할 수 있어요. 다시 생성해 주세요.'
                    : '품질 검사에서 치명 문제가 없어야 공개할 수 있어요.'}
              </p>
            </PaperCard>

            <PaperCard className="answer-card">
              <div className="row row--between">
                <div>
                  <span className="eyebrow">ANSWER KEY</span>
                  <h2>답안 키</h2>
                </div>
                <button type="button" className="btn btn--sm btn--outline" onClick={() => setShowAnswers((open) => !open)}>
                  {showAnswers ? '숨기기' : '보기'}
                </button>
              </div>
              <p className="tiny muted">학생 화면에는 공개되지 않아요. 수업 전 교사만 확인하세요.</p>
              {showAnswers ? (
                <div className="answer-list">
                  {answerKey.claims.map((answer) => {
                    const claim = factCase.claims.find((item) => item.id === answer.claimId);
                    return (
                      <article key={answer.claimId} className={`answer-item${answer.isFalse ? ' is-false' : ' is-true'}`}>
                        <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                          <Tag tone={answer.isFalse ? 'stamp' : 'teal'}>{answer.isFalse ? '거짓' : '참'}</Tag>
                          {answer.errorType ? <ErrorTypeBadge type={answer.errorType} small /> : null}
                        </div>
                        <strong>{claim?.text}</strong>
                        <p>{answer.explanation}</p>
                        {answer.evidence.map((evidence) => {
                          const source = sources.find((item) => item.id === evidence.sourceId);
                          return (
                            <blockquote key={`${answer.claimId}-${evidence.sourceId}`}>
                              <span className="tiny muted">{source?.title ?? evidence.sourceId}</span>
                              “{evidence.quote}”
                            </blockquote>
                          );
                        })}
                      </article>
                    );
                  })}
                </div>
              ) : null}
            </PaperCard>

            <PaperCard tint="sun" className="review-note">
              <Icon name="info" width={20} height={20} />
              <p>
                {GRADE_LABEL[factCase.gradeBand]} 사건 · {factCase.estimatedMinutes}분 예상.
                문장·자료·답안은 수정 에디터에서 고친 뒤 다시 품질 검사할 수 있어요.
              </p>
            </PaperCard>
          </aside>
        </div>
      </div>

      <Modal
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        eyebrow="PUBLISH CASE"
        title="이 사건을 학생에게 공개할까요?"
        footer={
          <>
            <button type="button" className="btn btn--ghost" onClick={() => setConfirmOpen(false)} disabled={publishing}>
              취소
            </button>
            <StickerButton variant="primary" onClick={() => void setPublished(true)} loading={publishing} pulse iconAfter="check">
              승인하고 공개
            </StickerButton>
          </>
        }
      >
        <p className="muted">
          공개하면 같은 학급 학생의 사건 목록에 바로 나타나요. 답안 키와 근거는 학생에게 보이지 않습니다.
        </p>
        <div className="publish-preview">
          <Tag tone="teal">{GRADE_LABEL[factCase.gradeBand]}</Tag>
          <strong>{factCase.title}</strong>
          <span className="tiny muted">{factCase.claims.length}개 주장 · 자료 {sources.length}개 · 오류 {factCase.errorCount ?? '—'}개</span>
        </div>
      </Modal>
    </SiteShell>
  );
}
