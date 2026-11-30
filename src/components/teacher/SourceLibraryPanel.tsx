import { useEffect, useState } from 'react';
import { Icon } from '../ui/Icon';
import { Tag } from '../ui/Tag';
import { SOURCE_TYPE_LABEL } from '../../lib/format';
import {
  deleteTeacherSource,
  listTeacherSources,
  type LibrarySource,
} from '../../lib/sourceLibrary';
import type { TeacherSourceInput } from '../../../shared/contracts/case';

interface SourceLibraryPanelProps {
  teacherId: string;
  remainingSlots: number;
  disabled?: boolean;
  refreshKey: number;
  onPick: (source: TeacherSourceInput) => void;
}

function sourceLabel(source: LibrarySource): string {
  return `${SOURCE_TYPE_LABEL[source.type] ?? '자료'} · ${source.publisher || '발행처 없음'} · ${source.date || '날짜 없음'}`;
}

export function SourceLibraryPanel({
  teacherId,
  remainingSlots,
  disabled = false,
  refreshKey,
  onPick,
}: SourceLibraryPanelProps) {
  const [open, setOpen] = useState(false);
  const [sources, setSources] = useState<LibrarySource[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    if (!open || !teacherId) return;
    setLoading(true);
    listTeacherSources(teacherId)
      .then((items) => {
        if (active) {
          setSources(items);
          setError('');
        }
      })
      .catch(() => {
        if (active) setError('자료 라이브러리를 불러오지 못했어요. 잠시 뒤 다시 시도해 주세요.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [open, teacherId, refreshKey]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(''), 2200);
    return () => window.clearTimeout(timer);
  }, [notice]);

  function pick(source: LibrarySource) {
    if (remainingSlots <= 0) {
      setNotice('자료가 5개라 더 넣을 수 없어요. 기존 자료를 빼고 다시 시도해 주세요.');
      return;
    }
    onPick(source);
    setNotice(`“${source.title}”을(를) 자료 카드로 넣었어요.`);
  }

  async function remove(source: LibrarySource) {
    if (!window.confirm(`“${source.title}”을(를) 라이브러리에서 지울까요?`)) return;
    setDeletingId(source.id);
    try {
      await deleteTeacherSource(source.id);
      setSources((current) => current.filter((item) => item.id !== source.id));
      setNotice('라이브러리에서 지웠어요.');
    } catch {
      setNotice('지우지 못했어요. 잠시 뒤 다시 시도해 주세요.');
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="source-library">
      <div className="source-library__head">
        <div>
          <strong>
            <Icon name="archive" width={17} height={17} /> 자료 라이브러리
          </strong>
          <p className="tiny muted">
            전에 저장한 자료 카드를 다시 써요. 본문 텍스트만 저장되고 원본 파일은 저장되지 않아요.
          </p>
        </div>
        <button
          type="button"
          className="btn btn--sm btn--outline"
          onClick={() => setOpen((current) => !current)}
          aria-expanded={open}
        >
          {open ? '접기' : `열기${sources.length > 0 ? ` (${sources.length})` : ''}`}
        </button>
      </div>

      {notice ? <p className="tiny source-library__notice" role="status">{notice}</p> : null}

      {open ? (
        <div className="source-library__body">
          {error ? <p className="tiny budget-warning">{error}</p> : null}
          {loading ? <p className="tiny muted">자료 카드를 읽는 중…</p> : null}
          {!loading && sources.length === 0 && !error ? (
            <p className="tiny muted">
              아직 저장한 자료가 없어요. 아래 자료 카드에서 “라이브러리에 저장”을 누르면 여기에 쌓여요.
            </p>
          ) : null}
          {sources.length > 0 ? (
            <ul className="source-library__list">
              {sources.map((source) => (
                <li key={source.id}>
                  <div className="source-library__main">
                    <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                      <strong>{source.title}</strong>
                      <Tag tone="paper">{source.reliability === 'primary' ? '1차' : source.reliability === 'secondary' ? '2차' : '의견'}</Tag>
                    </div>
                    <p className="tiny muted">{sourceLabel(source)}</p>
                    <p className="tiny source-library__excerpt">{source.body.slice(0, 120)}{source.body.length > 120 ? '…' : ''}</p>
                  </div>
                  <div className="source-library__actions">
                    <button
                      type="button"
                      className="btn btn--sm btn--outline"
                      onClick={() => pick(source)}
                      disabled={disabled || remainingSlots <= 0}
                    >
                      불러오기
                    </button>
                    <button
                      type="button"
                      className="link-button"
                      onClick={() => void remove(source)}
                      disabled={disabled || deletingId === source.id}
                    >
                      {deletingId === source.id ? '지우는 중…' : '삭제'}
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          ) : null}
          <p className="tiny muted">
            라이브러리 자료는 선생님 계정에만 보여요. 학급을 삭제하면 함께 지워집니다.
          </p>
        </div>
      ) : null}
    </div>
  );
}
