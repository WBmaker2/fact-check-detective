import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { SiteShell } from '../../components/layout/SiteShell';
import { AdminNav } from '../../components/admin/AdminNav';
import { Alert } from '../../components/ui/Alert';
import { Icon } from '../../components/ui/Icon';
import { LoadingScreen } from '../../components/ui/Loading';
import { Modal } from '../../components/ui/Modal';
import { PaperCard } from '../../components/ui/PaperCard';
import { StickerButton } from '../../components/ui/StickerButton';
import { Tag } from '../../components/ui/Tag';
import { api } from '../../lib/functions';
import { AppError, toAppError } from '../../lib/errors';
import { timeLabel } from '../../lib/profile';
import type {
  AdminTeacherEntry,
  AdminTeacherListResponse,
  TeacherAllowlistSource,
} from '../../../shared/contracts/admin';

function sourceLabel(source: TeacherAllowlistSource): string {
  return source === 'factcheck' ? '팩트체크 수사대' : '티칭 랩 공용';
}

export function AdminTeachers() {
  const [data, setData] = useState<AdminTeacherListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<AppError | null>(null);
  const [notice, setNotice] = useState('');
  const [search, setSearch] = useState('');

  const [createEmail, setCreateEmail] = useState('');
  const [createNote, setCreateNote] = useState('');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<AppError | null>(null);

  const [editing, setEditing] = useState<AdminTeacherEntry | null>(null);
  const [editEmail, setEditEmail] = useState('');
  const [editNote, setEditNote] = useState('');
  const [editActive, setEditActive] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editError, setEditError] = useState<AppError | null>(null);

  const [deletingTarget, setDeletingTarget] = useState<AdminTeacherEntry | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<AppError | null>(null);

  async function load(initial = false) {
    if (initial) setLoading(true);
    else setRefreshing(true);
    try {
      const next = await api.adminTeacherList();
      setData(next);
      setError(null);
    } catch (caught) {
      setError(toAppError(caught));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }

  useEffect(() => {
    void load(true);
  }, []);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(''), 2400);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const teachers = data?.teachers ?? [];
  const activeCount = teachers.filter((teacher) => teacher.active).length;
  const inactiveCount = teachers.length - activeCount;
  const adminCount = (data?.masterEmails.length ?? 0) + (data?.adminEmails.length ?? 0);

  const filtered = useMemo(() => {
    const keyword = search.trim().toLowerCase();
    if (!keyword) return teachers;
    return teachers.filter(
      (teacher) =>
        teacher.email.toLowerCase().includes(keyword) ||
        teacher.note.toLowerCase().includes(keyword),
    );
  }, [teachers, search]);

  async function createTeacher(event: FormEvent) {
    event.preventDefault();
    const email = createEmail.trim();
    if (!email) {
      setCreateError(new AppError({ code: 'INVALID_INPUT', message: '교사 구글 계정을 적어 주세요.' }));
      return;
    }
    setCreating(true);
    setCreateError(null);
    try {
      await api.adminTeacherCreate({
        email,
        note: createNote.trim() || undefined,
      });
      setCreateEmail('');
      setCreateNote('');
      setNotice('교사 계정을 등록했어요.');
      await load();
    } catch (caught) {
      setCreateError(toAppError(caught));
    } finally {
      setCreating(false);
    }
  }

  function openEdit(teacher: AdminTeacherEntry) {
    setEditing(teacher);
    setEditEmail(teacher.email);
    setEditNote(teacher.note);
    setEditActive(teacher.active);
    setEditError(null);
  }

  async function saveTeacher(event: FormEvent) {
    event.preventDefault();
    if (!editing) return;
    const nextEmail = editEmail.trim();
    if (!nextEmail) {
      setEditError(new AppError({ code: 'INVALID_INPUT', message: '교사 구글 계정을 적어 주세요.' }));
      return;
    }
    setSaving(true);
    setEditError(null);
    try {
      await api.adminTeacherUpdate({
        email: editing.email,
        nextEmail,
        note: editNote.trim(),
        active: editActive,
      });
      setEditing(null);
      setNotice('교사 계정을 수정했어요.');
      await load();
    } catch (caught) {
      setEditError(toAppError(caught));
    } finally {
      setSaving(false);
    }
  }

  async function deleteTeacher() {
    if (!deletingTarget) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await api.adminTeacherDelete({ email: deletingTarget.email });
      setDeletingTarget(null);
      setNotice('교사 계정을 삭제했어요.');
      await load();
    } catch (caught) {
      setDeleteError(toAppError(caught));
    } finally {
      setDeleting(false);
    }
  }

  if (loading) {
    return (
      <SiteShell>
        <LoadingScreen label="교사 허용 목록을 열고 있어요" />
      </SiteShell>
    );
  }

  return (
    <SiteShell>
      <div className="container admin-room">
        <header className="page-head">
          <div>
            <span className="eyebrow">TEACHER ACCESS · ADMIN</span>
            <h1>교사 계정 관리</h1>
            <p className="muted">
              교사가 Google 계정으로 로그인할 수 있도록 허용 목록을 관리합니다.
              등록된 계정은 바로 선생님 화면을 사용할 수 있어요.
            </p>
          </div>
          <div className="page-head__actions">
            <Link to="/teacher" className="btn btn--outline">
              <Icon name="school" width={17} height={17} /> 교사 화면
            </Link>
            <button type="button" className="btn btn--outline" onClick={() => void load()} disabled={refreshing}>
              <Icon name="refresh" width={17} height={17} /> {refreshing ? '새로 읽는 중…' : '새로고침'}
            </button>
          </div>
        </header>

        <AdminNav />

        {error ? (
          <div className="admin-alert">
            <Alert requestId={error.requestId}>{error.message}</Alert>
            <button type="button" className="btn btn--sm btn--outline" onClick={() => void load(true)}>
              다시 시도
            </button>
          </div>
        ) : null}

        <div className="stat-grid admin-stat-grid">
          <PaperCard className="stat-card">
            <span className="stat-card__icon"><Icon name="users" width={22} height={22} /></span>
            <span className="tiny muted">등록된 교사</span>
            <strong>{teachers.length}<small>명</small></strong>
            <span className="tiny muted">허용 목록 기준</span>
          </PaperCard>
          <PaperCard className="stat-card">
            <span className="stat-card__icon"><Icon name="check-circle" width={22} height={22} /></span>
            <span className="tiny muted">사용 중</span>
            <strong>{activeCount}<small>명</small></strong>
            <span className="tiny muted">Google 로그인 가능</span>
          </PaperCard>
          <PaperCard className="stat-card">
            <span className="stat-card__icon"><Icon name="lock" width={22} height={22} /></span>
            <span className="tiny muted">사용 중지</span>
            <strong>{inactiveCount}<small>명</small></strong>
            <span className="tiny muted">로그인 차단</span>
          </PaperCard>
          <PaperCard className="stat-card">
            <span className="stat-card__icon"><Icon name="key" width={22} height={22} /></span>
            <span className="tiny muted">관리자 계정</span>
            <strong>{adminCount}<small>개</small></strong>
            <span className="tiny muted">이 화면에서 보호됨</span>
          </PaperCard>
        </div>

        <PaperCard tint="manila" className="admin-create">
          <div className="admin-create__head">
            <div>
              <span className="eyebrow">NEW TEACHER</span>
              <h2>교사 구글 계정 등록</h2>
              <p className="tiny muted">
                학교에서 사용하는 Google 계정 이메일을 그대로 적어 주세요. 등록 즉시 로그인할 수 있어요.
              </p>
            </div>
            <Tag tone="teal">관리자만</Tag>
          </div>
          <form className="admin-create__form" onSubmit={createTeacher}>
            <label className="field">
              <span>교사 구글 계정</span>
              <input
                className="input"
                type="email"
                value={createEmail}
                onChange={(event) => setCreateEmail(event.target.value)}
                placeholder="teacher@gmail.com"
                maxLength={120}
                autoComplete="off"
                required
              />
            </label>
            <label className="field">
              <span>메모 (선택)</span>
              <input
                className="input"
                value={createNote}
                onChange={(event) => setCreateNote(event.target.value)}
                placeholder="예: 김선생님 · 5학년"
                maxLength={100}
                autoComplete="off"
              />
            </label>
            <StickerButton type="submit" variant="primary" iconAfter="plus" loading={creating}>
              교사 등록
            </StickerButton>
          </form>
          {createError ? (
            <div className="admin-form-alert">
              <Alert requestId={createError.requestId}>{createError.message}</Alert>
            </div>
          ) : null}
        </PaperCard>

        <PaperCard className="admin-owners">
          <div className="row row--between admin-owners__head">
            <div>
              <span className="eyebrow">ADMIN ACCOUNTS</span>
              <h2>관리자 계정</h2>
            </div>
            <Tag tone="stamp">보호됨</Tag>
          </div>
          <p className="tiny muted">
            최고 관리자와 추가 관리자 계정은 교사 허용 목록에서 수정하거나 삭제할 수 없어요.
          </p>
          <ul className="admin-owners__list">
            {(data?.masterEmails ?? []).map((email) => (
              <li key={`master-${email}`}>
                <Icon name="key" width={17} height={17} />
                <span className="mono">{email}</span>
                <Tag tone="stamp">최고 관리자</Tag>
              </li>
            ))}
            {(data?.adminEmails ?? []).map((email) => (
              <li key={`admin-${email}`}>
                <Icon name="key" width={17} height={17} />
                <span className="mono">{email}</span>
                <Tag tone="paper">추가 관리자</Tag>
              </li>
            ))}
          </ul>
        </PaperCard>

        <PaperCard className="admin-list">
          <div className="admin-list__head">
            <div>
              <span className="eyebrow">ALLOWLIST</span>
              <h2>등록된 교사</h2>
              <p className="tiny muted">사용을 중지해도 기존 학급과 사건 기록은 삭제되지 않아요.</p>
            </div>
            <div className="admin-list__tools">
              <label className="admin-search">
                <span className="visually-hidden">교사 검색</span>
                <Icon name="search" width={17} height={17} />
                <input
                  className="input"
                  type="search"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="이메일·메모 검색"
                />
              </label>
            </div>
          </div>

          {teachers.length === 0 ? (
            <div className="admin-empty">
              <Icon name="users" width={28} height={28} />
              <strong>아직 등록된 교사가 없어요.</strong>
              <p className="tiny muted">위에서 첫 교사 Google 계정을 등록해 주세요.</p>
            </div>
          ) : filtered.length === 0 ? (
            <div className="admin-empty">
              <Icon name="search" width={28} height={28} />
              <strong>검색 결과가 없어요.</strong>
              <p className="tiny muted">다른 이메일이나 메모로 찾아보세요.</p>
            </div>
          ) : (
            <div className="admin-table-wrap">
              <table className="admin-table">
                <caption className="visually-hidden">등록된 교사 계정 목록</caption>
                <thead>
                  <tr>
                    <th scope="col">교사 계정</th>
                    <th scope="col">상태</th>
                    <th scope="col">등록 위치</th>
                    <th scope="col">최근 수정</th>
                    <th scope="col"><span className="visually-hidden">작업</span></th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((teacher) => (
                    <tr key={teacher.email}>
                      <td>
                        <strong className="mono admin-table__email">{teacher.email}</strong>
                        {teacher.note ? <p className="tiny muted">{teacher.note}</p> : null}
                      </td>
                      <td>
                        <Tag tone={teacher.active ? 'teal' : 'sun'}>
                          {teacher.active ? '사용 중' : '사용 중지'}
                        </Tag>
                      </td>
                      <td>
                        <div className="admin-table__tags">
                          {teacher.sources.map((source) => (
                            <Tag key={source} tone={source === 'legacy' ? 'muted' : 'paper'}>
                              {sourceLabel(source)}
                            </Tag>
                          ))}
                        </div>
                      </td>
                      <td className="tiny muted">
                        {teacher.updatedAt ? timeLabel(teacher.updatedAt) : '기록 없음'}
                      </td>
                      <td>
                        <div className="admin-row-actions">
                          <button
                            type="button"
                            className="btn btn--sm btn--outline"
                            onClick={() => openEdit(teacher)}
                            aria-label={`${teacher.email} 수정`}
                          >
                            <Icon name="edit" width={15} height={15} /> 수정
                          </button>
                          <button
                            type="button"
                            className="btn btn--sm btn--ghost admin-danger-text"
                            onClick={() => {
                              setDeletingTarget(teacher);
                              setDeleteError(null);
                            }}
                            aria-label={`${teacher.email} 삭제`}
                          >
                            삭제
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </PaperCard>

        <div className="rank-note">
          <Icon name="info" width={19} height={19} />
          <p>
            <strong>Google 계정 이메일만 확인합니다.</strong> 등록된 계정은 선생님 화면에 들어올 수 있고,
            목록에서 삭제하거나 사용을 중지하면 다음 로그인부터 차단됩니다. 학생 정보는 이 화면에 표시하지 않아요.
          </p>
        </div>
      </div>

      {notice ? <div className="toast" role="status">{notice}</div> : null}

      <Modal
        open={Boolean(editing)}
        onClose={() => {
          if (!saving) setEditing(null);
        }}
        eyebrow="EDIT TEACHER"
        title="교사 계정 수정"
        footer={
          <>
            <button type="button" className="btn btn--ghost" onClick={() => setEditing(null)} disabled={saving}>
              취소
            </button>
            <StickerButton variant="primary" onClick={saveTeacher} loading={saving} iconAfter="check">
              저장
            </StickerButton>
          </>
        }
      >
        <form className="stack" onSubmit={saveTeacher}>
          <label className="field" htmlFor="admin-edit-email">
            <span>교사 구글 계정</span>
            <input
              id="admin-edit-email"
              className="input"
              type="email"
              value={editEmail}
              onChange={(event) => setEditEmail(event.target.value)}
              maxLength={120}
              autoComplete="off"
              required
            />
          </label>
          <label className="field" htmlFor="admin-edit-note">
            <span>메모 (선택)</span>
            <input
              id="admin-edit-note"
              className="input"
              value={editNote}
              onChange={(event) => setEditNote(event.target.value)}
              maxLength={100}
              autoComplete="off"
              placeholder="예: 김선생님 · 5학년"
            />
          </label>
          <div className="field">
            <span>사용 상태</span>
            <div className="segmented" role="group" aria-label="교사 계정 사용 상태">
              <button
                type="button"
                className={editActive ? 'is-active' : ''}
                aria-pressed={editActive}
                onClick={() => setEditActive(true)}
              >
                사용 중
              </button>
              <button
                type="button"
                className={!editActive ? 'is-active' : ''}
                aria-pressed={!editActive}
                onClick={() => setEditActive(false)}
              >
                사용 중지
              </button>
            </div>
          </div>
          {editing && editEmail.trim().toLowerCase() !== editing.email ? (
            <p className="tiny admin-warning">
              이메일을 바꾸면 기존 이메일로는 로그인할 수 없어요. 새 이메일 계정으로 다시 로그인해 주세요.
            </p>
          ) : null}
          {editError ? <Alert requestId={editError.requestId}>{editError.message}</Alert> : null}
        </form>
      </Modal>

      <Modal
        open={Boolean(deletingTarget)}
        onClose={() => {
          if (!deleting) setDeletingTarget(null);
        }}
        eyebrow="DELETE TEACHER"
        title="교사 계정을 삭제할까요?"
        footer={
          <>
            <button type="button" className="btn btn--ghost" onClick={() => setDeletingTarget(null)} disabled={deleting}>
              취소
            </button>
            <StickerButton variant="danger" onClick={deleteTeacher} loading={deleting} iconBefore="alert">
              계정 삭제
            </StickerButton>
          </>
        }
      >
        <p className="muted">
          <strong className="mono">{deletingTarget?.email}</strong> 계정을 허용 목록에서 삭제합니다.
          이 교사는 다음 로그인부터 선생님 화면에 들어갈 수 없어요.
        </p>
        <p className="tiny muted" style={{ marginTop: 10 }}>
          기존 학급, 사건, 학생 수사 기록은 삭제되지 않습니다.
          {deletingTarget?.sources.includes('legacy')
            ? ' 티칭 랩과 함께 쓰는 공용 목록에서도 삭제됩니다.'
            : ''}
        </p>
        {deleteError ? (
          <div style={{ marginTop: 12 }}>
            <Alert requestId={deleteError.requestId}>{deleteError.message}</Alert>
          </div>
        ) : null}
      </Modal>
    </SiteShell>
  );
}
