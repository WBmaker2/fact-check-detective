import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { doc, getDoc } from 'firebase/firestore';
import { SiteShell } from '../../components/layout/SiteShell';
import { Alert } from '../../components/ui/Alert';
import { Icon } from '../../components/ui/Icon';
import { LoadingScreen } from '../../components/ui/Loading';
import { CaseReportView } from '../../components/report/CaseReportView';
import { useAuth } from '../../app/providers';
import { db } from '../../lib/firebase';
import type { CaseSession } from '../../../shared/contracts/case';

export function StudentReport() {
  const { sessionId = '' } = useParams();
  const navigate = useNavigate();
  const { profile } = useAuth();
  const [session, setSession] = useState<CaseSession | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    async function load() {
      if (!sessionId) return;
      try {
        const snap = await getDoc(doc(db, 'fcCaseSessions', sessionId));
        if (!active) return;
        if (!snap.exists()) {
          setError('수사 기록을 찾을 수 없어요.');
          return;
        }
        const data = { ...(snap.data() as CaseSession), id: snap.id };
        if (data.studentUid !== profile?.uid) {
          setError('이 수사 기록을 볼 수 없어요.');
          return;
        }
        setSession(data);
        if (data.status === 'investigating') {
          navigate(`/student/case/${data.caseId}`, { replace: true });
        }
      } catch {
        if (active) setError('수사 기록을 불러오지 못했어요.');
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [sessionId, profile?.uid, navigate]);

  if (loading) {
    return (
      <SiteShell>
        <LoadingScreen label="수사 보고서를 정리하고 있어요" />
      </SiteShell>
    );
  }

  return (
    <SiteShell>
      <div className="container report-page">
        {error ? <Alert>{error}</Alert> : null}
        {!error && session?.report ? (
          <>
            <div className="report-page__top">
              <Link to="/student" className="link-button">
                <Icon name="arrow-left" width={16} height={16} /> 사건 목록
              </Link>
              <span className="tiny muted">정답 전체는 공개하지 않아요. 자료 위치만 다시 보여 줘요.</span>
            </div>
            <CaseReportView report={session.report} mode="student" />
            <div className="report-actions">
              <Link to="/student" className="btn btn--primary btn-pulse">
                다음 사건 보기
                <Icon name="arrow-right" width={18} height={18} />
              </Link>
              <Link to="/student/archive" className="btn btn--outline">
                <Icon name="archive" width={17} height={17} />
                사건 보관함
              </Link>
            </div>
          </>
        ) : null}
        {!error && session && !session.report ? (
          <Alert variant="info">아직 수사 보고서가 준비되지 않았어요. 잠시 뒤 새로고침해 주세요.</Alert>
        ) : null}
      </div>
    </SiteShell>
  );
}
