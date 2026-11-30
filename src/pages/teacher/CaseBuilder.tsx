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
import { errorTypesForGrade, type Difficulty, type ErrorType, type GradeBand } from '../../../shared/contracts/case';
import { GRADE_LABEL } from '../../lib/format';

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

  const [topic, setTopic] = useState(searchParams.get('topic') ?? '');
  const [grade, setGrade] = useState<GradeBand>(initialGrade);
  const [difficulty, setDifficulty] = useState<Difficulty>(initial.difficulty);
  const [sourceCount, setSourceCount] = useState<3 | 4 | 5>(initial.sourceCount);
  const [errorTypes, setErrorTypes] = useState<ErrorType[]>(initial.errorTypes);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<AppError | null>(null);

  useEffect(() => {
    if (!profile?.classroomId) navigate('/teacher', { replace: true });
  }, [profile?.classroomId, navigate]);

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
    setSubmitting(true);
    try {
      const result = await api.caseGenerate({
        topic: topic.trim(),
        grade,
        difficulty,
        sourceCount,
        errorTypes,
      });
      navigate(`/teacher/cases/${result.caseId}`, { replace: true });
    } catch (caught) {
      setError(toAppError(caught));
    } finally {
      setSubmitting(false);
    }
  }

  const options = errorTypesForGrade(grade);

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

        <div className="builder-grid">
          <PaperCard className="builder-card">
            <form className="stack" onSubmit={handleSubmit}>
              <div className="field">
                <label htmlFor="topic">주제</label>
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
              <div className="topic-chips">
                {TOPIC_EXAMPLES.map((example) => (
                  <button key={example} type="button" className="chip" onClick={() => setTopic(example)}>
                    {example}
                  </button>
                ))}
              </div>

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
                  <strong>{GRADE_LABEL[grade]} · 자료 {sourceCount}개 · 오류 유형 {errorTypes.length}가지</strong>
                  <br />
                  AI가 초안을 만든 뒤 서버가 인용문·근거를 검사하고, 교사 검토 화면으로 이동해요.
                </p>
              </div>

              <StickerButton type="submit" size="lg" block pulse loading={submitting} iconAfter="sparkle">
                {submitting ? 'AI가 사건을 쓰는 중…' : 'AI로 사건 초안 만들기'}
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
                교사가 자료를 올리고 기사를 만드는 B 모드는 파일럿 이후에 열 예정이에요.
                지금은 주제로 만드는 A 모드만 지원합니다.
              </p>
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
