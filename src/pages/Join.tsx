import { useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { signInAnonymously, signInWithCustomToken } from 'firebase/auth';
import { SiteShell } from '../components/layout/SiteShell';
import { Alert } from '../components/ui/Alert';
import { Icon } from '../components/ui/Icon';
import { PaperCard } from '../components/ui/PaperCard';
import { StickerButton } from '../components/ui/StickerButton';
import { Tag } from '../components/ui/Tag';
import { useAuth } from '../app/providers';
import { auth } from '../lib/firebase';
import { api } from '../lib/functions';
import { AppError, toAppError } from '../lib/errors';

const NICKNAME_PATTERN = /^[가-힣a-zA-Z0-9 ]{2,10}$/;
const REJOIN_KEY = (uid: string) => `fcd-rejoin-${uid}`;

export function Join() {
  const { profile, loading, refreshProfile, signOutUser } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const from = (location.state as { from?: string } | null)?.from ?? '/student';
  const queryCode = searchParams.get('code')?.toUpperCase() ?? '';

  const [code, setCode] = useState(queryCode);
  const [nickname, setNickname] = useState('');
  const [consent, setConsent] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<AppError | null>(null);
  const [notice, setNotice] = useState('');
  const [mode, setMode] = useState<'join' | 'rejoin'>('join');
  const [rejoinCode, setRejoinCode] = useState('');
  const [rejoinWorking, setRejoinWorking] = useState(false);

  const isTeacher = profile?.role === 'teacher' || profile?.role === 'admin';
  const alreadyJoined = profile?.role === 'student' && Boolean(profile.classroomId);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setNotice('');

    const normalizedCode = code.trim().toUpperCase();
    const normalizedNickname = nickname.trim().replace(/\s+/g, ' ');
    if (!/^[A-Z0-9]{4,12}$/.test(normalizedCode)) {
      setNotice('학급 코드는 영문과 숫자 4~12자리예요.');
      return;
    }
    if (!NICKNAME_PATTERN.test(normalizedNickname)) {
      setNotice('별명은 한글·영문·숫자로 2~10글자까지 쓸 수 있어요.');
      return;
    }
    if (!consent) {
      setNotice('개인정보 수집·이용 안내를 확인하고 동의해 주세요.');
      return;
    }

    setSubmitting(true);
    try {
      if (auth.currentUser && !auth.currentUser.isAnonymous) {
        await signOutUser();
      }
      if (!auth.currentUser) {
        await signInAnonymously(auth);
      }
      const result = await api.joinClass({ code: normalizedCode, nickname: normalizedNickname, consent });
      if (result.rejoinCode && auth.currentUser) {
        window.localStorage.setItem(REJOIN_KEY(auth.currentUser.uid), result.rejoinCode);
      }
      await refreshProfile();
      navigate(from || '/student', { replace: true });
    } catch (caught) {
      setError(toAppError(caught));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRejoin(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setNotice('');
    const normalized = rejoinCode.trim().toUpperCase().replace(/[\s-]/g, '');
    if (!/^[A-Z0-9]{8}$/.test(normalized)) {
      setNotice('이어하기 코드는 8자리예요. 선생님께 다시 확인해 주세요.');
      return;
    }
    setRejoinWorking(true);
    try {
      if (auth.currentUser && !auth.currentUser.isAnonymous) {
        await signOutUser();
      }
      if (!auth.currentUser) {
        await signInAnonymously(auth);
      }
      const result = await api.rejoinWithCode({ code: normalized });
      await signInWithCustomToken(auth, result.token);
      if (auth.currentUser) {
        window.localStorage.setItem(REJOIN_KEY(auth.currentUser.uid), normalized);
      }
      await refreshProfile();
      navigate('/student', { replace: true });
    } catch (caught) {
      setError(toAppError(caught));
    } finally {
      setRejoinWorking(false);
    }
  }

  if (loading) {
    return (
      <SiteShell>
        <div className="center-screen">
          <p className="muted">입장 정보를 확인하고 있어요.</p>
        </div>
      </SiteShell>
    );
  }

  return (
    <SiteShell>
      <div className="container join-layout">
        <div>
          <PaperCard className="join-card reveal">
            <span className="tape" aria-hidden="true" />
            {isTeacher ? (
              <>
                <Tag tone="teal">선생님 계정</Tag>
                <h1 style={{ marginTop: 12 }}>학생으로 입장하려면 나가 주세요</h1>
                <p className="muted" style={{ marginBottom: 18 }}>
                  지금은 선생님 계정으로 로그인되어 있어요.
                </p>
                <div className="row">
                  <Link to="/teacher" className="btn btn--primary">교사 대시보드로</Link>
                  <button type="button" className="btn btn--ghost" onClick={() => void signOutUser()}>
                    로그아웃
                  </button>
                </div>
              </>
            ) : alreadyJoined ? (
              <>
                <Tag tone="teal">입장 완료</Tag>
                <h1 style={{ marginTop: 12 }}>이미 수사대에 입장했어요</h1>
                <p className="muted" style={{ marginBottom: 6 }}>
                  {profile?.classroomName ?? '학급'}에서 <strong>{profile?.label}</strong> 이름으로 수사 중이에요.
                </p>
                <div className="row" style={{ marginTop: 18 }}>
                  <Link to="/student" className="btn btn--primary btn-pulse">
                    내 사건 열기
                    <Icon name="arrow-right" width={18} height={18} />
                  </Link>
                  <button type="button" className="btn btn--ghost" onClick={() => void signOutUser()}>
                    다른 이름으로 입장
                  </button>
                </div>
              </>
            ) : (
              <>
                <span className="eyebrow">STUDENT ACCESS</span>
                <h1 style={{ marginTop: 10 }}>수사대에 입장하세요</h1>
                <p className="muted" style={{ marginBottom: 16 }}>
                  선생님이 알려 준 학급 코드와 내 별명을 입력해요. 구글 계정은 필요 없어요.
                </p>

                <div className="join-mode-tabs" role="tablist" aria-label="학생 입장 방법">
                  <button type="button" role="tab" aria-selected={mode === 'join'} className={mode === 'join' ? 'is-active' : ''} onClick={() => setMode('join')}>
                    학급 코드로 입장
                  </button>
                  <button type="button" role="tab" aria-selected={mode === 'rejoin'} className={mode === 'rejoin' ? 'is-active' : ''} onClick={() => setMode('rejoin')}>
                    이어하기 코드로 입장
                  </button>
                </div>

                {notice ? <div style={{ marginBottom: 14 }}><Alert variant="sun">{notice}</Alert></div> : null}
                {error ? <div style={{ marginBottom: 14 }}><Alert requestId={error.requestId}>{error.message}</Alert></div> : null}

                <form className="stack" onSubmit={handleSubmit} noValidate style={{ display: mode === 'join' ? undefined : 'none' }}>
                  <div className="field">
                    <label htmlFor="class-code">학급 코드</label>
                    <input
                      id="class-code"
                      className="input input--code"
                      value={code}
                      onChange={(event) => setCode(event.target.value.toUpperCase())}
                      placeholder="예: A7K2M9"
                      autoComplete="off"
                      inputMode="text"
                      maxLength={12}
                      aria-describedby="class-code-help"
                      required
                    />
                    <span className="field__hint" id="class-code-help">선생님이 칠판에 적어 준 코드를 입력해요.</span>
                  </div>
                  <div className="field">
                    <label htmlFor="nickname">내 별명</label>
                    <input
                      id="nickname"
                      className="input"
                      value={nickname}
                      onChange={(event) => setNickname(event.target.value)}
                      placeholder="예: 돋보기탐정"
                      autoComplete="nickname"
                      maxLength={10}
                      aria-describedby="nickname-help"
                      required
                    />
                    <span className="field__hint" id="nickname-help">
                      실명 대신 별명을 써요. 같은 학급에서 같은 별명은 쓸 수 없어요.
                    </span>
                  </div>
                  <label className="consent-check">
                    <input
                      type="checkbox"
                      checked={consent}
                      onChange={(event) => setConsent(event.target.checked)}
                    />
                    <span>
                      <Link to="/privacy" className="link-button" target="_blank" rel="noreferrer">
                        개인정보 수집·이용 안내
                      </Link>
                      를 확인했고, 수사 기록 저장에 동의해요.
                    </span>
                  </label>
                  <StickerButton
                    type="submit"
                    variant="primary"
                    size="lg"
                    block
                    pulse
                    loading={submitting}
                    disabled={!consent}
                    iconAfter="arrow-right"
                  >
                    {submitting ? '수사대 입장 중' : '수사대 입장'}
                  </StickerButton>
                </form>

                <form className="stack" onSubmit={handleRejoin} noValidate style={{ display: mode === 'rejoin' ? undefined : 'none' }}>
                  <div className="field">
                    <label htmlFor="rejoin-code">이어하기 코드</label>
                    <input
                      id="rejoin-code"
                      className="input input--code"
                      value={rejoinCode}
                      onChange={(event) => setRejoinCode(event.target.value.toUpperCase())}
                      placeholder="예: ABCD2345"
                      autoComplete="one-time-code"
                      maxLength={16}
                      aria-describedby="rejoin-code-help"
                      required
                    />
                    <span className="field__hint" id="rejoin-code-help">
                      기기를 바꾸기 전에 저장해 둔 8자리 코드를 입력해요. 코드가 없으면 선생님께 다시 발급을 요청하세요.
                    </span>
                  </div>
                  <StickerButton
                    type="submit"
                    variant="primary"
                    size="lg"
                    block
                    pulse
                    loading={rejoinWorking}
                    disabled={!rejoinCode.trim()}
                    iconAfter="arrow-right"
                  >
                    {rejoinWorking ? '기록을 불러오는 중' : '이어서 수사하기'}
                  </StickerButton>
                </form>

                <p className="tiny muted" style={{ marginTop: 14 }}>
                  별명, 학급, 수사 기록만 저장해요. 이메일·실명·전화번호는 받지 않아요.
                </p>
              </>
            )}
          </PaperCard>
        </div>

        <aside className="join-aside reveal reveal--delay-1">
          <PaperCard tint="manila" className="join-aside__hero">
            <div className="owl-badge" aria-hidden="true">
              <Icon name="search" width={32} height={32} />
            </div>
            <h2>오늘의 임무</h2>
            <p>기사에서 이상한 주장을 찾고, 자료에서 근거를 골라 판정해요.</p>
            <div className="join-aside__steps">
              <span><strong>1</strong> 의심 문장 표시</span>
              <span><strong>2</strong> 자료 문장 인용</span>
              <span><strong>3</strong> 판정 노트 작성</span>
            </div>
          </PaperCard>
          <PaperCard tint="sun">
            <div className="stack" style={{ gap: 10 }}>
              <div className="row" style={{ gap: 10 }}>
                <Icon name="search" width={19} height={19} />
                <strong className="small">부엉 탐정은 정답을 말하지 않아요</strong>
              </div>
              <div className="row" style={{ gap: 10 }}>
                <Icon name="quote" width={19} height={19} />
                <strong className="small">자료의 문장을 그대로 인용해요</strong>
              </div>
              <div className="row" style={{ gap: 10 }}>
                <Icon name="chart" width={19} height={19} />
                <strong className="small">친구 등수 대신 내 성장을 봐요</strong>
              </div>
            </div>
          </PaperCard>
          <p className="tiny muted">수사 기록은 기본 30일 뒤 지워져요.</p>
        </aside>
      </div>
    </SiteShell>
  );
}
