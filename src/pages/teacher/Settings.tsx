import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { doc, getDoc } from 'firebase/firestore';
import { SiteShell } from '../../components/layout/SiteShell';
import { Alert } from '../../components/ui/Alert';
import { Icon } from '../../components/ui/Icon';
import { Modal } from '../../components/ui/Modal';
import { PaperCard } from '../../components/ui/PaperCard';
import { StickerButton } from '../../components/ui/StickerButton';
import { Tag } from '../../components/ui/Tag';
import { UpdateLogModal } from '../../components/ui/UpdateLogModal';
import { useAuth } from '../../app/providers';
import { db } from '../../lib/firebase';
import { api } from '../../lib/functions';
import { AppError, toAppError } from '../../lib/errors';
import { GRADE_LABEL } from '../../lib/format';
import { timeLabel } from '../../lib/profile';
import {
  clearGeminiKey,
  GEMINI_KEY_HELP_URL,
  GEMINI_MODEL_LABEL,
  isEmulatorMode,
  loadGeminiKey,
  maskGeminiKey,
  loadPublicPcMode, saveGeminiKey,
} from '../../lib/geminiKey';
import type { ClassroomInfo, GradeBand, UsageSummaryResponse } from '../../../shared/contracts/case';

interface ClassroomDoc extends ClassroomInfo {
  teacherEmail?: string;
  memberLimit?: number;
}

export function TeacherSettings() {
  const { profile, refreshProfile, signOutUser } = useAuth();
  const navigate = useNavigate();
  const [classroom, setClassroom] = useState<ClassroomDoc | null>(null);
  const [usage, setUsage] = useState<UsageSummaryResponse | null>(null);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [logOpen, setLogOpen] = useState(false);
  const [editName, setEditName] = useState('');
  const [editGrade, setEditGrade] = useState<GradeBand>(5);
  const [savingClass, setSavingClass] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteCode, setDeleteCode] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<AppError | null>(null);
  const [savedKey, setSavedKey] = useState('');
  const [keyInput, setKeyInput] = useState('');
  const [publicPc, setPublicPc] = useState(loadPublicPcMode);
  const [keyChecking, setKeyChecking] = useState(false);
  const [keyError, setKeyError] = useState<AppError | null>(null);

  useEffect(() => {
    setSavedKey(loadGeminiKey(profile?.uid));
  }, [profile?.uid]);

  async function connectGeminiKey(event: FormEvent) {
    event.preventDefault();
    if (!profile) return;
    const apiKey = keyInput.trim();
    if (apiKey.length < 10) {
      setKeyError(new AppError({ code: 'AI_KEY_INVALID', message: 'Gemini API 키를 다시 확인해 주세요.' }));
      return;
    }
    setKeyChecking(true);
    setKeyError(null);
    try {
      const result = await api.geminiKeyCheck({ apiKey });
      saveGeminiKey(profile.uid, apiKey, publicPc);
      setSavedKey(apiKey);
      setKeyInput('');
      setNotice(`${result.model} 연결을 확인했어요. 이 브라우저에만 저장했어요.`);
    } catch (caught) {
      setKeyError(toAppError(caught));
    } finally {
      setKeyChecking(false);
    }
  }

  function changePublicPc(next: boolean) {
    setPublicPc(next);
    if (profile && savedKey) saveGeminiKey(profile.uid, savedKey, next);
  }

  async function recheckGeminiKey() {
    if (!profile || !savedKey) return;
    setKeyChecking(true);
    setKeyError(null);
    try {
      const result = await api.geminiKeyCheck({ apiKey: savedKey });
      setNotice(`${result.model} 연결이 정상이에요.`);
    } catch (caught) {
      setKeyError(toAppError(caught));
    } finally {
      setKeyChecking(false);
    }
  }

  function disconnectGeminiKey() {
    if (!profile) return;
    clearGeminiKey(profile.uid);
    setSavedKey('');
    setKeyInput('');
    setKeyError(null);
    setNotice('Gemini API 키 연결을 해제했어요.');
  }

  useEffect(() => {
    let active = true;
    async function load() {
      if (!profile?.classroomId) return;
      try {
        const snap = await getDoc(doc(db, 'fcClassrooms', profile.classroomId));
        if (active && snap.exists()) {
          const next = { id: snap.id, ...(snap.data() as Omit<ClassroomDoc, 'id'>) };
          setClassroom(next);
          setEditName(next.name);
          setEditGrade(next.grade);
        }
        const summary = await api.usageSummary();
        if (active) setUsage(summary);
      } catch {
        if (active) setError('설정 정보를 불러오지 못했어요.');
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [profile?.classroomId]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(''), 2200);
    return () => window.clearTimeout(timer);
  }, [notice]);

  async function copy(value: string, label: string) {
    try {
      await navigator.clipboard.writeText(value);
      setNotice(`${label}을 복사했어요.`);
    } catch {
      setNotice('복사하지 못했어요. 길게 눌러 선택해 주세요.');
    }
  }

  async function saveClassroom(event: FormEvent) {
    event.preventDefault();
    if (editName.trim().length < 2) {
      setNotice('학급 이름을 2글자 이상 적어 주세요.');
      return;
    }
    setSavingClass(true);
    try {
      const result = await api.classroomUpdate({ name: editName.trim(), grade: editGrade });
      setClassroom((current) => (current ? { ...current, ...result.classroom } : current));
      setEditName(result.classroom.name);
      setEditGrade(result.classroom.grade);
      await refreshProfile();
      setNotice('학급 정보를 저장했어요.');
    } catch (caught) {
      setNotice(toAppError(caught).message);
    } finally {
      setSavingClass(false);
    }
  }

  async function deleteClassroom() {
    if (!classroom) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await api.deleteClassroom({ confirmCode: deleteCode.trim().toUpperCase() });
      setDeleteOpen(false);
      await refreshProfile();
      navigate('/teacher', { replace: true });
    } catch (caught) {
      setDeleteError(toAppError(caught));
    } finally {
      setDeleting(false);
    }
  }

  async function signOut() {
    await signOutUser();
    navigate('/', { replace: true });
  }

  const joinLink = classroom ? `${window.location.origin}/join?code=${classroom.code}` : '';
  const todayTokens =
    (usage?.today.promptTokens ?? 0) +
    (usage?.today.completionTokens ?? 0) +
    (usage?.today.reasoningTokens ?? 0);
  const monthTokens =
    (usage?.month.promptTokens ?? 0) +
    (usage?.month.completionTokens ?? 0) +
    (usage?.month.reasoningTokens ?? 0);

  return (
    <SiteShell>
      <div className="container settings-page">
        <header className="page-head">
          <div>
            <span className="eyebrow">CLASS SETTINGS</span>
            <h1>학급 설정</h1>
            <p className="muted">학급 코드, Gemini 키 연결, AI 사용량, 개인정보 보존 기간을 확인해요.</p>
          </div>
          <Link to="/teacher" className="btn btn--outline">
            <Icon name="arrow-left" width={17} height={17} /> 대시보드
          </Link>
        </header>

        {error ? <Alert>{error}</Alert> : null}
        {notice ? <div className="toast" role="status">{notice}</div> : null}

        <div className="settings-grid">
          <PaperCard tint="manila" className="class-ticket">
            <span className="eyebrow">CLASS CODE</span>
            <h2>{classroom?.name ?? '우리 반'}</h2>
            <p className="muted">
              {classroom ? `${GRADE_LABEL[classroom.grade as GradeBand]} · 학생 ${classroom.memberCount ?? 0}명` : '학급 정보를 불러오는 중'}
            </p>
            <button type="button" className="class-code-big" onClick={() => classroom && copy(classroom.code, '학급 코드')}>
              <span className="mono">{classroom?.code ?? '—'}</span>
              <span className="tiny"><Icon name="copy" width={16} height={16} /> 복사</span>
            </button>
            <div className="stack" style={{ marginTop: 16 }}>
              <button type="button" className="btn btn--outline" onClick={() => classroom && copy(joinLink, '학생 입장 링크')}>
                <Icon name="link" width={17} height={17} /> 학생 입장 링크 복사
              </button>
              <Link to="/teacher/cases" className="btn btn--outline">
                <Icon name="folder" width={17} height={17} /> 사건 파일 관리
              </Link>
            </div>
            <Link to="/teacher/guide" className="btn btn--sm btn--outline">
              <Icon name="book" width={16} height={16} /> 교사 가이드
            </Link>
          </PaperCard>

          <PaperCard className="settings-card">
            <span className="eyebrow">CLASS PROFILE</span>
            <h2>학급 정보 수정</h2>
            <form className="stack" onSubmit={saveClassroom}>
              <label className="field">
                <span>학급 이름</span>
                <input className="input" value={editName} onChange={(event) => setEditName(event.target.value)} maxLength={30} />
              </label>
              <div className="field">
                <span>학급 학년</span>
                <div className="segmented">
                  {([4, 5, 6] as GradeBand[]).map((grade) => (
                    <button key={grade} type="button" className={editGrade === grade ? 'is-active' : ''} onClick={() => setEditGrade(grade)}>
                      {GRADE_LABEL[grade]}
                    </button>
                  ))}
                </div>
              </div>
              <StickerButton type="submit" variant="outline" loading={savingClass} iconAfter="check">
                학급 정보 저장
              </StickerButton>
            </form>
            <p className="tiny muted">학년을 바꿔도 기존 사건과 학생 기록은 그대로 남아요.</p>
          </PaperCard>

          <PaperCard className="settings-card ai-key-card">
            <div className="row row--between">
              <div>
                <span className="eyebrow">GEMINI API · BYOK</span>
                <h2>내 Gemini API 키</h2>
              </div>
              <Tag tone={savedKey ? 'teal' : 'sun'}>{savedKey ? '연결됨' : '연결 안 됨'}</Tag>
            </div>
            <p className="tiny muted">
              사건 초안 생성과 AI 품질 검사에 내 Gemini API 키를 사용해요. 키는 이 브라우저에만 저장되고
              서버에 보관되지 않습니다.
            </p>
            <p className="tiny muted ai-key-account-note">
              이 키는 교사 계정을 여는 열쇠이기도 해요. 다른 사람과 공유하지 말고, 같은 키를 다시 입력하면 같은 학급을 이어갈 수 있어요.
            </p>
            {savedKey ? (
              <div className="ai-key-connected">
                <div className="account-row">
                  <span className="avatar-chip"><Icon name="key" width={18} height={18} /></span>
                  <div>
                    <strong className="mono">{maskGeminiKey(savedKey)}</strong>
                    <p className="tiny muted">{GEMINI_MODEL_LABEL} · 이 브라우저에만 저장됨</p>
                  </div>
                </div>
                <div className="ai-key-actions">
                  <button type="button" className="btn btn--sm btn--outline" onClick={() => void recheckGeminiKey()} disabled={keyChecking}>
                    <Icon name="refresh" width={15} height={15} /> {keyChecking ? '확인 중…' : '연결 확인'}
                  </button>
                  <button type="button" className="btn btn--sm btn--ghost" onClick={disconnectGeminiKey} disabled={keyChecking}>
                    <Icon name="x" width={15} height={15} /> 연결 해제
                  </button>
                </div>
              </div>
            ) : null}
            <form className="ai-key-form" onSubmit={connectGeminiKey}>
              <label className="field" htmlFor="gemini-api-key">
                <span>{savedKey ? '새 키로 바꾸기' : 'Gemini API 키'}</span>
                <input
                  id="gemini-api-key"
                  className="input"
                  type="password"
                  value={keyInput}
                  onChange={(event) => setKeyInput(event.target.value)}
                  placeholder="AI Studio에서 발급한 API 키를 붙여넣어 주세요"
                  maxLength={512}
                  autoComplete="off"
                  spellCheck={false}
                  required
                />
                <span className="field__hint">입력한 키는 저장 전에 Gemini API로 한 번 확인해요.</span>
              </label>
              <label className="consent-check">
                <input type="checkbox" checked={publicPc} onChange={(event) => changePublicPc(event.target.checked)} />
                <span>공용 PC (창을 닫으면 API 키 자동 삭제). 체크하지 않으면 이 브라우저에 키를 계속 기억해요.</span>
              </label>
              <StickerButton type="submit" variant="primary" loading={keyChecking} disabled={!keyInput.trim()} iconAfter="link">
                {savedKey ? '새 키 연결' : '키 연결'}
              </StickerButton>
            </form>
            {keyError ? <Alert requestId={keyError.requestId}>{keyError.message}</Alert> : null}
            <div className="ai-key-help">
              <a href={GEMINI_KEY_HELP_URL} target="_blank" rel="noreferrer">
                <Icon name="link" width={15} height={15} /> Google AI Studio에서 Gemini API 키 발급
              </a>
              <p className="tiny muted">
                사용한 만큼 각 Google 계정에 청구됩니다. 공용 기기에서는 공용 PC를 체크해 주세요.
              </p>
              {isEmulatorMode() ? (
                <p className="tiny muted">개발 에뮬레이터에서는 실제 키 없이 모의 AI로 동작해요.</p>
              ) : null}
            </div>
          </PaperCard>

          <PaperCard className="settings-card">
            <div className="row row--between">
              <div>
                <span className="eyebrow">AI USAGE</span>
                <h2>AI 사용량</h2>
              </div>
              <Tag tone="teal">BYOK · 내 키</Tag>
            </div>
            <div className="usage-grid">
              <div className="usage-cell">
                <span className="tiny muted">오늘 호출</span>
                <strong>{usage?.today.calls ?? 0}<small> / {usage?.dailyLimit ?? 80}회</small></strong>
              </div>
              <div className="usage-cell">
                <span className="tiny muted">이번 달 호출</span>
                <strong>{usage?.month.calls ?? 0}<small>회</small></strong>
              </div>
              <div className="usage-cell">
                <span className="tiny muted">오늘 토큰</span>
                <strong>{todayTokens.toLocaleString('ko-KR')}<small>개</small></strong>
              </div>
              <div className="usage-cell">
                <span className="tiny muted">이번 달 토큰</span>
                <strong>{monthTokens.toLocaleString('ko-KR')}<small>개</small></strong>
              </div>
            </div>
            <div className="ai-health">
              <div className="row row--between">
                <span className="tiny muted">최근 7일 AI 안정성</span>
                <Tag tone={(usage?.aiHealth.fallbackRate ?? 0) >= 10 ? 'sun' : 'teal'}>
                  폴백·오류 {usage?.aiHealth.fallbackRate ?? 0}%
                </Tag>
              </div>
              <div className="ai-health__grid">
                <span>성공 <strong>{usage?.aiHealth.success ?? 0}</strong></span>
                <span>폴백 <strong>{usage?.aiHealth.fallback ?? 0}</strong></span>
                <span>오류 <strong>{usage?.aiHealth.error ?? 0}</strong></span>
              </div>
              {(usage?.aiHealth.fallbackRate ?? 0) >= 10 ? (
                <p className="tiny budget-warning">
                  AI 폴백이 많아요. 기본 사건과 규칙 채점으로 수업을 이어갈 수 있으니, 잠시 뒤 다시 확인해 주세요.
                </p>
              ) : null}
            </div>
            <div className="ops-mini">
              <div>
                <span className="tiny muted">우리 반 최근 7일 화면 오류</span>
                <strong>{usage?.ops?.clientErrors7d ?? 0}<small>건</small></strong>
              </div>
              <div>
                <span className="tiny muted">마지막 정리 작업</span>
                <strong>{usage?.ops?.lastCleanupAt ? timeLabel(usage.ops?.lastCleanupAt) : '기록 없음'}</strong>
              </div>
            </div>
            {usage?.ops?.cleanupStale ? (
              <p className="tiny budget-warning">정리 작업이 36시간 넘게 실행되지 않았어요. 운영 담당자에게 알려 주세요.</p>
            ) : null}
            <p className="tiny muted">
              사용량은 내 Gemini API 키로 발생한 호출·토큰만 집계해요. 비용은 각 Google 계정에 청구됩니다.
            </p>
          </PaperCard>

          <PaperCard className="settings-card">
            <span className="eyebrow">PRIVACY</span>
            <h2>개인정보와 보존</h2>
            <ul className="check-list check-list--tight">
              <li><Icon name="check" width={18} height={18} /> 학생은 별명·익명 UID만 저장</li>
              <li><Icon name="check" width={18} height={18} /> 수사 기록 기본 30일 보존</li>
              <li><Icon name="check" width={18} height={18} /> AI 프롬프트에 실명을 넣지 않음</li>
              <li><Icon name="check" width={18} height={18} /> 로그에 판정 원문을 남기지 않음</li>
              <li><Icon name="check" width={18} height={18} /> Gemini API 키는 이 브라우저에만 저장</li>
            </ul>
            <Link to="/privacy" className="btn btn--sm btn--outline" target="_blank" rel="noreferrer">
              개인정보 안내 보기
            </Link>
          </PaperCard>

          <PaperCard className="settings-card">
            <span className="eyebrow">ACCOUNT & HELP</span>
            <h2>계정·도움말</h2>
            <div className="account-row">
              <span className="avatar-chip">{(profile?.displayName ?? profile?.email ?? '선').slice(0, 1)}</span>
              <div>
                <strong>{profile?.displayName ?? profile?.label ?? '선생님'}</strong>
                <p className="tiny muted">Gemini API 키로 만든 교사 계정</p>
              </div>
            </div>
            <div className="stack" style={{ marginTop: 14 }}>
              <button type="button" className="btn btn--outline" onClick={() => setLogOpen(true)}>
                <Icon name="clock" width={17} height={17} /> 업데이트 내역
              </button>
              <button type="button" className="btn btn--ghost" onClick={signOut}>
                <Icon name="logout" width={17} height={17} /> 로그아웃
              </button>
            </div>
            <p className="tiny muted">
              같은 Gemini API 키로 다시 로그인하면 이 학급과 사건을 이어갈 수 있어요.
            </p>
          </PaperCard>

          <PaperCard className="settings-card settings-danger">
            <span className="eyebrow">DANGER ZONE</span>
            <h2>학급 삭제</h2>
            <p className="tiny muted">
              학급, 사건, 답안 키, 학생 수사 기록, 이어하기 코드가 모두 삭제됩니다. 되돌릴 수 없어요.
            </p>
            <button type="button" className="btn btn--danger" onClick={() => { setDeleteCode(''); setDeleteError(null); setDeleteOpen(true); }}>
              <Icon name="alert" width={17} height={17} /> 학급 삭제
            </button>
          </PaperCard>
        </div>

        <div className="rank-note">
          <Icon name="info" width={19} height={19} />
          <p>
            <strong>학급 순위는 보여주지 않습니다.</strong> 학생에게는 개인 성장만, 선생님에게는 학급 전체의 오류 유형 약점과
            도움이 필요한 학생을 보여 줘요.
          </p>
        </div>
      </div>

      <Modal
        open={deleteOpen}
        onClose={() => {
          if (!deleting) setDeleteOpen(false);
        }}
        eyebrow="DELETE CLASS"
        title="학급을 정말 삭제할까요?"
        footer={
          <>
            <button type="button" className="btn btn--ghost" onClick={() => setDeleteOpen(false)} disabled={deleting}>취소</button>
            <StickerButton variant="danger" onClick={deleteClassroom} loading={deleting} disabled={deleteCode.trim().toUpperCase() !== (classroom?.code ?? '')}>
              학급 삭제
            </StickerButton>
          </>
        }
      >
        <p className="muted">
          학급 코드 <strong className="mono">{classroom?.code}</strong>를 입력하면 학급과 모든 수사 기록이 삭제됩니다.
          이 작업은 되돌릴 수 없습니다.
        </p>
        <div className="field" style={{ marginTop: 14 }}>
          <label htmlFor="delete-class-code">학급 코드 확인</label>
          <input
            id="delete-class-code"
            className="input input--code"
            value={deleteCode}
            onChange={(event) => setDeleteCode(event.target.value.toUpperCase())}
            placeholder={classroom?.code}
            autoComplete="off"
          />
        </div>
        {deleteError ? <div style={{ marginTop: 12 }}><Alert requestId={deleteError.requestId}>{deleteError.message}</Alert></div> : null}
      </Modal>
      <UpdateLogModal open={logOpen} onClose={() => setLogOpen(false)} />
    </SiteShell>
  );
}
