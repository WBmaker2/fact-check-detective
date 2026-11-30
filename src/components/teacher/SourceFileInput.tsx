import { useRef, useState } from 'react';
import { Icon } from '../ui/Icon';
import { SourceTextPreview } from './SourceTextPreview';
import {
  ExtractionError,
  MAX_SOURCE_FILES,
  extractDocument,
  formatFileSize,
  sourceFileKey,
  validateSourceFile,
  type ExtractedDocument,
} from '../../lib/extractDocument';
import type { TeacherSourceInput } from '../../../shared/contracts/case';

type EntryStatus = 'queued' | 'extracting' | 'done' | 'error' | 'added';

interface FileEntry {
  id: string;
  file: File;
  key: string;
  status: EntryStatus;
  document?: ExtractedDocument;
  error?: string;
  warning?: string;
}

interface SourceFileInputProps {
  /** 지금 더 넣을 수 있는 파일 수. 이미 채운 자료 카드는 제외한 값이다. */
  maxFiles: number;
  existingKeys: string[];
  disabled?: boolean;
  onAdd: (source: TeacherSourceInput, fileKey: string) => void;
  onManualEntry: () => void;
}

let entrySequence = 0;

function nextEntryId(): string {
  entrySequence += 1;
  return `source-file-${entrySequence}`;
}

export function SourceFileInput({
  maxFiles,
  existingKeys,
  disabled = false,
  onAdd,
  onManualEntry,
}: SourceFileInputProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [entries, setEntries] = useState<FileEntry[]>([]);
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  const previewEntry = entries.find((entry) => entry.id === previewId) ?? null;
  const pendingCount = entries.filter((entry) => entry.status !== 'error' && entry.status !== 'added').length;
  const canAddMore = pendingCount < maxFiles;

  function patchEntry(id: string, patch: Partial<FileEntry>) {
    setEntries((current) => current.map((entry) => (entry.id === id ? { ...entry, ...patch } : entry)));
  }

  async function readEntry(entry: FileEntry, openOnSuccess: boolean) {
    patchEntry(entry.id, { status: 'extracting', error: undefined });
    try {
      const document = await extractDocument(entry.file);
      patchEntry(entry.id, { status: 'done', document });
      if (openOnSuccess) setPreviewId(entry.id);
    } catch (caught) {
      const message =
        caught instanceof ExtractionError
          ? caught.message
          : '파일을 읽지 못했어요. 직접 붙여넣어 주세요.';
      patchEntry(entry.id, { status: 'error', error: message });
    }
  }

  async function handleFiles(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;
    setNotice('');
    const selected = [...fileList];
    const remaining = Math.max(0, maxFiles - pendingCount);
    if (remaining === 0) {
      setNotice(`자료는 최대 ${MAX_SOURCE_FILES}개까지 넣을 수 있어요. 기존 자료를 빼고 다시 시도해 주세요.`);
      if (inputRef.current) inputRef.current.value = '';
      return;
    }

    const keys = new Set(existingKeys);
    for (const entry of entries) {
      if (entry.status !== 'error') keys.add(entry.key);
    }
    const alreadyAdded = (key: string) =>
      keys.has(key) || [...keys].some((existing) => existing.startsWith(`${key}#part-`));

    const nextEntries: FileEntry[] = [];
    let validAdded = 0;
    let skippedForLimit = 0;
    for (const file of selected) {
      const key = sourceFileKey(file);
      const validation = validateSourceFile(file);
      if (validation.error) {
        nextEntries.push({ id: nextEntryId(), file, key, status: 'error', error: validation.error });
        continue;
      }
      if (validAdded >= remaining) {
        skippedForLimit += 1;
        continue;
      }
      const duplicate = validation.warning ?? (alreadyAdded(key) ? '같은 이름과 크기의 파일을 이미 넣었어요. 중복되지 않는지 확인해 주세요.' : undefined);
      nextEntries.push({ id: nextEntryId(), file, key, status: 'queued', warning: duplicate });
      keys.add(key);
      validAdded += 1;
    }

    setEntries((current) => [...current, ...nextEntries]);
    if (skippedForLimit > 0) {
      setNotice(`자료는 최대 ${MAX_SOURCE_FILES}개까지예요. ${skippedForLimit}개 파일은 넣지 않았어요.`);
    }
    if (inputRef.current) inputRef.current.value = '';
    if (nextEntries.length === 0) return;

    const shouldOpenOne = validAdded === 1;
    setBusy(true);
    try {
      for (const entry of nextEntries.filter((item) => item.status === 'queued')) {
        await readEntry(entry, shouldOpenOne);
      }
    } finally {
      setBusy(false);
    }
  }

  async function retryEntry(entry: FileEntry) {
    setNotice('');
    setBusy(true);
    try {
      await readEntry(entry, true);
    } finally {
      setBusy(false);
    }
  }

  function removeEntry(id: string) {
    if (previewId === id) setPreviewId(null);
    setEntries((current) => current.filter((entry) => entry.id !== id));
  }

  function confirmPreview(sources: TeacherSourceInput[]) {
    if (!previewEntry) return;
    if (sources.length === 0) return;
    if (sources.length > maxFiles) {
      setNotice(`지금은 자료를 ${maxFiles}개까지 더 넣을 수 있어요. 조각을 줄이거나 기존 자료를 빼 주세요.`);
      return;
    }
    sources.forEach((source, index) => {
      onAdd(
        source,
        sources.length > 1 ? `${previewEntry.key}#part-${index + 1}` : previewEntry.key,
      );
    });
    patchEntry(previewEntry.id, { status: 'added' });
    setPreviewId(null);
  }

  return (
    <div className="source-file-box">
      <div className="source-file-box__head">
        <div>
          <strong>PDF·DOCX·HWP·HWPX 파일 추가</strong>
          <p className="tiny muted">
            파일은 브라우저에서만 읽고, 원본은 서버에 저장하지 않아요. 파일당 5MB, 최대 5개.
          </p>
        </div>
        <button
          type="button"
          className="btn btn--sm btn--outline"
          onClick={() => inputRef.current?.click()}
          disabled={disabled || busy || !canAddMore}
        >
          <Icon name="upload" width={15} height={15} /> 파일 선택
        </button>
        <input
          ref={inputRef}
          className="visually-hidden"
          type="file"
          accept=".pdf,.docx,.hwp,.hwpx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/x-hwp,application/haansofthwp,application/haansofthwpx,application/vnd.hancom.hwpx"
          multiple
          tabIndex={-1}
          aria-hidden="true"
          onChange={(event) => void handleFiles(event.target.files)}
        />
      </div>

      {notice ? <p className="tiny budget-warning" role="status">{notice}</p> : null}
      {!canAddMore && maxFiles <= pendingCount ? (
        <p className="tiny muted">자료가 가득 찼어요. 기존 자료를 빼면 파일을 더 넣을 수 있어요.</p>
      ) : null}

      {entries.length > 0 ? (
        <ul className="source-file-list">
          {entries.map((entry) => (
            <li key={entry.id} className={`source-file source-file--${entry.status}`}>
              <span className="source-file__icon"><Icon name="file" width={18} height={18} /></span>
              <div className="source-file__main">
                <strong>{entry.file.name}</strong>
                <p className="tiny muted">
                  {formatFileSize(entry.file.size)}
                  {entry.status === 'extracting' ? ' · 텍스트를 읽는 중…' : ''}
                  {entry.status === 'done' && entry.document
                    ? ` · ${entry.document.pageCount ? `${entry.document.pageCount}쪽 · ` : ''}${entry.document.text.length.toLocaleString('ko-KR')}자 추출`
                    : ''}
                  {entry.status === 'added' ? ' · 자료 카드에 추가됨' : ''}
                </p>
                {entry.warning ? <p className="tiny source-file__warning">{entry.warning}</p> : null}
                {entry.error ? <p className="tiny source-file__error">{entry.error}</p> : null}
              </div>
              <div className="source-file__actions">
                {entry.status === 'done' ? (
                  <button type="button" className="btn btn--sm btn--outline" onClick={() => setPreviewId(entry.id)}>
                    미리보기
                  </button>
                ) : null}
                {entry.status === 'error' ? (
                  <>
                    <button type="button" className="btn btn--sm btn--outline" onClick={() => void retryEntry(entry)} disabled={busy}>
                      다시 시도
                    </button>
                    <button type="button" className="link-button" onClick={onManualEntry}>
                      직접 붙여넣기
                    </button>
                  </>
                ) : null}
                <button
                  type="button"
                  className="icon-button icon-button--sm"
                  onClick={() => removeEntry(entry.id)}
                  aria-label={`${entry.file.name} 빼기`}
                  disabled={entry.status === 'extracting'}
                >
                  <Icon name="x" width={16} height={16} />
                </button>
              </div>
            </li>
          ))}
        </ul>
      ) : null}

      {previewEntry?.document ? (
        <SourceTextPreview
          document={previewEntry.document}
          maxParts={Math.max(1, maxFiles)}
          onClose={() => setPreviewId(null)}
          onConfirm={confirmPreview}
        />
      ) : null}
    </div>
  );
}
