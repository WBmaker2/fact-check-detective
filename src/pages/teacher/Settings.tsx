import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { doc, getDoc } from 'firebase/firestore';
import { SiteShell } from '../../components/layout/SiteShell';
import { Alert } from '../../components/ui/Alert';
import { Icon } from '../../components/ui/Icon';
import { PaperCard } from '../../components/ui/PaperCard';
import { Tag } from '../../components/ui/Tag';
import { UpdateLogModal } from '../../components/ui/UpdateLogModal';
import { useAuth } from '../../app/providers';
import { db } from '../../lib/firebase';
import { api } from '../../lib/functions';
import { GRADE_LABEL } from '../../lib/format';
import type { ClassroomInfo, GradeBand, UsageSummaryResponse } from '../../../shared/contracts/case';

interface ClassroomDoc extends ClassroomInfo {
  teacherEmail?: string;
  memberLimit?: number;
}

export function TeacherSettings() {
  const { profile, signOutUser } = useAuth();
  const navigate = useNavigate();
  const [classroom, setClassroom] = useState<ClassroomDoc | null>(null);
  const [usage, setUsage] = useState<UsageSummaryResponse | null>(null);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [logOpen, setLogOpen] = useState(false);

  useEffect(() => {
    let active = true;
    async function load() {
      if (!profile?.classroomId) return;
      try {
        const snap = await getDoc(doc(db, 'fcClassrooms', profile.classroomId));
        if (active && snap.exists()) {
          setClassroom({ id: snap.id, ...(snap.data() as Omit<ClassroomDoc, 'id'>) });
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

  async function signOut() {
    await signOutUser();
    navigate('/', { replace: true });
  }

  const joinLink = classroom ? `${window.location.origin}/join?code=${classroom.code}` : '';

  return (
    <SiteShell>
      <div className="container settings-page">
        <header className="page-head">
          <div>
            <span className="eyebrow">CLASS SETTINGS</span>
            <h1>학급 설정</h1>
            <p className="muted">학급 코드, AI 사용량, 개인정보 보존 기간을 확인해요.</p>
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
            <p className="tiny muted">학급 이름·학년 변경은 다음 업데이트에서 열릴 예정이에요.</p>
          </PaperCard>

          <PaperCard className="settings-card">
            <div className="row row--between">
              <div>
                <span className="eyebrow">AI USAGE</span>
                <h2>AI 사용량</h2>
              </div>
              <Tag tone="teal">서버 프록시</Tag>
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
                <strong>{(usage?.today.promptTokens ?? 0) + (usage?.today.completionTokens ?? 0)}<small>개</small></strong>
              </div>
              <div className="usage-cell">
                <span className="tiny muted">이번 달 비용</span>
                <strong>${(usage?.month.costUsd ?? 0).toFixed(2)}</strong>
              </div>
            </div>
            <p className="tiny muted">
              AI 키는 브라우저에 없고 Firebase Functions의 Secret Manager에만 있어요.
              사용량은 교사·학생별 하루 한도로 제한됩니다.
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
                <p className="tiny muted">{profile?.email ?? 'Google 계정'}</p>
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
              교사 허용 목록은 티칭 랩과 같은 Firebase 프로젝트의 목록을 함께 사용해요.
            </p>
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
      <UpdateLogModal open={logOpen} onClose={() => setLogOpen(false)} />
    </SiteShell>
  );
}
