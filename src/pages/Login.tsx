import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { GoogleAuthProvider, signInWithEmailAndPassword, signInWithPopup } from 'firebase/auth';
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

function GoogleMark() {
  return (
    <svg className="google-mark" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5a5.6 5.6 0 0 1-2.4 3.7v3h3.9c2.3-2.1 3.5-5.2 3.5-8.9Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.2 0 5.9-1.1 7.9-2.9l-3.9-3c-1.1.7-2.4 1.2-4 1.2-3.1 0-5.7-2.1-6.6-4.9H1.4v3.1A12 12 0 0 0 12 24Z"
      />
      <path fill="#FBBC05" d="M5.4 14.4a7.2 7.2 0 0 1 0-4.6V6.7H1.4a12 12 0 0 0 0 10.8l4-3.1Z" />
      <path
        fill="#EA4335"
        d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4A11.5 11.5 0 0 0 12 0 12 12 0 0 0 1.4 6.7l4 3.1C6.3 6.9 8.9 4.8 12 4.8Z"
      />
    </svg>
  );
}

export function Login() {
  const { user, profile, loading, refreshProfile, signOutUser } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from;

  const [working, setWorking] = useState(false);
  const [devWorking, setDevWorking] = useState(false);
  const [devAdminWorking, setDevAdminWorking] = useState(false);
  const [error, setError] = useState<AppError | null>(null);
  const [notice, setNotice] = useState('');
  const showDevLogin = import.meta.env.DEV && import.meta.env.VITE_USE_EMULATORS === '1';
  const showDevAdminLogin = showDevLogin && Boolean(import.meta.env.VITE_DEV_ADMIN_EMAIL);

  useEffect(() => {
    if (!loading && profile && (profile.role === 'teacher' || profile.role === 'admin') && profile.active !== false) {
      navigate(from || (profile.role === 'admin' ? '/admin/teachers' : '/teacher'), { replace: true });
    }
  }, [loading, profile, navigate, from]);

  async function handleGoogleLogin() {
    setError(null);
    setNotice('');
    setWorking(true);
    try {
      if (auth.currentUser?.isAnonymous) await signOutUser();
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      await signInWithPopup(auth, provider);
      const result = await api.teacherSignIn();
      await refreshProfile();
      navigate(from || (result.profile.role === 'admin' ? '/admin/teachers' : '/teacher'), { replace: true });
    } catch (caught) {
      const code = (caught as { code?: string })?.code;
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setNotice('로그인 창을 닫았어요. 다시 시도해 주세요.');
      } else if (code === 'auth/popup-blocked') {
        setNotice('브라우저가 로그인 창을 막았어요. 팝업을 허용해 주세요.');
      } else if (code === 'auth/operation-not-allowed') {
        setNotice('Google 로그인이 아직 켜지지 않았어요. Firebase Console에서 Google 로그인을 사용 설정해 주세요.');
      } else if (code === 'auth/unauthorized-domain') {
        setNotice('이 주소는 승인된 도메인이 아니에요. Firebase Console의 승인된 도메인을 확인해 주세요.');
      } else if (code === 'auth/network-request-failed') {
        setNotice('네트워크가 불안정해요. 연결을 확인하고 다시 시도해 주세요.');
      } else {
        setError(toAppError(caught));
      }
    } finally {
      setWorking(false);
    }
  }

  async function handleDevLogin() {
    setError(null);
    setNotice('');
    setDevWorking(true);
    try {
      if (auth.currentUser?.isAnonymous) await signOutUser();
      await signInWithEmailAndPassword(
        auth,
        import.meta.env.VITE_DEV_TEACHER_EMAIL || 'teacher@example.com',
        import.meta.env.VITE_DEV_TEACHER_PASSWORD || 'factcheck1234',
      );
      await api.teacherSignIn();
      await refreshProfile();
      navigate('/teacher', { replace: true });
    } catch (caught) {
      setError(toAppError(caught));
    } finally {
      setDevWorking(false);
    }
  }

  async function handleDevAdminLogin() {
    setError(null);
    setNotice('');
    setDevAdminWorking(true);
    try {
      if (auth.currentUser?.isAnonymous) await signOutUser();
      await signInWithEmailAndPassword(
        auth,
        import.meta.env.VITE_DEV_ADMIN_EMAIL || 'admin@example.com',
        import.meta.env.VITE_DEV_ADMIN_PASSWORD || 'factcheck1234',
      );
      await refreshProfile();
      navigate('/admin/teachers', { replace: true });
    } catch (caught) {
      setError(toAppError(caught));
    } finally {
      setDevAdminWorking(false);
    }
  }

  const signedInButNoProfile = Boolean(user && !profile && !loading);
  const isStudent = profile?.role === 'student';

  return (
    <SiteShell>
      <div className="container narrow">
        <div className="login-layout">
          <PaperCard className="login-card reveal">
            <div className="row" style={{ gap: 14, marginBottom: 18 }}>
              <span className="badge-icon"><Icon name="school" width={28} height={28} /></span>
              <div>
                <span className="eyebrow">TEACHER ACCESS</span>
                <h1 style={{ marginTop: 6 }}>선생님, 반가워요</h1>
              </div>
            </div>
            <p className="muted" style={{ marginBottom: 22 }}>
              Google 계정으로 로그인하면 학급 사건함으로 이동해요. 티칭 랩에서 승인된 교사는 그대로 이용할 수 있어요.
            </p>

            {notice ? <div style={{ marginBottom: 14 }}><Alert variant="info">{notice}</Alert></div> : null}
            {error ? <div style={{ marginBottom: 14 }}><Alert requestId={error.requestId}>{error.message}</Alert></div> : null}
            {signedInButNoProfile ? (
              <div style={{ marginBottom: 14 }}>
                <Alert variant="sun">
                  로그인은 됐지만 교사 프로필이 없어요. 승인 목록을 확인하거나 학생으로 입장해 주세요.
                </Alert>
              </div>
            ) : null}
            {isStudent ? (
              <div style={{ marginBottom: 14 }}>
                <Alert variant="sun">
                  지금은 학생 계정으로 로그인되어 있어요. 선생님으로 들어가려면 먼저 나가 주세요.
                </Alert>
              </div>
            ) : null}

            <div className="stack">
              <StickerButton
                type="button"
                variant="primary"
                size="lg"
                block
                pulse
                loading={working}
                onClick={handleGoogleLogin}
                iconBefore="school"
                iconAfter="arrow-right"
              >
                Google로 로그인
              </StickerButton>
              <div className="row" style={{ justifyContent: 'center', gap: 8 }}>
                <GoogleMark />
                <span className="tiny muted">Google 계정의 이메일만 교사 확인에 사용해요.</span>
              </div>
              {user ? (
                <button type="button" className="link-button" onClick={() => void signOutUser()}>
                  다른 Google 계정으로 로그인
                </button>
              ) : null}
              {showDevLogin ? (
                <button type="button" className="btn btn--sm btn--ghost" onClick={handleDevLogin} disabled={devWorking}>
                  {devWorking ? '에뮬레이터 로그인 중…' : '개발용 교사 로그인 (에뮬레이터)'}
                </button>
              ) : null}
              {showDevAdminLogin ? (
                <button type="button" className="btn btn--sm btn--ghost" onClick={handleDevAdminLogin} disabled={devAdminWorking}>
                  {devAdminWorking ? '관리자 로그인 중…' : '개발용 관리자 로그인 (에뮬레이터)'}
                </button>
              ) : null}
            </div>

            <div className="hairline" />

            <div className="row row--between">
              <span className="small muted">학생이신가요?</span>
              <Link to="/join" className="btn btn--sm btn--outline">
                학급 코드로 입장
                <Icon name="arrow-right" width={16} height={16} />
              </Link>
            </div>
          </PaperCard>

          <aside className="login-aside">
            <PaperCard tint="sun">
              <Tag tone="stamp">선생님 준비물</Tag>
              <h2 style={{ marginTop: 12 }}>학급 코드 하나면 충분해요</h2>
              <ul className="check-list check-list--tight">
                <li><Icon name="check" width={18} height={18} /> 학급을 만들면 기본 사건 4개가 자동 배정</li>
                <li><Icon name="check" width={18} height={18} /> 4·5·6학년 중 학급 학년 선택</li>
                <li><Icon name="check" width={18} height={18} /> 주제만 고르면 AI가 새 사건 초안 생성</li>
                <li><Icon name="check" width={18} height={18} /> 공개 전 교사가 근거·안전 검토</li>
              </ul>
            </PaperCard>
            <PaperCard className="login-aside__note">
              <div className="row" style={{ gap: 10 }}>
                <Icon name="lock" width={19} height={19} />
                <strong className="small">학생 개인정보는 최소로</strong>
              </div>
              <p className="tiny muted">
                학생은 별명과 익명 UID만 저장해요. 이메일·실명·전화번호는 받지 않습니다.
              </p>
            </PaperCard>
          </aside>
        </div>
      </div>
    </SiteShell>
  );
}
