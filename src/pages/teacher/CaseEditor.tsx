import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { SiteShell } from '../../components/layout/SiteShell';
import { Alert } from '../../components/ui/Alert';
import { Icon } from '../../components/ui/Icon';
import { PaperCard } from '../../components/ui/PaperCard';
import { StickerButton } from '../../components/ui/StickerButton';
import { Tag } from '../../components/ui/Tag';
import { LoadingScreen } from '../../components/ui/Loading';
import { ArticleBody } from '../../components/case/ArticleBody';
import { api } from '../../lib/functions';
import { AppError, toAppError } from '../../lib/errors';
import { GRADE_LABEL, RELIABILITY_LABEL, SOURCE_TYPE_LABEL } from '../../lib/format';
import { errorTypesForGrade, type AnswerClaim, type Article, type CaseReviewGetResponse, type CaseSource, type Claim, type FactCase, type Hint, type SourceType } from '../../../shared/contracts/case';
import { validateCaseBundle } from '../../../shared/scoring';

type EditorTab = 'article' | 'sources' | 'answers' | 'hints';

interface Draft {
  case: {
    title: string;
    subtitle: string;
    topic: string;
    estimatedMinutes: number;
    article: Article;
    claims: Claim[];
  };
  sources: CaseSource[];
  answerKey: {
    claims: AnswerClaim[];
    hints: Hint[];
  };
}

function cloneDraft(bundle: CaseReviewGetResponse): Draft {
  return {
    case: {
      title: bundle.case.title,
      subtitle: bundle.case.subtitle,
      topic: bundle.case.topic,
      estimatedMinutes: bundle.case.estimatedMinutes,
      article: {
        ...bundle.case.article,
        paragraphs: bundle.case.article.paragraphs.map((paragraph) => ({ ...paragraph })),
      },
      claims: bundle.case.claims.map((claim) => ({ ...claim })),
    },
    sources: bundle.sources.map((source) => ({ ...source })),
    answerKey: {
      claims: bundle.answerKey.claims.map((answer) => ({
        ...answer,
        evidence: answer.evidence.map((evidence) => ({
          ...evidence,
          acceptableQuotes: [...evidence.acceptableQuotes],
        })),
      })),
      hints: [...bundle.answerKey.hints].sort((a, b) => a.level - b.level).map((hint) => ({ ...hint })),
    },
  };
}

export function CaseEditor() {
  const { caseId = '' } = useParams();
  const navigate = useNavigate();
  const [bundle, setBundle] = useState<CaseReviewGetResponse | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [tab, setTab] = useState<EditorTab>('article');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<AppError | null>(null);
  const [saveError, setSaveError] = useState<AppError | null>(null);
  const [saving, setSaving] = useState(false);
  const [unlocking, setUnlocking] = useState(false);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const result = await api.caseReviewGet({ caseId });
        if (!active) return;
        setBundle(result);
        setDraft(cloneDraft(result));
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

  const validation = useMemo(() => {
    if (!bundle || !draft) return null;
    const factCase: FactCase = {
      ...bundle.case,
      ...draft.case,
      sourceCount: draft.sources.length,
    };
    const answerKey = {
      ...bundle.answerKey,
      claims: draft.answerKey.claims,
      hints: draft.answerKey.hints,
    };
    return validateCaseBundle(factCase, draft.sources, answerKey);
  }, [bundle, draft]);

  const allowedTypes = useMemo(
    () => (bundle ? errorTypesForGrade(bundle.case.gradeBand) : []),
    [bundle],
  );

  function patchCase(patch: Partial<Draft['case']>) {
    setDraft((current) => (current ? { ...current, case: { ...current.case, ...patch } } : current));
  }

  function patchArticle(patch: Partial<Article>) {
    setDraft((current) =>
      current
        ? { ...current, case: { ...current.case, article: { ...current.case.article, ...patch } } }
        : current,
    );
  }

  function patchParagraph(id: string, text: string) {
    setDraft((current) =>
      current
        ? {
            ...current,
            case: {
              ...current.case,
              article: {
                ...current.case.article,
                paragraphs: current.case.article.paragraphs.map((paragraph) =>
                  paragraph.id === id ? { ...paragraph, text } : paragraph,
                ),
              },
            },
          }
        : current,
    );
  }

  function patchClaim(id: string, patch: Partial<Claim>) {
    setDraft((current) =>
      current
        ? {
            ...current,
            case: {
              ...current.case,
              claims: current.case.claims.map((claim) => (claim.id === id ? { ...claim, ...patch } : claim)),
            },
          }
        : current,
    );
  }

  function patchSource(index: number, patch: Partial<CaseSource>) {
    setDraft((current) =>
      current
        ? {
            ...current,
            sources: current.sources.map((source, sourceIndex) =>
              sourceIndex === index ? { ...source, ...patch } : source,
            ),
          }
        : current,
    );
  }

  function patchAnswer(claimId: string, patch: Partial<AnswerClaim>) {
    setDraft((current) =>
      current
        ? {
            ...current,
            answerKey: {
              ...current.answerKey,
              claims: current.answerKey.claims.map((answer) =>
                answer.claimId === claimId ? { ...answer, ...patch } : answer,
              ),
            },
          }
        : current,
    );
  }

  function setFalse(claimId: string, isFalse: boolean) {
    const answer = draft?.answerKey.claims.find((item) => item.claimId === claimId);
    const defaultType = allowedTypes[0]?.code ?? 'factual_error';
    patchAnswer(claimId, {
      isFalse,
      errorType: isFalse ? (answer?.errorType ?? defaultType) : null,
      evidence:
        isFalse && (!answer || answer.evidence.length === 0) && draft?.sources[0]
          ? [{ sourceId: draft.sources[0].id, quote: '', acceptableQuotes: [] }]
          : answer?.evidence ?? [],
    });
  }

  function patchEvidence(claimId: string, index: number, patch: Partial<AnswerClaim['evidence'][number]>) {
    const answer = draft?.answerKey.claims.find((item) => item.claimId === claimId);
    if (!answer) return;
    patchAnswer(claimId, {
      evidence: answer.evidence.map((evidence, evidenceIndex) =>
        evidenceIndex === index ? { ...evidence, ...patch } : evidence,
      ),
    });
  }

  function addEvidence(claimId: string) {
    const answer = draft?.answerKey.claims.find((item) => item.claimId === claimId);
    if (!answer || answer.evidence.length >= 4 || !draft?.sources[0]) return;
    patchAnswer(claimId, {
      evidence: [...answer.evidence, { sourceId: draft.sources[0].id, quote: '', acceptableQuotes: [] }],
    });
  }

  function removeEvidence(claimId: string, index: number) {
    const answer = draft?.answerKey.claims.find((item) => item.claimId === claimId);
    if (!answer) return;
    patchAnswer(claimId, {
      evidence: answer.evidence.filter((_evidence, evidenceIndex) => evidenceIndex !== index),
    });
  }

  function patchHint(level: 1 | 2 | 3, text: string) {
    setDraft((current) =>
      current
        ? {
            ...current,
            answerKey: {
              ...current.answerKey,
              hints: current.answerKey.hints.map((hint) => (hint.level === level ? { ...hint, text } : hint)),
            },
          }
        : current,
    );
  }

  async function unlockForEditing() {
    if (!bundle) return;
    setUnlocking(true);
    setSaveError(null);
    try {
      await api.casePublish({ caseId, publish: false });
      const result = await api.caseReviewGet({ caseId });
      setBundle(result);
      setDraft(cloneDraft(result));
    } catch (caught) {
      setSaveError(toAppError(caught));
    } finally {
      setUnlocking(false);
    }
  }

  async function save() {
    if (!draft) return;
    setSaving(true);
    setSaveError(null);
    try {
      await api.caseUpdate({
        caseId,
        case: draft.case,
        sources: draft.sources,
        answerKey: draft.answerKey,
      });
      navigate(`/teacher/cases/${caseId}`, { replace: true });
    } catch (caught) {
      setSaveError(toAppError(caught));
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <SiteShell>
        <LoadingScreen label="수정할 사건 파일을 펼치고 있어요" />
      </SiteShell>
    );
  }

  if (loadError || !bundle || !draft) {
    return (
      <SiteShell>
        <div className="container narrow">
          <Alert requestId={loadError?.requestId}>{loadError?.message ?? '사건 파일을 불러오지 못했어요.'}</Alert>
          <Link to="/teacher/cases" className="btn btn--outline" style={{ marginTop: 16 }}>사건 파일로</Link>
        </div>
      </SiteShell>
    );
  }

  if (bundle.case.status === 'published') {
    return (
      <SiteShell>
        <div className="container narrow">
          <PaperCard tint="sun" className="empty-state">
            <Icon name="lock" width={32} height={32} />
            <h1>공개 중인 사건은 바로 수정할 수 없어요</h1>
            <p>학생에게 공개된 사건을 먼저 보관한 뒤 수정해 주세요. 수정이 끝나면 다시 공개할 수 있습니다.</p>
            {saveError ? <Alert requestId={saveError.requestId}>{saveError.message}</Alert> : null}
            <div className="row">
              <button type="button" className="btn btn--primary" onClick={() => void unlockForEditing()} disabled={unlocking}>
                {unlocking ? '보관하는 중…' : '보관하고 수정하기'}
              </button>
              <Link to={`/teacher/cases/${caseId}`} className="btn btn--outline">검토 화면으로</Link>
            </div>
          </PaperCard>
        </div>
      </SiteShell>
    );
  }

  return (
    <SiteShell>
      <div className="container editor-page">
        <div className="desk__top">
          <Link to={`/teacher/cases/${caseId}`} className="link-button">
            <Icon name="arrow-left" width={16} height={16} /> 사건 검토
          </Link>
          <span className="tiny muted">저장하면 검토 대기로 돌아갑니다.</span>
        </div>

        <header className="page-head editor-head">
          <div>
            <span className="eyebrow">CASE EDITOR · {bundle.case.caseNumber}</span>
            <h1>사건 수정</h1>
            <p className="muted">{GRADE_LABEL[bundle.case.gradeBand]} · {bundle.case.status === 'archived' ? '보관됨' : '검토 대기'} · 저장 후 품질 검사를 다시 실행하세요.</p>
          </div>
          <Tag tone={bundle.case.status === 'archived' ? 'muted' : 'sun'}>
            {bundle.case.status === 'archived' ? '보관' : '검토 대기'}
          </Tag>
        </header>

        {saveError ? <div style={{ marginBottom: 12 }}><Alert requestId={saveError.requestId}>{saveError.message}</Alert></div> : null}

        <div className="editor-tabs" role="tablist" aria-label="수정 항목">
          {([
            ['article', '기사'],
            ['sources', '자료'],
            ['answers', '답안 키'],
            ['hints', '힌트'],
          ] as [EditorTab, string][]).map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={tab === key}
              className={tab === key ? 'is-active' : ''}
              onClick={() => setTab(key)}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="editor-grid">
          <div className="editor-main">
            {tab === 'article' ? (
              <>
                <PaperCard className="editor-card">
                  <h2>기본 정보</h2>
                  <div className="editor-fields">
                    <label className="field">
                      <span>제목</span>
                      <input className="input" value={draft.case.title} onChange={(event) => patchCase({ title: event.target.value })} />
                    </label>
                    <label className="field">
                      <span>부제</span>
                      <input className="input" value={draft.case.subtitle} onChange={(event) => patchCase({ subtitle: event.target.value })} />
                    </label>
                    <label className="field">
                      <span>주제</span>
                      <input className="input" value={draft.case.topic} onChange={(event) => patchCase({ topic: event.target.value })} />
                    </label>
                    <label className="field">
                      <span>예상 시간(분)</span>
                      <input className="input" type="number" min={15} max={60} value={draft.case.estimatedMinutes} onChange={(event) => patchCase({ estimatedMinutes: Number(event.target.value) })} />
                    </label>
                  </div>
                  <div className="editor-fields editor-fields--three">
                    <label className="field"><span>발행처</span><input className="input" value={draft.case.article.outlet} onChange={(event) => patchArticle({ outlet: event.target.value })} /></label>
                    <label className="field"><span>날짜</span><input className="input" value={draft.case.article.date} onChange={(event) => patchArticle({ date: event.target.value })} /></label>
                    <label className="field"><span>기자</span><input className="input" value={draft.case.article.author} onChange={(event) => patchArticle({ author: event.target.value })} /></label>
                  </div>
                </PaperCard>

                <PaperCard className="editor-card">
                  <div className="row row--between">
                    <h2>기사 문단</h2>
                    <Tag tone="paper">{draft.case.article.paragraphs.length}개 문단</Tag>
                  </div>
                  <div className="editor-list">
                    {draft.case.article.paragraphs.map((paragraph, index) => (
                      <label key={paragraph.id} className="field editor-paragraph">
                        <span>{index + 1}문단 <span className="mono">{paragraph.id}</span></span>
                        <textarea className="textarea" rows={3} value={paragraph.text} onChange={(event) => patchParagraph(paragraph.id, event.target.value)} />
                      </label>
                    ))}
                  </div>
                </PaperCard>

                <PaperCard className="editor-card">
                  <div className="row row--between">
                    <h2>주장 문장</h2>
                    <Tag tone="paper">{draft.case.claims.length}개 주장</Tag>
                  </div>
                  <p className="tiny muted">주장 문장은 해당 문단 안에 글자 그대로 포함되어야 합니다.</p>
                  <div className="editor-list">
                    {draft.case.claims.map((claim, index) => (
                      <div key={claim.id} className="editor-claim-row">
                        <div className="editor-claim-row__num">{index + 1}</div>
                        <div className="editor-claim-row__body">
                          <label className="field">
                            <span>주장 문장 <span className="mono">{claim.id}</span></span>
                            <input className="input" value={claim.text} onChange={(event) => patchClaim(claim.id, { text: event.target.value })} />
                          </label>
                          <label className="field">
                            <span>문단</span>
                            <select className="input" value={claim.paragraphId} onChange={(event) => patchClaim(claim.id, { paragraphId: event.target.value })}>
                              {draft.case.article.paragraphs.map((paragraph) => (
                                <option key={paragraph.id} value={paragraph.id}>{paragraph.id}</option>
                              ))}
                            </select>
                          </label>
                        </div>
                      </div>
                    ))}
                  </div>
                </PaperCard>

                <PaperCard className="article-paper editor-preview">
                  <span className="eyebrow">PREVIEW</span>
                  <h2>{draft.case.title}</h2>
                  <p className="article-paper__subtitle">{draft.case.subtitle}</p>
                  <ArticleBody paragraphs={draft.case.article.paragraphs} claims={draft.case.claims} readOnly />
                </PaperCard>
              </>
            ) : null}

            {tab === 'sources' ? (
              <div className="editor-list">
                {draft.sources.map((source, index) => (
                  <PaperCard key={source.id} className="editor-card">
                    <div className="row row--between">
                      <h2>자료 {index + 1} <span className="mono">{source.id}</span></h2>
                      <Tag tone={source.reliability === 'primary' ? 'teal' : 'paper'}>{RELIABILITY_LABEL[source.reliability]}</Tag>
                    </div>
                    <div className="editor-fields editor-fields--three">
                      <label className="field"><span>유형</span><select className="input" value={source.type} onChange={(event) => patchSource(index, { type: event.target.value as SourceType })}>{Object.entries(SOURCE_TYPE_LABEL).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
                      <label className="field"><span>발행처</span><input className="input" value={source.publisher} onChange={(event) => patchSource(index, { publisher: event.target.value })} /></label>
                      <label className="field"><span>날짜</span><input className="input" value={source.date} onChange={(event) => patchSource(index, { date: event.target.value })} /></label>
                    </div>
                    <label className="field"><span>제목</span><input className="input" value={source.title} onChange={(event) => patchSource(index, { title: event.target.value })} /></label>
                    <label className="field">
                      <div className="row row--between">
                        <span>본문</span>
                        <span className="tiny muted">{source.body.length.toLocaleString('ko-KR')} / 2,000자</span>
                      </div>
                      <textarea
                        className="textarea"
                        rows={6}
                        value={source.body}
                        onChange={(event) => patchSource(index, { body: event.target.value.slice(0, 2000) })}
                        maxLength={2000}
                      />
                    </label>
                    <label className="field"><span>신뢰도</span><select className="input" value={source.reliability} onChange={(event) => patchSource(index, { reliability: event.target.value as CaseSource['reliability'] })}><option value="primary">1차 자료</option><option value="secondary">2차 자료</option><option value="opinion">의견 자료</option></select></label>
                  </PaperCard>
                ))}
              </div>
            ) : null}

            {tab === 'answers' ? (
              <div className="editor-list">
                {draft.case.claims.map((claim) => {
                  const answer = draft.answerKey.claims.find((item) => item.claimId === claim.id);
                  if (!answer) return null;
                  return (
                    <PaperCard key={claim.id} className="editor-card">
                      <div className="row row--between">
                        <div>
                          <span className="eyebrow">CLAIM {claim.id}</span>
                          <h2>{claim.text}</h2>
                        </div>
                        <div className="segmented">
                          <button type="button" className={!answer.isFalse ? 'is-active' : ''} onClick={() => setFalse(claim.id, false)}>참</button>
                          <button type="button" className={answer.isFalse ? 'is-active' : ''} onClick={() => setFalse(claim.id, true)}>거짓</button>
                        </div>
                      </div>
                      {answer.isFalse ? (
                        <label className="field">
                          <span>오류 유형</span>
                          <select className="input" value={answer.errorType ?? allowedTypes[0]?.code ?? ''} onChange={(event) => patchAnswer(claim.id, { errorType: event.target.value as AnswerClaim['errorType'] })}>
                            {allowedTypes.map((type) => <option key={type.code} value={type.code}>{type.label}</option>)}
                          </select>
                        </label>
                      ) : null}
                      <label className="field">
                        <span>해설</span>
                        <textarea className="textarea" rows={3} value={answer.explanation} onChange={(event) => patchAnswer(claim.id, { explanation: event.target.value })} />
                      </label>
                      <div className="editor-evidence-head">
                        <strong className="small">근거 {answer.isFalse ? '자료' : '(선택)'}</strong>
                        <button type="button" className="btn btn--sm btn--outline" onClick={() => addEvidence(claim.id)} disabled={answer.evidence.length >= 4}>근거 추가</button>
                      </div>
                      {answer.evidence.map((evidence, index) => (
                        <div key={`${claim.id}-${index}`} className="editor-evidence">
                          <div className="editor-fields editor-fields--two">
                            <label className="field">
                              <span>자료</span>
                              <select className="input" value={evidence.sourceId} onChange={(event) => patchEvidence(claim.id, index, { sourceId: event.target.value })}>
                                {draft.sources.map((source) => <option key={source.id} value={source.id}>{source.id} · {source.title}</option>)}
                              </select>
                            </label>
                            <label className="field">
                              <span>정확한 인용문</span>
                              <textarea className="textarea" rows={2} value={evidence.quote} onChange={(event) => patchEvidence(claim.id, index, { quote: event.target.value })} />
                            </label>
                          </div>
                          <label className="field">
                            <span>허용 인용문 <span className="tiny muted">한 줄에 하나</span></span>
                            <textarea className="textarea" rows={2} value={evidence.acceptableQuotes.join('\n')} onChange={(event) => patchEvidence(claim.id, index, { acceptableQuotes: event.target.value.split('\n').map((item) => item.trim()).filter(Boolean) })} />
                          </label>
                          <button type="button" className="link-button" onClick={() => removeEvidence(claim.id, index)}>근거 삭제</button>
                        </div>
                      ))}
                      {answer.isFalse && answer.evidence.length === 0 ? (
                        <p className="tiny" style={{ color: 'var(--danger)' }}>거짓 주장에는 근거 자료가 필요합니다.</p>
                      ) : null}
                    </PaperCard>
                  );
                })}
              </div>
            ) : null}

            {tab === 'hints' ? (
              <PaperCard className="editor-card">
                <h2>3단계 힌트</h2>
                <p className="tiny muted">정답 문장이나 정답 오류 유형을 직접 말하지 마세요.</p>
                <div className="editor-list">
                  {[1, 2, 3].map((level) => {
                    const hint = draft.answerKey.hints.find((item) => item.level === level);
                    return (
                      <label key={level} className="field">
                        <span>힌트 {level}</span>
                        <textarea className="textarea" rows={3} value={hint?.text ?? ''} onChange={(event) => patchHint(level as 1 | 2 | 3, event.target.value)} />
                      </label>
                    );
                  })}
                </div>
              </PaperCard>
            ) : null}
          </div>

          <aside className="editor-side">
            <PaperCard className={`editor-validation${validation?.ok ? ' is-ok' : ' is-warn'}`}>
              <div className="row row--between">
                <h2>저장 전 검증</h2>
                <Icon name={validation?.ok ? 'check-circle' : 'alert'} width={21} height={21} />
              </div>
              {validation?.ok ? (
                <p className="tiny muted">기사·자료·답안의 기본 검증을 통과했습니다.</p>
              ) : (
                <ul>
                  {validation?.issues.slice(0, 8).map((issue) => <li key={issue}>{issue}</li>)}
                  {validation && validation.issues.length > 8 ? <li>외 {validation.issues.length - 8}개</li> : null}
                </ul>
              )}
              <p className="tiny muted">검증 문제가 있어도 저장할 수 있어요. 공개하려면 문제를 해결해야 합니다.</p>
            </PaperCard>

            <PaperCard className="editor-save-card">
              <strong>수정 내용을 저장할까요?</strong>
              <p className="tiny muted">저장하면 검토 대기 상태가 되고, 기존 품질 검사 결과는 새로 계산됩니다.</p>
              <StickerButton variant="primary" block pulse onClick={save} loading={saving} iconAfter="check">
                수정 저장
              </StickerButton>
              <Link to={`/teacher/cases/${caseId}`} className="btn btn--ghost btn--block">취소</Link>
            </PaperCard>
          </aside>
        </div>
      </div>
    </SiteShell>
  );
}
