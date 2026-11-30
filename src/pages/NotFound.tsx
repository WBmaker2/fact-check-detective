import { Link } from 'react-router-dom';
import { SiteShell } from '../components/layout/SiteShell';
import { Icon } from '../components/ui/Icon';
import { PaperCard } from '../components/ui/PaperCard';

export function NotFound() {
  return (
    <SiteShell>
      <div className="container narrow">
        <PaperCard className="center-text" tint="manila">
          <span className="stamp stamp--stamp" style={{ display: 'inline-block' }}>CASE MISSING</span>
          <h1 style={{ marginTop: 20 }}>사건 파일을 찾을 수 없어요</h1>
          <p className="muted">주소가 바뀌었거나 보관된 사건일 수 있어요.</p>
          <div className="row" style={{ justifyContent: 'center', marginTop: 20 }}>
            <Link to="/" className="btn btn--primary">
              <Icon name="home" width={18} height={18} />
              처음으로
            </Link>
          </div>
        </PaperCard>
      </div>
    </SiteShell>
  );
}
