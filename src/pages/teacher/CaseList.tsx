import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { SiteShell } from '../../components/layout/SiteShell';
import { Alert } from '../../components/ui/Alert';
import { Icon } from '../../components/ui/Icon';
import { PaperCard } from '../../components/ui/PaperCard';
import { Tag } from '../../components/ui/Tag';
import { LoadingScreen } from '../../components/ui/Loading';
import { useAuth } from '../../app/providers';
import { db } from '../../lib/firebase';
import { CASE_STATUS_LABEL, DIFFICULTY_LABEL, GRADE_LABEL } from '../../lib/format';
import { timeLabel } from '../../lib/profile';
import type { CaseStatus, FactCase } from '../../../shared/contracts/case';

const FILTERS: { key: 'all' | CaseStatus; label: string }[] = [
  { key: 'all', label: '전체' },
  { key: 'review', label: '검토 대기' },
  { key: 'published', label: '공개 중' },
  { key: 'archived', label: '보관' },
];

export function TeacherCaseList() {
  const { profile } = useAuth();
  const [cases, setCases] = useState<FactCase[]>([]);
  const [filter, setFilter] = useState<'all' | CaseStatus>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    async function load() {
      if (!profile?.classroomId) return;
      try {
        const snap = await getDocs(
          query(collection(db, 'fcCases'), where('classroomId', '==', profile.classroomId)),
        );
        if (!active) return;
        setCases(
          snap.docs
            .map((item) => ({ ...(item.data() as FactCase), id: item.id }))
            .sort((a, b) => a.caseNumber.localeCompare(b.caseNumber)),
        );
      } catch {
        if (active) setError('사건 파일을 불러오지 못했어요.');
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [profile?.classroomId]);

  const filtered = useMemo(
    () => (filter === 'all' ? cases : cases.filter((item) => item.status === filter)),
    [cases, filter],
  );

  if (loading) {
    return (
      <SiteShell>
        <LoadingScreen label="사건 파일을 정리하고 있어요" />
      </SiteShell>
    );
  }

  return (
    <SiteShell>
      <div className="container case-list-page">
        <header className="page-head">
          <div>
            <span className="eyebrow">CASE LIBRARY</span>
            <h1>사건 파일</h1>
            <p className="muted">기본 사건 4개가 준비되어 있어요. AI로 새 사건을 만들고 검토한 뒤 공개하세요.</p>
          </div>
          <div className="page-head__actions">
            <Link to="/teacher" className="btn btn--outline">
              <Icon name="arrow-left" width={17} height={17} /> 대시보드
            </Link>
            <Link to="/teacher/cases/new" className="btn btn--primary btn-pulse">
              <Icon name="plus" width={17} height={17} /> 사건 만들기
            </Link>
          </div>
        </header>

        {error ? <Alert>{error}</Alert> : null}

        <div className="filter-tabs" role="tablist" aria-label="사건 상태">
          {FILTERS.map((item) => (
            <button
              key={item.key}
              type="button"
              role="tab"
              aria-selected={filter === item.key}
              className={filter === item.key ? 'is-active' : ''}
              onClick={() => setFilter(item.key)}
            >
              {item.label}
              <span>{item.key === 'all' ? cases.length : cases.filter((entry) => entry.status === item.key).length}</span>
            </button>
          ))}
        </div>

        {filtered.length === 0 ? (
          <PaperCard className="empty-state">
            <Icon name="folder" width={34} height={34} />
            <h2>이 상태의 사건이 없어요</h2>
            <p>새 사건을 만들면 검토 대기 상태로 저장돼요.</p>
            <Link to="/teacher/cases/new" className="btn btn--primary btn-pulse">사건 만들기</Link>
          </PaperCard>
        ) : (
          <div className="case-table">
            {filtered.map((item) => (
              <PaperCard key={item.id} className="case-row">
                <div className="case-row__num">
                  <span className="mono">{item.caseNumber}</span>
                  <Tag tone={item.status === 'published' ? 'teal' : item.status === 'review' ? 'sun' : 'muted'}>
                    {CASE_STATUS_LABEL[item.status]}
                  </Tag>
                </div>
                <div className="case-row__main">
                  <h3>{item.title}</h3>
                  <p className="tiny muted">
                    {GRADE_LABEL[item.gradeBand]} · {DIFFICULTY_LABEL[item.difficulty]} · 자료 {item.sourceCount}개 · 오류 {item.errorCount ?? '—'}개
                  </p>
                </div>
                <div className="case-row__meta">
                  <span className="tiny muted">{timeLabel(item.updatedAt)}</span>
                  <Link to={`/teacher/cases/${item.id}`} className="btn btn--sm btn--outline">
                    검토
                    <Icon name="arrow-right" width={15} height={15} />
                  </Link>
                </div>
              </PaperCard>
            ))}
          </div>
        )}

        <PaperCard tint="teal" className="upload-note">
          <Icon name="upload" width={22} height={22} />
          <div>
            <strong>교사 자료 업로드 모드는 다음 단계에서 열려요</strong>
            <p>
              지금은 주제로 사건을 만드는 A 모드만 지원해요. 파일럿에서 근거 검증이 안정되면
              교사 자료를 바탕으로 기사를 만드는 B 모드를 추가할 계획입니다.
            </p>
          </div>
        </PaperCard>
      </div>
    </SiteShell>
  );
}
