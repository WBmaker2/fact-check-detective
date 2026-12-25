import { useEffect, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { signInWithCustomToken } from 'firebase/auth';
import { SiteShell } from '../components/layout/SiteShell';
import { Alert } from '../components/ui/Alert';
import { Icon } from '../components/ui/Icon';
import { Modal } from '../components/ui/Modal';
import { PaperCard } from '../components/ui/PaperCard';
import { StickerButton } from '../components/ui/StickerButton';
import { Tag } from '../components/ui/Tag';
import { useAuth } from '../app/providers';
import { auth } from '../lib/firebase';
import { api } from '../lib/functions';
import { AppError, toAppError } from '../lib/errors';
import {
  GEMINI_KEY_HELP_URL,
  GEMINI_MODEL_LABEL,
  loadPublicPcMode, saveGeminiKey,
} from '../lib/geminiKey';

type KeyCheckState =
  | { status: 'idle' }
  | { status: 'checking' }
  | { status: 'ok'; model: string }
  | { status: 'error'; message: string };

export function Login() {
  const { profile, loading, refreshProfile } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from;

  const [modalOpen, setModalOpen] = useState(false);
  const [apiKey, setApiKey] = useState('');
  const [publicPc, setPublicPc] = useState(loadPublicPcMode);
  const [working, setWorking] = useState(false);
  const [checkingKey, setCheckingKey] = useState(false);
  const [keyCheck, setKeyCheck] = useState<KeyCheckState>({ status: 'idle' });
  const [error, setError] = useState<AppError | null>(null);

  useEffect(() => {
    if (!loading && profile && profile.role === 'teacher' && profile.active !== false) {
      navigate(from || '/teacher', { replace: true });
    }
  }, [loading, profile, navigate, from]);

  function openKeyModal() {
    setApiKey('');
    setError(null);
    setKeyCheck({ status: 'idle' });
    setModalOpen(true);
  }

  function changeApiKey(value: string) {
    setApiKey(value);
    if (keyCheck.status !== 'idle') setKeyCheck({ status: 'idle' });
  }

  async function handleVerifyKey() {
    const key = apiKey.trim();
    if (key.length < 10) {
      setKeyCheck({ status: 'error', message: '제미나이 API 키를 다시 확인해 주세요.' });
      return;
    }
    setCheckingKey(true);
    setKeyCheck({ status: 'checking' });
    setError(null);
    try {
      const result = await api.geminiKeyVerify({ apiKey: key });
      setKeyCheck({ status: 'ok', model: result.model });
    } catch (caught) {
      setKeyCheck({ status: 'error', message: toAppError(caught).message });
    } finally {
      setCheckingKey(false);
    }
  }

  async function handleGeminiSignIn(event: FormEvent) {
    event.preventDefault();
    const key = apiKey.trim();
    if (key.length < 10) {
      setError(new AppError({ code: 'AI_KEY_INVALID', message: '제미나이 API 키를 다시 확인해 주세요.' }));
      return;
    }
    setWorking(true);
    setError(null);
    try {
      const result = await api.geminiKeySignIn({ apiKey: key });
      await signInWithCustomToken(auth, result.token);
      saveGeminiKey(result.uid, key, publicPc);
      await refreshProfile();
      setModalOpen(false);
      setApiKey('');
      navigate(from || '/teacher', { replace: true });
    } catch (caught) {
      setError(toAppError(caught));
    } finally {
      setWorking(false);
    }
  }

  const isStudent = profile?.role === 'student';

  return (
    <SiteShell>
      <div className="container narrow">
        <div className="login-layout">
          <PaperCard className="login-card reveal">
            <div className="row" style={{ gap: 14, marginBottom: 18 }}>
              <span className="badge-icon"><Icon name="key" width={28} height={28} /></span>
              <div>
                <span className="eyebrow">TEACHER ACCESS · BYOK</span>
                <h1 style={{ marginTop: 6 }}>선생님, 반가워요</h1>
              </div>
            </div>
            <p className="muted" style={{ marginBottom: 22 }}>
              내 Gemini API 키를 연결하면 선생님 계정이 만들어지고 학급 사건함을 바로 시작할 수 있어요.
              Google 로그인은 필요 없어요.
            </p>

            {isStudent ? (
              <div style={{ marginBottom: 14 }}>
                <Alert variant="sun">
                  지금은 학생 세션으로 로그인되어 있어요. Gemini 키를 연결하면 학생 세션 대신 선생님 계정으로 시작해요.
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
                onClick={openKeyModal}
                iconBefore="key"
                iconAfter="arrow-right"
              >
                제미나이 API key 입력
              </StickerButton>
              <div className="row" style={{ justifyContent: 'center', gap: 8 }}>
                <Icon name="lock" width={16} height={16} />
                <span className="tiny muted">
                  {GEMINI_MODEL_LABEL} · Gemini API 키는 이 브라우저에만 저장돼요.
                </span>
              </div>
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
              <h2 style={{ marginTop: 12 }}>Gemini API 키 하나면 충분해요</h2>
              <ul className="check-list check-list--tight">
                <li><Icon name="check" width={18} height={18} /> 학급을 만들면 기본 사건 4개가 자동 배정</li>
                <li><Icon name="check" width={18} height={18} /> 4·5·6학년 중 학급 학년 선택</li>
                <li><Icon name="check" width={18} height={18} /> 내 Gemini 키로 새 사건 초안 생성</li>
                <li><Icon name="check" width={18} height={18} /> 공개 전 교사가 근거·안전 검토</li>
              </ul>
              <a href={GEMINI_KEY_HELP_URL} target="_blank" rel="noreferrer" className="btn btn--sm btn--outline" style={{ marginTop: 12 }}>
                <Icon name="link" width={15} height={15} /> AI Studio API 키 발급
              </a>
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

      <Modal
        open={modalOpen}
        onClose={() => {
          if (!working && !checkingKey) setModalOpen(false);
        }}
        eyebrow="GEMINI API KEY · BYOK"
        title="제미나이 API 키를 입력해 주세요"
        footer={
          <>
            <button type="button" className="btn btn--ghost" onClick={() => setModalOpen(false)} disabled={working || checkingKey}>
              취소
            </button>
            <StickerButton
              type="submit"
              form="gemini-key-form"
              variant="primary"
              loading={working}
              disabled={!apiKey.trim() || checkingKey}
              iconAfter="arrow-right"
            >
              키 연결하고 시작하기
            </StickerButton>
          </>
        }
      >
        <div className="gemini-login-guide">
          <p className="muted">
            AI 사건 초안과 품질 검사에 사용할 <strong>내 Gemini API 키</strong>가 필요해요.
            아래 안내를 따라 키를 발급받아 주세요.
          </p>
          <ol className="gemini-login-steps">
            <li><span>1</span> 아래 버튼으로 Google AI Studio를 엽니다.</li>
            <li><span>2</span> Google 계정으로 로그인해 Gemini API 키를 만듭니다.</li>
            <li><span>3</span> 만든 키를 복사해 아래에 붙여넣습니다.</li>
          </ol>
          <a
            href={GEMINI_KEY_HELP_URL}
            target="_blank"
            rel="noreferrer"
            className="btn btn--primary btn--block gemini-issuer-link"
          >
            <Icon name="key" width={17} height={17} />
            AI Studio에서 Gemini API 키 발급받기
            <Icon name="arrow-right" width={17} height={17} />
          </a>
          <div className="gemini-login-note">
            <Icon name="info" width={18} height={18} />
            <p className="tiny muted">
              이 키는 교사 계정을 여는 열쇠도 돼요. 다른 사람과 공유하지 마세요.
              같은 키를 다시 입력하면 같은 학급을 이어갈 수 있어요.
            </p>
          </div>
          <form id="gemini-key-form" className="stack" onSubmit={handleGeminiSignIn}>
            <label className="field" htmlFor="login-gemini-key">
              <span>제미나이 API 키</span>
              <input
                id="login-gemini-key"
                className="input"
                type="password"
                value={apiKey}
                onChange={(event) => changeApiKey(event.target.value)}
                placeholder="AI Studio에서 발급받은 API 키를 붙여넣어 주세요"
                maxLength={512}
                autoComplete="off"
                spellCheck={false}
                disabled={checkingKey}
                required
              />
              <span className="field__hint">
                키는 이 브라우저에만 저장되고 서버에는 보관하지 않아요.
              </span>
            </label>
            <label className="consent-check">
              <input type="checkbox" checked={publicPc} onChange={(event) => setPublicPc(event.target.checked)} />
              <span>공용 PC (창을 닫으면 API 키 자동 삭제). 체크하지 않으면 이 브라우저에 키를 계속 기억해요.</span>
            </label>
            <div className="gemini-key-verify">
              <div className="gemini-key-verify__row">
                <span className="tiny muted">입력한 키가 Gemini API에 연결되는지 먼저 확인할 수 있어요.</span>
                <button
                  type="button"
                  className="btn btn--sm btn--outline"
                  onClick={() => void handleVerifyKey()}
                  disabled={checkingKey || working || !apiKey.trim()}
                >
                  <Icon name={checkingKey ? 'refresh' : 'check-circle'} width={15} height={15} />
                  {checkingKey ? '확인 중…' : '연결 확인'}
                </button>
              </div>
              {keyCheck.status === 'checking' ? (
                <p className="gemini-key-verify__status" role="status">
                  Gemini API에 연결해 확인하고 있어요…
                </p>
              ) : null}
              {keyCheck.status === 'ok' ? (
                <div className="gemini-key-verify__result is-ok" role="status">
                  <Icon name="check-circle" width={18} height={18} />
                  <span>
                    <strong>연결이 정상이에요.</strong> {keyCheck.model} API에 바로 연결할 수 있어요.
                  </span>
                </div>
              ) : null}
              {keyCheck.status === 'error' ? (
                <div className="gemini-key-verify__result is-error" role="alert">
                  <Icon name="alert" width={18} height={18} />
                  <span>{keyCheck.message}</span>
                </div>
              ) : null}
            </div>
            {error ? <Alert requestId={error.requestId}>{error.message}</Alert> : null}
          </form>
        </div>
      </Modal>
    </SiteShell>
  );
}
