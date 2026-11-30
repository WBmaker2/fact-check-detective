import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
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
import { ErrorTypePicker } from '../../components/case/ErrorTypePicker';
import { ErrorTypeBadge, SourceTabs, SourceViewer } from '../../components/case/SourcePanel';
import { HintNote } from '../../components/case/HintNote';
import { ReaderToolbar } from '../../components/case/ReaderToolbar';
import { GlossaryHelper } from '../../components/case/GlossaryHelper';
import { api } from '../../lib/functions';
import { AppError, toAppError } from '../../lib/errors';
import { containsQuote, isValidQuoteLength, normalizeText } from '../../../shared/textMatch';
import type { CaseStartResponse, Claim, ErrorType, Hint, StudentFlag } from '../../../shared/contracts/case';

interface FlagDraft {
  claimId: string;
  errorType?: ErrorType;
  sourceId: string;
  quote: string;
  verdict: string;
}

type MobileTab = 'article' | 'sources' | 'notebook';

export function InvestigationDesk() {
  const { caseId = '' } = useParams();
  const navigate = useNavigate();

  const [data, setData] = useState<CaseStartResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<AppError | null>(null);
  const [flags, setFlags] = useState<StudentFlag[]>([]);
  const [activeSourceId, setActiveSourceId] = useState('');
  const [mobileTab, setMobileTab] = useState<MobileTab>('article');
  const [editing, setEditing] = useState<Claim | null>(null);
  const [draft, setDraft] = useState<FlagDraft | null>(null);
  const [saving, setSaving] = useState(false);
  const [hint, setHint] = useState<Hint | undefined>(undefined);
  const [hintsRemaining, setHintsRemaining] = useState(3);
  const [hintLoading, setHintLoading] = useState(false);
  const [notice, setNotice] = useState('');
  const [actionError, setActionError] = useState<AppError | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    async function load() {
      if (!caseId) return;
      setLoading(true);
      try {
        const result = await api.caseStart({ caseId });
        if (!active) return;
        if (result.alreadySubmitted) {
          navigate(`/student/report/${result.sessionId}`, { replace: true });
          return;
        }
        setData(result);
        setFlags(result.flags);
        setHintsRemaining(result.hintsRemaining);
        setActiveSourceId(result.sources[0]?.id ?? '');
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
  }, [caseId, navigate]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(''), 2600);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const sourceById = useMemo(
    () => new Map((data?.sources ?? []).map((source) => [source.id, source])),
    [data?.sources],
  );
  const claimById = useMemo(
    () => new Map((data?.case.claims ?? []).map((claim) => [claim.id, claim])),
    [data?.case.claims],
  );
  const flagByClaim = useMemo(() => new Map(flags.map((flag) => [flag.claimId, flag])), [flags]);
  const activeSource = sourceById.get(activeSourceId) ?? data?.sources[0];
  const activeSourceIndex = data?.sources.findIndex((source) => source.id === activeSourceId) ?? 0;
  const articleText = data
    ? [data.case.title, data.case.subtitle, ...data.case.article.paragraphs.map((paragraph) => paragraph.text)].join('\n')
    : '';

  function openClaim(claim: Claim) {
    const existing = flagByClaim.get(claim.id);
    const defaultSourceId = existing?.sourceId ?? activeSource?.id ?? data?.sources[0]?.id ?? '';
    setEditing(claim);
    setDraft({
      claimId: claim.id,
      errorType: existing?.errorType,
      sourceId: defaultSourceId,
      quote: existing?.quote ?? '',
      verdict: existing?.verdict ?? '',
    });
    if (existing?.sourceId) setActiveSourceId(existing.sourceId);
    setActionError(null);
  }

  function closeModal() {
    setEditing(null);
    setDraft(null);
    setActionError(null);
  }

  async function persistFlags(nextFlags: StudentFlag[], successMessage: string) {
    if (!data) return false;
    setSaving(true);
    setActionError(null);
    try {
      const result = await api.caseSaveFlags({ sessionId: data.sessionId, flags: nextFlags });
      setFlags(result.flags);
      setNotice(successMessage);
      return true;
    } catch (caught) {
      setActionError(toAppError(caught));
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function saveDraft() {
    if (!draft || !data) return;
    if (!draft.errorType) {
      setActionError(new AppError({ code: 'INVALID_INPUT', message: '오류 유형을 골라 주세요.' }));
      return;
    }
    if (!isValidQuoteLength(draft.quote)) {
      setActionError(new AppError({ code: 'INVALID_INPUT', message: '자료에서 10자 이상 200자 이하의 문장을 골라 주세요.' }));
      return;
    }
    if (!containsQuote(sourceById.get(draft.sourceId)?.body ?? '', draft.quote)) {
      setActionError(new AppError({ code: 'INVALID_INPUT', message: '인용문이 자료 본문에 그대로 있어야 해요.' }));
      return;
    }
    const nextFlag: StudentFlag = {
      claimId: draft.claimId,
      errorType: draft.errorType,
      sourceId: draft.sourceId,
      quote: normalizeText(draft.quote),
      verdict: draft.verdict.trim(),
    };
    const nextFlags = [...flags.filter((flag) => flag.claimId !== draft.claimId), nextFlag];
    const ok = await persistFlags(nextFlags, '수사 수첩에 저장했어요.');
    if (ok) closeModal();
  }

  async function deleteFlag() {
    if (!draft) return;
    const nextFlags = flags.filter((flag) => flag.claimId !== draft.claimId);
    const ok = await persistFlags(nextFlags, '표시를 지웠어요.');
    if (ok) closeModal();
  }

  async function requestHint() {
    if (!data) return;
    setHintLoading(true);
    setActionError(null);
    try {
      const result = await api.caseHint({ sessionId: data.sessionId });
      setHint(result.hint);
      setHintsRemaining(result.hintsRemaining);
    } catch (caught) {
      setActionError(toAppError(caught));
    } finally {
      setHintLoading(false);
    }
  }

  async function submit() {
    if (!data) return;
    const incomplete = flags.filter((flag) => normalizeText(flag.verdict).length < 10);
    if (flags.length === 0) {
      setActionError(new AppError({ code: 'INVALID_INPUT', message: '의심 문장을 하나 이상 표시해 주세요.' }));
      setConfirmOpen(false);
      return;
    }
    if (incomplete.length > 0) {
      setActionError(new AppError({ code: 'INVALID_INPUT', message: '판정 노트를 10자 이상 쓴 표시가 있어야 제출할 수 있어요.' }));
      setConfirmOpen(false);
      setMobileTab('notebook');
      return;
    }
    setSubmitting(true);
    setActionError(null);
    try {
      await api.caseSubmit({ sessionId: data.sessionId, flags });
      navigate(`/student/report/${data.sessionId}`, { replace: true });
    } catch (caught) {
      setActionError(toAppError(caught));
      setConfirmOpen(false);
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <SiteShell>
        <LoadingScreen label="사건 파일을 펼치고 있어요" />
      </SiteShell>
    );
  }

  if (loadError || !data) {
    return (
      <SiteShell>
        <div className="container narrow">
          <Alert requestId={loadError?.requestId}>{loadError?.message ?? '사건을 불러오지 못했어요.'}</Alert>
          <div className="row" style={{ marginTop: 16 }}>
            <Link to="/student" className="btn btn--outline"><Icon name="arrow-left" width={17} height={17} /> 사건 목록으로</Link>
          </div>
        </div>
      </SiteShell>
    );
  }

  const flaggedClaimIds = new Set(flags.map((flag) => flag.claimId));
  const quoteIsFine = draft ? containsQuote(sourceById.get(draft.sourceId)?.body ?? '', draft.quote) : false;
  const canSave =
    Boolean(draft?.errorType) &&
    Boolean(draft?.sourceId) &&
    isValidQuoteLength(draft?.quote ?? '') &&
    quoteIsFine;

  return (
    <SiteShell className="desk-page">
      <div className="container desk">
        <div className="desk__top">
          <Link to="/student" className="link-button">
            <Icon name="arrow-left" width={16} height={16} /> 사건 목록
          </Link>
          <div className="desk__saved">
            <span className={`save-dot${saving ? ' is-saving' : ''}`} />
            {saving ? '저장 중…' : '자동 저장됨'}
          </div>
        </div>

        <CaseHeader
          caseNumber={data.case.caseNumber}
          title={data.case.title}
          subtitle={data.case.subtitle}
          outlet={data.case.article.outlet}
          date={data.case.article.date}
          author={data.case.article.author}
          gradeBand={data.case.gradeBand}
          compact
          right={
            <div className="mission-chips">
              <span><Icon name="search" width={15} height={15} /> 오류 {data.mission.errorCount}개</span>
              <span><Icon name="file" width={15} height={15} /> 자료 {data.mission.sourceCount}개</span>
              <span><Icon name="clock" width={15} height={15} /> 약 {data.mission.estimatedMinutes}분</span>
            </div>
          }
        />

        <ReaderToolbar articleText={articleText} sourceText={activeSource?.body} />

        {data.case.gradeBand === 4 ? (
          <div className="grade4-helper">
            <strong>4학년 읽기 도우미</strong>
            <span>① 이상한 문장을 눌러요.</span>
            <span>② 자료에서 같은 내용을 찾아요.</span>
            <span>③ 읽어주기와 낱말 도우미를 써도 돼요.</span>
          </div>
        ) : null}

        {actionError ? <div style={{ marginBottom: 12 }}><Alert requestId={actionError.requestId}>{actionError.message}</Alert></div> : null}
        {notice ? <div className="toast" role="status">{notice}</div> : null}

        <div className="desk-mobile-tabs" role="tablist" aria-label="수사 화면">
          <button type="button" role="tab" aria-selected={mobileTab === 'article'} className={mobileTab === 'article' ? 'is-active' : ''} onClick={() => setMobileTab('article')}>
            <Icon name="file" width={17} height={17} /> 기사
          </button>
          <button type="button" role="tab" aria-selected={mobileTab === 'sources'} className={mobileTab === 'sources' ? 'is-active' : ''} onClick={() => setMobileTab('sources')}>
            <Icon name="folder" width={17} height={17} /> 자료
          </button>
          <button type="button" role="tab" aria-selected={mobileTab === 'notebook'} className={mobileTab === 'notebook' ? 'is-active' : ''} onClick={() => setMobileTab('notebook')}>
            <Icon name="book" width={17} height={17} /> 수첩 {flags.length > 0 ? <span className="tab-count">{flags.length}</span> : null}
          </button>
        </div>

        <div className="desk-grid">
          <section className={`desk-panel desk-panel--article${mobileTab === 'article' ? ' is-mobile-active' : ''}`} aria-label="기사">
            <div className="panel-label">ARTICLE · 가상 신문 기사</div>
            <PaperCard className="article-paper">
              <div className="article-paper__masthead">
                <span className="mono">{data.case.article.outlet}</span>
                <span className="tiny muted">{data.case.article.date}</span>
              </div>
              <h2>{data.case.title}</h2>
              <p className="article-paper__subtitle">{data.case.subtitle}</p>
              <p className="article-paper__byline">{data.case.article.author} 기자</p>
              <ArticleBody
                paragraphs={data.case.article.paragraphs}
                claims={data.case.claims}
                flaggedClaimIds={flaggedClaimIds}
                onClaimClick={openClaim}
              />
              <GlossaryHelper />
              <div className="article-paper__foot">
                <Tag tone="paper">수업용 가상 사건</Tag>
                <span className="tiny muted">클릭 가능한 주장에는 <strong>주장</strong> 배지가 있어요.</span>
              </div>
            </PaperCard>
          </section>

          <div className="desk-side">
            <section className={`desk-panel desk-panel--sources${mobileTab === 'sources' ? ' is-mobile-active' : ''}`} aria-label="자료">
              <div className="panel-label">EVIDENCE · 자료 {data.sources.length}개</div>
              <PaperCard className="source-panel">
                <SourceTabs sources={data.sources} activeId={activeSourceId} onSelect={setActiveSourceId} />
                {activeSource ? (
                  <SourceViewer
                    source={activeSource}
                    index={Math.max(0, activeSourceIndex)}
                    selectedQuote={draft?.sourceId === activeSource.id ? draft.quote : undefined}
                    onQuote={(quote) => {
                      setActiveSourceId(activeSource.id);
                      if (editing && draft) {
                        setDraft({ ...draft, sourceId: activeSource.id, quote });
                      } else {
                        setNotice('자료 문장을 골랐어요. 기사에서 주장을 먼저 클릭해 주세요.');
                      }
                    }}
                  />
                ) : null}
              </PaperCard>
            </section>

            <section className={`desk-panel desk-panel--hint${mobileTab === 'sources' ? ' is-mobile-active' : ''}`} aria-label="부엉 탐정 힌트">
              <div className="panel-label">HINT · 부엉 탐정</div>
              <HintNote hint={hint} hintsRemaining={hintsRemaining} onRequest={requestHint} loading={hintLoading} />
            </section>

            <section className={`desk-panel desk-notebook${mobileTab === 'notebook' ? ' is-mobile-active' : ''}`} aria-label="수사 수첩">
              <div className="panel-label">NOTEBOOK · 수사 수첩</div>
              <PaperCard className="notebook">
                <div className="notebook__head">
                  <div>
                    <strong>표시한 주장 {flags.length}개</strong>
                    <p className="tiny muted">의심 표시 하나에 오류 유형과 근거를 붙여요.</p>
                  </div>
                  <Tag tone="stamp">오류 {data.mission.errorCount}개</Tag>
                </div>
                {flags.length === 0 ? (
                  <div className="notebook__empty">
                    <Icon name="search" width={26} height={26} />
                    <p>기사에서 이상한 주장을 눌러 첫 표시를 만들어 보세요.</p>
                  </div>
                ) : (
                  <ul className="flag-list">
                    {flags.map((flag) => {
                      const claim = claimById.get(flag.claimId);
                      const source = sourceById.get(flag.sourceId);
                      return (
                        <li key={flag.claimId}>
                          <button type="button" className="flag-item" onClick={() => claim && openClaim(claim)}>
                            <span className="flag-item__top">
                              <ErrorTypeBadge type={flag.errorType} small />
                              <span className="tiny muted">{source?.title ?? '자료'}</span>
                            </span>
                            <strong>{claim?.text ?? flag.claimId}</strong>
                            <span className="flag-item__quote">“{flag.quote}”</span>
                            <span className={`flag-item__verdict${normalizeText(flag.verdict).length < 10 ? ' is-missing' : ''}`}>
                              {normalizeText(flag.verdict).length < 10 ? '판정 노트를 더 써 주세요' : flag.verdict}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
                <div className="notebook__foot">
                  <StickerButton
                    variant="primary"
                    block
                    pulse={flags.length > 0}
                    onClick={() => setConfirmOpen(true)}
                    disabled={flags.length === 0}
                    iconAfter="arrow-right"
                  >
                    증거 제출
                  </StickerButton>
                  <p className="tiny muted">제출하면 수정할 수 없어요. 놓친 주장이 있을 수 있으니 한 번 더 확인해요.</p>
                </div>
              </PaperCard>
            </section>
          </div>
        </div>

        <div className="desk-submit-bar">
          <div>
            <strong>{flags.length}개 표시</strong>
            <span className="tiny muted"> · 수첩에서 확인</span>
          </div>
          <button type="button" className="btn btn--primary" onClick={() => setConfirmOpen(true)} disabled={flags.length === 0}>
            증거 제출
          </button>
        </div>
      </div>

      <Modal
        open={Boolean(editing && draft)}
        onClose={closeModal}
        eyebrow={editing ? `CLAIM ${editing.id.toUpperCase()}` : 'EVIDENCE'}
        title="의심 표시 만들기"
        wide
        footer={
          <>
            {flagByClaim.has(draft?.claimId ?? '') ? (
              <button type="button" className="btn btn--ghost btn--danger-text" onClick={deleteFlag} disabled={saving}>
                표시 삭제
              </button>
            ) : <span />}
            <div className="row">
              <button type="button" className="btn btn--ghost" onClick={closeModal} disabled={saving}>취소</button>
              <StickerButton variant="primary" onClick={saveDraft} loading={saving} disabled={!canSave} iconAfter="check">
                표시 저장
              </StickerButton>
            </div>
          </>
        }
      >
        {editing && draft ? (
          <div className="flag-modal">
            <div className="claim-receipt">
              <span className="claim-badge is-flagged">주장</span>
              <p>{editing.text}</p>
            </div>
            {actionError ? <Alert requestId={actionError.requestId}>{actionError.message}</Alert> : null}

            <section className="flag-step">
              <div className="flag-step__head">
                <span className="step-pill">1</span>
                <div>
                  <h3>어떤 오류인가요?</h3>
                  <p className="tiny muted">한 주장에는 오류 유형을 하나만 고릅니다.</p>
                </div>
              </div>
              <ErrorTypePicker
                grade={data.case.gradeBand}
                value={draft.errorType}
                onChange={(type) => setDraft({ ...draft, errorType: type })}
              />
            </section>

            <section className="flag-step">
              <div className="flag-step__head">
                <span className="step-pill">2</span>
                <div>
                  <h3>자료에서 근거 문장을 고르세요</h3>
                  <p className="tiny muted">문장을 누르면 그대로 인용돼요. 10자 이상 200자 이하만 인정해요.</p>
                </div>
              </div>
              <div className="modal-source-picker">
                <SourceTabs
                  sources={data.sources}
                  activeId={draft.sourceId}
                  onSelect={(id) => setDraft({ ...draft, sourceId: id, quote: '' })}
                />
                {(() => {
                  const source = sourceById.get(draft.sourceId);
                  if (!source) return null;
                  return (
                    <SourceViewer
                      source={source}
                      index={Math.max(0, data.sources.findIndex((item) => item.id === source.id))}
                      selectedQuote={draft.quote}
                      onQuote={(quote) => setDraft({ ...draft, quote })}
                    />
                  );
                })()}
              </div>
              <div className="field" style={{ marginTop: 12 }}>
                <label htmlFor="quote-input">인용문</label>
                <textarea
                  id="quote-input"
                  className="textarea"
                  rows={3}
                  value={draft.quote}
                  onChange={(event) => setDraft({ ...draft, quote: event.target.value })}
                  placeholder="자료의 문장을 그대로 붙여 넣어도 돼요."
                  aria-describedby="quote-help"
                />
                <span className={`field__hint${draft.quote && !quoteIsFine ? ' is-error' : ''}`} id="quote-help">
                  {draft.quote
                    ? quoteIsFine
                      ? `자료에 있는 문장이에요. (${normalizeText(draft.quote).length}자)`
                      : '자료 본문에 그대로 있는 문장만 인정해요.'
                    : '자료의 문장을 눌러 주세요.'}
                </span>
              </div>
            </section>

            <section className="flag-step">
              <div className="flag-step__head">
                <span className="step-pill">3</span>
                <div>
                  <h3>왜 틀렸는지 판정 노트를 쓰세요</h3>
                  <p className="tiny muted">“자료에 따르면 …이므로 이 주장은 틀렸다” 형태로 써요.</p>
                </div>
              </div>
              <div className="field">
                <textarea
                  className="textarea"
                  rows={4}
                  maxLength={300}
                  value={draft.verdict}
                  onChange={(event) => setDraft({ ...draft, verdict: event.target.value })}
                  placeholder="예: 자료 1에 따르면 신간 코너만 잠시 멈추고 기존 책 대출은 계속했으므로, '모든 책 대출 중단'은 과장이다."
                  aria-describedby="verdict-help"
                />
                <span className={`field__hint${draft.verdict.length > 0 && draft.verdict.trim().length < 10 ? ' is-error' : ''}`} id="verdict-help">
                  {draft.verdict.trim().length}/300 · 제출할 때는 10자 이상 필요해요.
                </span>
              </div>
            </section>
          </div>
        ) : null}
      </Modal>

      <Modal
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        eyebrow="FINAL CHECK"
        title="이대로 제출할까요?"
        footer={
          <>
            <button type="button" className="btn btn--ghost" onClick={() => setConfirmOpen(false)} disabled={submitting}>
              조금 더 볼게요
            </button>
            <StickerButton variant="primary" onClick={submit} loading={submitting} pulse iconAfter="arrow-right">
              최종 제출
            </StickerButton>
          </>
        }
      >
        <p className="muted" style={{ marginBottom: 14 }}>
          제출하면 표시와 판정을 수정할 수 없어요. <strong>놓친 주장이 있을 수 있으니</strong> 기사와 자료를 한 번 더 비교해 보세요.
        </p>
        <ul className="submit-list">
          {flags.map((flag) => {
            const claim = claimById.get(flag.claimId);
            const source = sourceById.get(flag.sourceId);
            return (
              <li key={flag.claimId}>
                <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                  <ErrorTypeBadge type={flag.errorType} small />
                  <Tag tone="paper">{source?.title ?? '자료'}</Tag>
                </div>
                <strong>{claim?.text}</strong>
                <span className="tiny muted">“{flag.quote}”</span>
                {normalizeText(flag.verdict).length < 10 ? (
                  <span className="tiny" style={{ color: 'var(--danger)' }}>판정 노트가 10자보다 짧아요.</span>
                ) : null}
              </li>
            );
          })}
        </ul>
        <div className="alert alert--sun" style={{ marginTop: 14 }}>
          <Icon name="search" width={18} height={18} />
          <div>표시한 주장 {flags.length}개 · 사건의 오류는 {data.mission.errorCount}개예요. 모두 찾았는지 확인해 보세요.</div>
        </div>
      </Modal>
    </SiteShell>
  );
}
