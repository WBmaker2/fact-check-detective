import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../app/providers';
import { LoadingScreen } from '../ui/Loading';

function useProfileProbe(shouldProbe: boolean): boolean {
  const { refreshProfile } = useAuth();
  const [probing, setProbing] = useState(false);
  const tried = useRef(false);

  useEffect(() => {
    if (!shouldProbe || tried.current) return;
    tried.current = true;
    setProbing(true);
    refreshProfile()
      .catch(() => undefined)
      .finally(() => setProbing(false));
  }, [shouldProbe, refreshProfile]);

  return shouldProbe && (!tried.current || probing);
}

export function RequireStudent({ children }: { children: ReactNode }) {
  const { user, profile, loading } = useAuth();
  const location = useLocation();
  const probing = useProfileProbe(Boolean(user && !profile && !loading));

  if (loading || probing) return <LoadingScreen label="내 사건 파일을 찾고 있어요" />;
  if (!user || !profile) return <Navigate to="/join" state={{ from: location.pathname }} replace />;
  if (profile.role === 'teacher' || profile.role === 'admin') return <Navigate to="/teacher" replace />;
  return <>{children}</>;
}

export function RequireAdmin({ children }: { children: ReactNode }) {
  const { user, profile, loading } = useAuth();
  const location = useLocation();
  const probing = useProfileProbe(Boolean(user && !profile && !loading));

  if (loading || probing) return <LoadingScreen label="운영 기록을 열고 있어요" />;
  if (!user || !profile) return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  if (profile.role !== 'admin') {
    return <Navigate to={profile.role === 'student' ? '/student' : '/teacher'} replace />;
  }
  return <>{children}</>;
}

export function RequireTeacher({ children }: { children: ReactNode }) {
  const { user, profile, loading, signOutUser } = useAuth();
  const location = useLocation();
  const probing = useProfileProbe(Boolean(user && !profile && !loading));

  if (loading || probing) return <LoadingScreen label="선생님 사건함을 열고 있어요" />;
  if (!user) return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  if (!profile) return <Navigate to="/login" replace />;
  if (profile.role === 'student') return <Navigate to="/student" replace />;
  if (profile.active === false) {
    return (
      <div className="center-screen">
        <div className="stack center-text" style={{ maxWidth: 460, alignItems: 'center' }}>
          <h1>선생님 이용이 중지되었어요</h1>
          <p className="muted">관리자에게 다시 허용을 요청해 주세요. 기존 학급과 사건은 그대로 남아 있어요.</p>
          <button type="button" className="btn btn--primary" onClick={() => void signOutUser()}>
            로그아웃
          </button>
        </div>
      </div>
    );
  }
  return <>{children}</>;
}
