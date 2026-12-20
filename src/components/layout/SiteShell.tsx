import { useState, type ReactNode } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../../app/providers';
import { Icon } from '../ui/Icon';
import { UpdateLogModal } from '../ui/UpdateLogModal';

function Logo() {
  return (
    <Link to="/" className="logo" aria-label="팩트체크 수사대 홈">
      <span className="logo__mark" aria-hidden="true">
        <Icon name="search" width={24} height={24} />
      </span>
      <span className="logo__text">
        <strong>팩트체크 수사대</strong>
        <small>FACT CHECK DETECTIVE</small>
      </span>
    </Link>
  );
}

export function SiteHeader() {
  const { profile, signOutUser } = useAuth();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  const [logOpen, setLogOpen] = useState(false);
  const isTeacher = profile?.role === 'teacher' || profile?.role === 'admin';

  async function handleSignOut() {
    await signOutUser();
    navigate('/', { replace: true });
  }

  return (
    <>
      <header className="site-header">
        <div className="site-header__inner">
          <Logo />
          <button
            type="button"
            className="site-menu-button"
            onClick={() => setMenuOpen((open) => !open)}
            aria-expanded={menuOpen}
            aria-label="메뉴 열기"
          >
            <Icon name={menuOpen ? 'x' : 'menu'} width={22} height={22} />
          </button>
          <nav className={`site-nav${menuOpen ? ' site-nav--open' : ''}`} aria-label="주요 메뉴">
            {profile?.role === 'student' ? (
              <>
                <NavLink to="/student" onClick={() => setMenuOpen(false)}>
                  내 사건
                </NavLink>
                <NavLink to="/student/archive" onClick={() => setMenuOpen(false)}>
                  보관함
                </NavLink>
              </>
            ) : isTeacher ? (
              <>
                <NavLink to="/teacher" end onClick={() => setMenuOpen(false)}>
                  대시보드
                </NavLink>
                <NavLink to="/teacher/cases" onClick={() => setMenuOpen(false)}>
                  사건 파일
                </NavLink>
                <NavLink to="/teacher/settings" onClick={() => setMenuOpen(false)}>
                  설정
                </NavLink>
                {profile?.role === 'admin' ? (
                  <>
                    <NavLink to="/admin/teachers" onClick={() => setMenuOpen(false)}>
                      교사 관리
                    </NavLink>
                    <NavLink to="/admin/ops" onClick={() => setMenuOpen(false)}>
                      운영
                    </NavLink>
                  </>
                ) : null}
              </>
            ) : (
              <>
                <a href="/#how" onClick={() => setMenuOpen(false)}>
                  수사 방법
                </a>
                <Link to="/login" onClick={() => setMenuOpen(false)}>
                  교사 로그인
                </Link>
                <Link to="/join" className="nav-join" onClick={() => setMenuOpen(false)}>
                  학급 코드 입장
                </Link>
              </>
            )}
            <button
              type="button"
              className="nav-text-button"
              onClick={() => {
                setLogOpen(true);
                setMenuOpen(false);
              }}
            >
              업데이트 내역
            </button>
            {profile ? (
              <button type="button" className="nav-text-button nav-text-button--quiet" onClick={handleSignOut}>
                <Icon name="logout" width={16} height={16} />
                나가기
              </button>
            ) : null}
          </nav>
        </div>
      </header>
      <UpdateLogModal open={logOpen} onClose={() => setLogOpen(false)} />
    </>
  );
}

export function SiteFooter() {
  const [logOpen, setLogOpen] = useState(false);
  return (
    <>
      <footer className="site-footer">
        <div className="site-footer__inner">
          <div>
            <strong>팩트체크 수사대</strong>
            <p className="tiny muted">
              모든 사건은 수업용 가상 사건입니다. 실제 인물·단체·정치·종교와 관련이 없습니다.
            </p>
          </div>
          <div className="site-footer__links">
            <Link to="/privacy">개인정보 안내</Link>
            <button type="button" onClick={() => setLogOpen(true)}>
              업데이트 내역
            </button>
            <span className="tiny muted">AI 키는 사용자 브라우저에만 보관됩니다.</span>
          </div>
        </div>
      </footer>
      <UpdateLogModal open={logOpen} onClose={() => setLogOpen(false)} />
    </>
  );
}

export function SiteShell({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div className={`page ${className}`.trim()}>
      <a href="#main-content" className="skip-link">본문으로 바로가기</a>
      <SiteHeader />
      <main className="page__main" id="main-content" tabIndex={-1}>{children}</main>
      <SiteFooter />
    </div>
  );
}
