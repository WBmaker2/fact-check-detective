import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { collection, getDocs, orderBy, query, where } from 'firebase/firestore';
import { SiteShell } from '../../components/layout/SiteShell';
import { Alert } from '../../components/ui/Alert';
import { Icon } from '../../components/ui/Icon';
import { PaperCard } from '../../components/ui/PaperCard';
import { Tag } from '../../components/ui/Tag';
import { LoadingScreen } from '../../components/ui/Loading';
import { ScoreStamp } from '../../components/report/ScoreStamp';
import { useAuth } from '../../app/providers';
import { db } from '../../lib/firebase';
import { timeLabel } from '../../lib/profile';
import type { CaseSession } from '../../../shared/contracts/case';

export function StudentArchive() {
  const { profile } = useAuth();
  const [sessions, setSessions] = useState<CaseSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    async function load() {
      if (!profile?.uid) return;
      try {
        const snap = await getDocs(
          query(
            collection(db, 'fcCaseSessions'),
            where('studentUid', '==', profile.uid),
            orderBy('startedAt', 'desc'),
          ),
        );
        if (!active) return;
        setSessions(
          snap.docs
            .map((item) => ({ ...(item.data() as CaseSession), id: item.id }))
            .filter((item) => item.status === 'report'),
        );
      } catch {
        if (active) setError('보관함을 불러오지 못했어요.');
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [profile?.uid]);

  if (loading) {
    return (
      <SiteShell>
        <LoadingScreen label="사건 보관함을 열고 있어요" />
      </SiteShell>
    );
  }

  return (
    <SiteShell>
      <div className="container archive-page">
        <header className="page-head">
          <div>
            <span className="eyebrow">CASE ARCHIVE</span>
            <h1>내 사건 보관함</h1>
            <p className="muted">수사한 사건과 등급을 모아 봐요. 친구 등수는 없어요.</p>
          </div>
          <Link to="/student" className="btn btn--outline">
            <Icon name="arrow-left" width={17} height={17} />
            사건 목록
          </Link>
        </header>
        {error ? <Alert>{error}</Alert> : null}
        {sessions.length === 0 ? (
          <PaperCard className="empty-state">
            <Icon name="archive" width={34} height={34} />
            <h2>아직 완료한 사건이 없어요</h2>
            <p>첫 사건을 해결하면 이곳에 수사 보고서가 쌓여요.</p>
            <Link to="/student" className="btn btn--primary btn-pulse">사건 열기</Link>
          </PaperCard>
        ) : (
          <div className="archive-grid">
            {sessions.map((session) => (
              <PaperCard key={session.id} className="archive-card">
                <div className="row row--between">
                  <Tag tone="paper">{session.report?.caseNumber ?? 'CASE'}</Tag>
                  <span className="tiny muted">{timeLabel(session.submittedAt)}</span>
                </div>
                <ScoreStamp rank={session.report?.rank ?? '견습 수사관'} total={session.scores?.total ?? 0} />
                <p>{session.report?.coachNote}</p>
                <div className="archive-card__stats">
                  <span>잡은 오류 <strong>{session.report?.caught.length ?? 0}</strong></span>
                  <span>놓친 오류 <strong>{session.report?.missed.length ?? 0}</strong></span>
                  <span>헛짚은 주장 <strong>{session.report?.falseAlarms.length ?? 0}</strong></span>
                </div>
                <Link to={`/student/report/${session.id}`} className="btn btn--sm btn--outline">
                  보고서 다시 보기
                  <Icon name="arrow-right" width={16} height={16} />
                </Link>
              </PaperCard>
            ))}
          </div>
        )}
      </div>
    </SiteShell>
  );
}
