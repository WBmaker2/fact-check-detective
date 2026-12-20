import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { SiteShell } from '../../components/layout/SiteShell';
import { Alert } from '../../components/ui/Alert';
import { Icon, type IconName } from '../../components/ui/Icon';
import { PaperCard } from '../../components/ui/PaperCard';
import { StickerButton } from '../../components/ui/StickerButton';
import { Tag } from '../../components/ui/Tag';
import { useAuth } from '../../app/providers';
import { api } from '../../lib/functions';
import { AppError, toAppError } from '../../lib/errors';
import { MAX_TEXT_LENGTH } from '../../lib/extractDocument';
import { SourceFileInput } from '../../components/teacher/SourceFileInput';
import { SourceLibraryPanel } from '../../components/teacher/SourceLibraryPanel';
import { saveTeacherSource } from '../../lib/sourceLibrary';
import { isEmulatorMode, loadGeminiKey } from '../../lib/geminiKey';
import { errorTypesForGrade, type Difficulty, type ErrorType, type GradeBand, type TeacherSourceInput } from '../../../shared/contracts/case';
import { GRADE_LABEL, SOURCE_TYPE_LABEL } from '../../lib/format';

interface BuilderSource extends TeacherSourceInput {
  /** 브라우저에서 고른 파일을 표시하기 위한 값. 서버로는 보내지 않는다. */
  fileKey?: string;
}

function emptySource(): BuilderSource {
  return {
    type: 'notice',
    title: '',
    publisher: '',
    date: '2026-11-01',
    reliability: 'primary',
    body: '',
  };
}

const TOPIC_EXAMPLES = [
  '우리 학교 급식이 바뀌었다',
  '동네 축제가 사라진다?',
  '새 스마트폰이 공부에 도움이 된다?',
  '우리 시의 재활용률이 1위다',
  'AI가 쓴 숙제가 더 좋은 점수를 받았다',
];

function defaultsForGrade(grade: GradeBand): { difficulty: Difficulty; sourceCount: 3 | 4 | 5; errorTypes: ErrorType[] } {
  if (grade === 4) {
    return { difficulty: 'trainee', sourceCount: 3, errorTypes: ['factual_error', 'fabricated_quote'] };
  }
  if (grade === 5) {
    return {
      difficulty: 'investigator',
      sourceCount: 4,
      errorTypes: ['source_distortion', 'factual_error', 'false_causation'],
    };
  }
  return {
    difficulty: 'ace',
    sourceCount: 5,
    errorTypes: ['source_distortion', 'outdated_info', 'selection_bias', 'false_causation'],
  };
}

export function CaseBuilder() {
  const { profile } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const queryGrade = Number(searchParams.get('grade'));
  const initialGrade: GradeBand = queryGrade === 4 || queryGrade === 6 ? queryGrade : 5;
  const initial = defaultsForGrade(initialGrade);

  const [mode, setMode] = useState<'topic' | 'sources'>('topic');
  const [teacherSources, setTeacherSources] = useState<BuilderSource[]>([emptySource(), emptySource(), emptySource()]);
  const [rightsConfirmed, setRightsConfirmed] = useState(false);
  const [topic, setTopic] = useState(searchParams.get('topic') ?? '');
  const [grade, setGrade] = useState<GradeBand>(initialGrade);
  const [difficulty, setDifficulty] = useState<Difficulty>(initial.difficulty);
  const [sourceCount, setSourceCount] = useState<3 | 4 | 5>(initial.sourceCount);
  const [errorTypes, setErrorTypes] = useState<ErrorType[]>(initial.errorTypes);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<AppError | null>(null);
  const [libraryRefreshKey, setLibraryRefreshKey] = useState(0);
  const [libraryNotice, setLibraryNotice] = useState('');
  const [savingLibraryIndex, setSavingLibraryIndex] = useState<number | null>(null);

  useEffect(() => {
    if (!profile?.classroomId) navigate('/teacher', { replace: true });
  }, [profile?.classroomId, navigate]);

  useEffect(() => {
    if (!libraryNotice) return;
    const timer = window.setTimeout(() => setLibraryNotice(''), 2600);
    return () => window.clearTimeout(timer);
  }, [libraryNotice]);

  function changeGrade(next: GradeBand) {
    const preset = defaultsForGrade(next);
    setGrade(next);
    setDifficulty(preset.difficulty);
    setSourceCount(preset.sourceCount);
    setErrorTypes(preset.errorTypes);
  }

  function toggleType(type: ErrorType) {
    setErrorTypes((current) => {
      if (current.includes(type)) return current.filter((item) => item !== type);
      if (current.length >= 4) return current;
      return [...current, type];
    });
  }

  function updateSource(index: number, patch: Partial<TeacherSourceInput>) {
    setTeacherSources((current) =>
      current.map((source, sourceIndex) => (sourceIndex === index ? { ...source, ...patch } : source)),
    );
  }

  function addSource() {
    setTeacherSources((current) => (current.length >= 5 ? current : [...current, emptySource()]));
  }

  function removeSource(index: number) {
    setTeacherSources((current) => (current.length <= 2 ? current : current.filter((_source, sourceIndex) => sourceIndex !== index)));
  }

  function addExtractedSource(source: TeacherSourceInput, fileKey: string) {
    setError(null);
    setTeacherSources((current) => {
      const emptyIndex = current.findIndex((item) => !item.body.trim());
      const nextSource: BuilderSource = { ...source, fileKey };
      if (emptyIndex >= 0) {
        return current.map((item, index) => (index === emptyIndex ? nextSource : item));
      }
      return current.length >= 5 ? current : [...current, nextSource];
    });
  }

  async function saveToLibrary(index: number) {
    const source = teacherSources[index];
    if (!profile) return;
    if (!source.title.trim() || !source.publisher.trim() || source.body.trim().length < 40) {
      setError(new AppError({ code: 'INVALID_INPUT', message: '제목·발행처와 40자 이상의 본문을 먼저 채워 주세요.' }));
      return;
    }
    setSavingLibraryIndex(index);
    try {
      await saveTeacherSource(profile.uid, profile.classroomId, source);
      setLibraryRefreshKey((current) => current + 1);
      setLibraryNotice(`“${source.title.trim()}”을(를) 자료 라이브러리에 저장했어요.`);
    } catch {
      setError(new AppError({ code: 'INTERNAL', message: '자료 라이브러리에 저장하지 못했어요. 잠시 뒤 다시 시도해 주세요.' }));
    } finally {
      setSavingLibraryIndex(null);
    }
  }

  function focusManualEntry() {
    let emptyIndex = teacherSources.findIndex((source) => !source.body.trim());
    if (emptyIndex === -1) {
      if (teacherSources.length >= 5) {
        setError(new AppError({ code: 'INVALID_INPUT', message: '자료가 5개라 더 넣을 수 없어요. 기존 자료를 빼고 붙여넣어 주세요.' }));
        return;
      }
      emptyIndex = teacherSources.length;
      setTeacherSources((current) => [...current, emptySource()]);
    }
    window.setTimeout(() => {
      const element = document.getElementById(`source-body-${emptyIndex}`);
      element?.scrollIntoView({ block: 'center' });
      (element as HTMLTextAreaElement | null)?.focus();
    }, 60);
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    if (topic.trim().length < 2) {
      setError(new AppError({ code: 'INVALID_INPUT', message: '주제를 2글자 이상 적어 주세요.' }));
      return;
    }
    if (errorTypes.length < 2) {
      setError(new AppError({ code: 'INVALID_INPUT', message: '오류 유형을 2가지 이상 골라 주세요.' }));
      return;
    }
    if (mode === 'sources') {
      if (teacherSources.length < 2) {
        setError(new AppError({ code: 'INVALID_INPUT', message: '자료를 2개 이상 넣어 주세요.' }));
        return;
      }
      const invalid = teacherSources.find(
        (source) =>
          !source.title.trim() ||
          !source.publisher.trim() ||
          source.body.trim().length < 40 ||
          source.body.trim().length > MAX_TEXT_LENGTH,
      );
      if (invalid) {
        setError(new AppError({ code: 'INVALID_INPUT', message: '자료마다 제목·발행처와 40자 이상 2,000자 이하의 본문을 넣어 주세요.' }));
        return;
      }
      if (!rightsConfirmed) {
        setError(new AppError({ code: 'INVALID_INPUT', message: '자료 사용 권한과 개인정보 확인에 동의해 주세요.' }));
        return;
      }
    }
    setSubmitting(true);
    try {
      const result = await api.caseGenerate({
        mode,
        topic: topic.trim(),
        grade,
        difficulty,
        sourceCount: mode === 'sources' ? (teacherSources.length as 2 | 3 | 4 | 5) : sourceCount,
        errorTypes,
        geminiApiKey: profile ? loadGeminiKey(profile.uid) || undefined : undefined,
        ...(mode === 'sources'
          ? {
              teacherSources: teacherSources.map((source) => ({
                type: source.type,
                title: source.title,
                publisher: source.publisher,
                date: source.date,
                reliability: source.reliability,
                body: source.body,
              })),
            }
          : {}),
      });
      navigate(`/teacher/cases/${result.caseId}`, { replace: true });
    } catch (caught) {
      setError(toAppError(caught));
    } finally {
      setSubmitting(false);
    }
  }

  const options = errorTypesForGrade(grade);
  const visibleSourceCount = mode === 'sources' ? teacherSources.length : sourceCount;
  const filledSourceCount = teacherSources.filter((source) => source.body.trim().length > 0).length;
  const remainingFileSlots = Math.max(0, 5 - filledSourceCount);
  const existingFileKeys = teacherSources
    .map((source) => source.fileKey)
    .filter((key): key is string => Boolean(key));
  const geminiConnected = Boolean(loadGeminiKey(profile?.uid));
  const emulator = isEmulatorMode();

  return (
    <SiteShell>
      <div className="container builder-page">
        <header className="page-head">
          <div>
            <span className="eyebrow">CASE FACTORY · AI DRAFT</span>
            <h1>새 사건 만들기</h1>
            <p className="muted">주제와 학년을 정하면 AI가 기사·자료·답안 키 초안을 만듭니다. 공개는 교사가 결정해요.</p>
          </div>
          <Link to="/teacher/cases" className="btn btn--outline">
            <Icon name="arrow-left" width={17} height={17} /> 사건 파일
          </Link>
        </header>

        {error ? <div style={{ marginBottom: 14 }}><Alert requestId={error.requestId}>{error.message}</Alert></div> : null}
        {!geminiConnected && !emulator ? (
          <div style={{ marginBottom: 14 }}>
            <Alert variant="sun">
              Gemini API 키가 연결되지 않았어요. <Link to="/teacher/settings">설정에서 내 Gemini 키 연결</Link>을 하면 AI가 사건 초안을 만들 수 있어요.
            </Alert>
          </div>
        ) : null}

        <div className="builder-grid">
          <PaperCard className="builder-card">
            <form className="stack" onSubmit={handleSubmit}>
              <div className="builder-mode-tabs" role="tablist" aria-label="사건 만들기 방식">
                <button type="button" role="tab" aria-selected={mode === 'topic'} className={mode === 'topic' ? 'is-active' : ''} onClick={() => setMode('topic')}>
                  <Icon name="sparkle" width={17} height={17} /> 주제로 만들기
                </button>
                <button type="button" role="tab" aria-selected={mode === 'sources'} className={mode === 'sources' ? 'is-active' : ''} onClick={() => setMode('sources')}>
                  <Icon name="upload" width={17} height={17} /> 내 자료로 만들기
                </button>
              </div>
              <p className="tiny muted">
                {mode === 'topic'
                  ? '주제만 정하면 AI가 가상의 기사·자료·답안 키를 만듭니다.'
                  : '교사가 붙여넣거나 PDF·DOCX·HWP·HWPX에서 추출한 자료만 사용해 기사와 답안 키를 만듭니다.'}
              </p>
              <div className="field">
                <label htmlFor="topic">{mode === 'sources' ? '수업 주제' : '주제'}</label>
                <input
                  id="topic"
                  className="input"
                  value={topic}
                  onChange={(event) => setTopic(event.target.value)}
                  placeholder="예: 우리 학교 급식이 바뀌었다"
                  maxLength={80}
                  required
                />
                <span className="field__hint">실제 인물·단체·정치·종교·의료 소재는 사용할 수 없어요.</span>
              </div>
              {mode === 'topic' ? (
                <div className="topic-chips">
                  {TOPIC_EXAMPLES.map((example) => (
                    <button key={example} type="button" className="chip" onClick={() => setTopic(example)}>
                      {example}
                    </button>
                  ))}
                </div>
              ) : null}

              <div className="field">
                <label>학년</label>
                <div className="grade-picker grade-picker--compact">
                  {([4, 5, 6] as GradeBand[]).map((item) => (
                    <button
                      key={item}
                      type="button"
                      className={`grade-option${grade === item ? ' is-selected' : ''}`}
                      onClick={() => changeGrade(item)}
                    >
                      <strong>{GRADE_LABEL[item]}</strong>
                      <small>자료 {defaultsForGrade(item).sourceCount}개</small>
                    </button>
                  ))}
                </div>
              </div>

              {mode === 'topic' ? (
                <div className="field">
                  <label>자료 수</label>
                  <div className="segmented">
                    {([3, 4, 5] as const).map((count) => (
                      <button
                        key={count}
                        type="button"
                        className={sourceCount === count ? 'is-active' : ''}
                        onClick={() => setSourceCount(count)}
                        disabled={grade === 4 && count !== 3}
                      >
                        {count}개
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="field">
                  <div className="row row--between">
                    <label>내 자료 {teacherSources.length}개</label>
                    <button type="button" className="btn btn--sm btn--outline" onClick={addSource} disabled={teacherSources.length >= 5}>
                      <Icon name="plus" width={15} height={15} /> 자료 추가
                    </button>
                  </div>
                  <div className="source-builder">
                    {libraryNotice ? <p className="tiny source-library__notice" role="status">{libraryNotice}</p> : null}
                    {profile ? (
                      <SourceLibraryPanel
                        teacherId={profile.uid}
                        remainingSlots={remainingFileSlots}
                        disabled={submitting}
                        refreshKey={libraryRefreshKey}
                        onPick={(source) => addExtractedSource(source, '')}
                      />
                    ) : null}
                    <SourceFileInput
                      maxFiles={remainingFileSlots}
                      existingKeys={existingFileKeys}
                      disabled={submitting}
                      onAdd={addExtractedSource}
                      onManualEntry={focusManualEntry}
                    />
                    {teacherSources.map((source, index) => (
                      <div key={index} className="source-builder__item">
                        <div className="row row--between">
                          <strong>자료 {index + 1} <span className="mono">s{index + 1}</span></strong>
                          <div className="row" style={{ gap: 8 }}>
                            <button
                              type="button"
                              className="link-button"
                              onClick={() => void saveToLibrary(index)}
                              disabled={submitting || savingLibraryIndex === index || !source.body.trim()}
                            >
                              {savingLibraryIndex === index ? '저장 중…' : '라이브러리에 저장'}
                            </button>
                            <button type="button" className="link-button" onClick={() => removeSource(index)} disabled={teacherSources.length <= 2}>삭제</button>
                          </div>
                        </div>
                        <div className="editor-fields editor-fields--three">
                          <label className="field">
                            <span>유형</span>
                            <select className="input" value={source.type} onChange={(event) => updateSource(index, { type: event.target.value as TeacherSourceInput['type'] })}>
                              {Object.entries(SOURCE_TYPE_LABEL).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                            </select>
                          </label>
                          <label className="field"><span>발행처</span><input className="input" value={source.publisher} onChange={(event) => updateSource(index, { publisher: event.target.value })} placeholder="예: 한별초등학교 도서관" /></label>
                          <label className="field"><span>날짜</span><input className="input" value={source.date} onChange={(event) => updateSource(index, { date: event.target.value })} placeholder="2026-11-01" /></label>
                        </div>
                        <label className="field"><span>제목</span><input className="input" value={source.title} onChange={(event) => updateSource(index, { title: event.target.value })} placeholder="예: 도서관 대출 규칙 변경 안내" maxLength={100} /></label>
                        <label className="field">
                          <div className="row row--between">
                            <span>본문</span>
                            <span className="tiny muted">{source.body.length.toLocaleString('ko-KR')} / {MAX_TEXT_LENGTH.toLocaleString('ko-KR')}자</span>
                          </div>
                          <textarea
                            id={`source-body-${index}`}
                            className="textarea"
                            rows={5}
                            value={source.body}
                            onChange={(event) => updateSource(index, { body: event.target.value.slice(0, MAX_TEXT_LENGTH) })}
                            placeholder="자료 본문을 그대로 붙여넣어 주세요."
                            maxLength={MAX_TEXT_LENGTH}
                          />
                          {source.fileKey ? <span className="field__hint">파일에서 추출한 텍스트예요. 개인정보가 있으면 지워 주세요.</span> : null}
                        </label>
                        <label className="field"><span>신뢰도</span>
                          <select className="input" value={source.reliability} onChange={(event) => updateSource(index, { reliability: event.target.value as TeacherSourceInput['reliability'] })}>
                            <option value="primary">1차 자료</option>
                            <option value="secondary">2차 자료</option>
                            <option value="opinion">의견 자료</option>
                          </select>
                        </label>
                      </div>
                    ))}
                  </div>
                  <label className="consent-check">
                    <input type="checkbox" checked={rightsConfirmed} onChange={(event) => setRightsConfirmed(event.target.checked)} />
                    <span>이 자료를 수업에 사용할 권한이 있고, 학생 개인정보나 실제 인물의 민감 정보가 없음을 확인했어요.</span>
                  </label>
                </div>
              )}

              <div className="field">
                <label>오류 유형</label>
                <div className="type-toggle-grid">
                  {options.map((option) => {
                    const selected = errorTypes.includes(option.code);
                    return (
                      <button
                        key={option.code}
                        type="button"
                        className={`type-toggle${selected ? ' is-selected' : ''}`}
                        onClick={() => toggleType(option.code)}
                        aria-pressed={selected}
                        disabled={!selected && errorTypes.length >= 4}
                      >
                        <Icon name={option.icon as IconName} width={19} height={19} />
                        <span>{option.label}</span>
                        {selected ? <Icon name="check" width={15} height={15} /> : null}
                      </button>
                    );
                  })}
                </div>
                <span className="field__hint">
                  {grade}학년에서 쓸 수 있는 유형만 보여요. 한 사건에는 2~4가지를 고르세요. ({errorTypes.length}/4)
                </span>
              </div>

              <div className="field">
                <label>난이도</label>
                <div className="segmented">
                  {([
                    ['trainee', '수습'],
                    ['investigator', '정식'],
                    ['ace', '특급'],
                  ] as [Difficulty, string][]).map(([value, label]) => (
                    <button
                      key={value}
                      type="button"
                      className={difficulty === value ? 'is-active' : ''}
                      onClick={() => setDifficulty(value)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="builder-summary">
                <Icon name="sparkle" width={20} height={20} />
                <p>
                  <strong>{GRADE_LABEL[grade]} · 자료 {visibleSourceCount}개 · 오류 유형 {errorTypes.length}가지</strong>
                  <br />
                  AI가 초안을 만든 뒤 서버가 인용문·근거를 검사하고, 교사 검토 화면으로 이동해요.
                </p>
              </div>

              <StickerButton type="submit" size="lg" block pulse loading={submitting} iconAfter="sparkle">
                {submitting
                  ? 'AI가 사건을 쓰는 중…'
                  : mode === 'sources'
                    ? '내 자료로 사건 초안 만들기'
                    : 'AI로 사건 초안 만들기'}
              </StickerButton>
              {submitting ? (
                <p className="tiny muted center-text">보통 30초~2분 걸려요. 화면을 닫지 마세요.</p>
              ) : null}
            </form>
          </PaperCard>

          <aside className="builder-aside">
            <PaperCard tint="sun">
              <Tag tone="stamp">교사 검토 필수</Tag>
              <h2 style={{ marginTop: 12 }}>AI 초안은 바로 공개되지 않아요</h2>
              <ul className="check-list check-list--tight">
                <li><Icon name="check" width={18} height={18} /> 거짓 주장마다 자료 근거 확인</li>
                <li><Icon name="check" width={18} height={18} /> 실제 인물·단체·민감 소재 확인</li>
                <li><Icon name="check" width={18} height={18} /> 정답이 하나로 정해지는지 확인</li>
              </ul>
            </PaperCard>
            <PaperCard className="builder-aside__note">
              <div className="row" style={{ gap: 10 }}>
                <Icon name="upload" width={19} height={19} />
                <strong className="small">자료 업로드 모드</strong>
              </div>
              <p className="tiny muted">
                PDF·DOCX·HWP·HWPX 파일은 브라우저에서 텍스트만 추출해 자료 카드로 만들 수 있어요. 원본 파일은 서버에 저장되지 않습니다.
              </p>
            </PaperCard>
            <PaperCard className="builder-aside__note">
              <div className="row" style={{ gap: 10 }}>
                <Icon name="key" width={19} height={19} />
                <strong className="small">Gemini API 키 (BYOK)</strong>
              </div>
              <p className="tiny muted">
                AI 호출에는 설정에서 연결한 내 Gemini API 키가 쓰여요. 키는 이 브라우저에만 저장되고 서버에 남지 않습니다.
              </p>
              {!geminiConnected && !emulator ? (
                <Link to="/teacher/settings" className="btn btn--sm btn--outline">키 연결하러 가기</Link>
              ) : null}
            </PaperCard>
            <PaperCard className="builder-aside__note">
              <div className="row" style={{ gap: 10 }}>
                <Icon name="users" width={19} height={19} />
                <strong className="small">왜 학급 순위가 없나요?</strong>
              </div>
              <p className="tiny muted">
                등수는 “다 의심하기”를 부추길 수 있어요. 대신 학급 전체의 오류 유형 약점을 봅니다.
              </p>
            </PaperCard>
          </aside>
        </div>
      </div>
    </SiteShell>
  );
}
