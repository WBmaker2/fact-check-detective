import { useMemo, useState } from 'react';
import { Alert } from '../ui/Alert';
import { Icon } from '../ui/Icon';
import { Modal } from '../ui/Modal';
import { StickerButton } from '../ui/StickerButton';
import { Tag } from '../ui/Tag';
import {
  MAX_TEXT_LENGTH,
  MIN_TEXT_LENGTH,
  findSensitivePatterns,
  formatFileSize,
  todaySourceDate,
  type ExtractedDocument,
} from '../../lib/extractDocument';
import { splitSourceText, type SourceTextPart } from '../../lib/splitSourceText';
import { RELIABILITY_LABEL, SOURCE_TYPE_LABEL } from '../../lib/format';
import type { Reliability, SourceType, TeacherSourceInput } from '../../../shared/contracts/case';

interface SourceTextPreviewProps {
  document: ExtractedDocument;
  maxParts?: number;
  onClose: () => void;
  onConfirm: (sources: TeacherSourceInput[]) => void;
}

interface EditablePart extends SourceTextPart {
  selected: boolean;
}

export function SourceTextPreview({ document, maxParts = 5, onClose, onConfirm }: SourceTextPreviewProps) {
  const [title, setTitle] = useState(document.title);
  const [publisher, setPublisher] = useState('');
  const [date, setDate] = useState(todaySourceDate());
  const [type, setType] = useState<SourceType>('notice');
  const [reliability, setReliability] = useState<Reliability>('primary');
  const [body, setBody] = useState(document.text);
  const [parts, setParts] = useState<EditablePart[] | null>(null);
  const [error, setError] = useState('');

  const sensitiveText = useMemo(
    () => (parts ? parts.map((part) => part.body).join('\n\n') : body),
    [body, parts],
  );
  const sensitive = useMemo(() => findSensitivePatterns(sensitiveText), [sensitiveText]);

  function validateMeta(): boolean {
    const cleanTitle = title.trim();
    const cleanPublisher = publisher.trim();
    if (!cleanTitle) {
      setError('자료 제목을 적어 주세요.');
      return false;
    }
    if (!cleanPublisher) {
      setError('발행처를 적어 주세요. 모르면 “교사 자료”라고 적어도 괜찮아요.');
      return false;
    }
    if (date.trim().length < 4) {
      setError('날짜를 4자 이상 적어 주세요. 예: 2026-11-30');
      return false;
    }
    return true;
  }

  function metaSources(selectedParts: EditablePart[]): TeacherSourceInput[] {
    return selectedParts.map((part) => ({
      type,
      title: part.title.trim(),
      publisher: publisher.trim(),
      date: date.trim(),
      reliability,
      body: part.body.trim(),
    }));
  }

  function confirm() {
    setError('');
    if (!validateMeta()) return;

    if (parts) {
      const selected = parts.filter((part) => part.selected);
      if (selected.length === 0) {
        setError('자료로 넣을 조각을 하나 이상 골라 주세요.');
        return;
      }
      if (selected.length > maxParts) {
        setError(`지금은 자료를 ${maxParts}개까지 더 넣을 수 있어요. 조각을 줄여 주세요.`);
        return;
      }
      const invalid = selected.find(
        (part) =>
          !part.title.trim() ||
          part.body.trim().length < MIN_TEXT_LENGTH ||
          part.body.trim().length > MAX_TEXT_LENGTH,
      );
      if (invalid) {
        setError(`조각마다 제목과 ${MIN_TEXT_LENGTH}자 이상 ${MAX_TEXT_LENGTH.toLocaleString('ko-KR')}자 이하의 본문이 필요해요.`);
        return;
      }
      onConfirm(metaSources(selected));
      return;
    }

    const cleanBody = body.trim();
    if (cleanBody.length < MIN_TEXT_LENGTH) {
      setError(`자료로 쓰려면 본문이 ${MIN_TEXT_LENGTH}자 이상 필요해요.`);
      return;
    }
    if (cleanBody.length > MAX_TEXT_LENGTH) {
      setError(`본문은 ${MAX_TEXT_LENGTH.toLocaleString('ko-KR')}자까지 넣을 수 있어요.`);
      return;
    }
    onConfirm([
      {
        type,
        title: title.trim(),
        publisher: publisher.trim(),
        date: date.trim(),
        reliability,
        body: cleanBody,
      },
    ]);
  }

  function startSplit() {
    setError('');
    const result = splitSourceText(body, title.trim() || document.title, { maxParts });
    if (result.length < 2) {
      setError('빈 줄이나 ---로 나눈 문단이 없어 여러 자료로 나누지 못했어요. 본문에 빈 줄을 넣어 구분해 주세요.');
      return;
    }
    setParts(result.map((part) => ({ ...part, selected: true })));
  }

  function updatePart(index: number, patch: Partial<EditablePart>) {
    setParts((current) =>
      current ? current.map((part, partIndex) => (partIndex === index ? { ...part, ...patch } : part)) : current,
    );
  }

  const selectedCount = parts?.filter((part) => part.selected).length ?? 0;

  return (
    <Modal
      open
      onClose={onClose}
      eyebrow="SOURCE PREVIEW"
      title="추출한 텍스트를 확인해 주세요"
      wide
      footer={
        <>
          <button type="button" className="btn btn--ghost" onClick={onClose}>취소</button>
          <StickerButton type="button" onClick={confirm} iconAfter="check">
            {parts ? `선택한 ${selectedCount}개를 자료로 추가` : '이 텍스트를 자료로 추가'}
          </StickerButton>
        </>
      }
    >
      <div className="source-preview">
        <div className="source-preview__file">
          <span className="source-preview__icon"><Icon name="file" width={20} height={20} /></span>
          <div>
            <strong>{document.fileName}</strong>
            <p className="tiny muted">
              {document.fileType.toUpperCase()} · {formatFileSize(document.fileSize)} 파일
              {document.pageCount ? ` · ${document.pageCount}쪽` : ''}
            </p>
          </div>
          <Tag tone="teal">원본은 서버에 저장되지 않아요</Tag>
        </div>

        {error ? <Alert>{error}</Alert> : null}

        {document.warnings.length > 0 ? (
          <div className="source-warning" role="status">
            <Icon name="alert" width={18} height={18} />
            <div>
              {document.warnings.map((warning) => <p key={warning}>{warning}</p>)}
            </div>
          </div>
        ) : null}

        {sensitive.length > 0 ? (
          <div className="source-warning source-warning--privacy" role="alert">
            <Icon name="alert" width={18} height={18} />
            <div>
              <strong>개인정보로 보이는 내용이 있어요.</strong>
              <p>AI에 보내기 전에 지워 주세요. 자동으로 지우지는 않아요.</p>
              <ul>
                {sensitive.map((finding) => (
                  <li key={finding.kind}>
                    {finding.label} {finding.count}곳 · {finding.samples.join(', ')}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        ) : null}

        <div className="editor-fields editor-fields--three">
          <label className="field">
            <span>유형</span>
            <select className="input" value={type} onChange={(event) => setType(event.target.value as SourceType)}>
              {Object.entries(SOURCE_TYPE_LABEL).map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>발행처</span>
            <input
              className="input"
              value={publisher}
              onChange={(event) => setPublisher(event.target.value)}
              placeholder="예: 우리 학교 도서관"
              maxLength={80}
            />
          </label>
          <label className="field">
            <span>날짜</span>
            <input
              className="input"
              value={date}
              onChange={(event) => setDate(event.target.value)}
              placeholder="2026-11-30"
              maxLength={20}
            />
          </label>
        </div>

        {parts ? (
          <section className="source-split">
            <div className="row row--between">
              <div>
                <strong>나눈 자료 {parts.length}개</strong>
                <p className="tiny muted">자료로 넣을 조각을 고르고, 제목과 본문을 다듬어 주세요.</p>
              </div>
              <button type="button" className="btn btn--sm btn--outline" onClick={() => setParts(null)}>
                나누기 취소
              </button>
            </div>
            <ul className="source-split__list">
              {parts.map((part, index) => (
                <li key={`part-${index}`} className={part.selected ? 'is-selected' : ''}>
                  <label className="consent-check source-split__check">
                    <input
                      type="checkbox"
                      checked={part.selected}
                      onChange={(event) => updatePart(index, { selected: event.target.checked })}
                    />
                    <span>자료 {index + 1}로 넣기</span>
                  </label>
                  <label className="field">
                    <span>제목</span>
                    <input
                      className="input"
                      value={part.title}
                      onChange={(event) => updatePart(index, { title: event.target.value })}
                      maxLength={100}
                    />
                  </label>
                  <label className="field">
                    <div className="row row--between">
                      <span>본문</span>
                      <span className={`tiny ${part.body.length > MAX_TEXT_LENGTH ? 'budget-warning' : 'muted'}`}>
                        {part.body.length.toLocaleString('ko-KR')} / {MAX_TEXT_LENGTH.toLocaleString('ko-KR')}자
                      </span>
                    </div>
                    <textarea
                      className="textarea"
                      rows={4}
                      value={part.body}
                      onChange={(event) => updatePart(index, { body: event.target.value.slice(0, MAX_TEXT_LENGTH) })}
                      maxLength={MAX_TEXT_LENGTH}
                    />
                  </label>
                </li>
              ))}
            </ul>
          </section>
        ) : (
          <>
            <label className="field">
              <span>제목</span>
              <input
                className="input"
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder="자료 제목을 적어 주세요."
                maxLength={100}
              />
            </label>

            <label className="field">
              <div className="row row--between">
                <span>본문</span>
                <span className={`tiny ${body.length > MAX_TEXT_LENGTH ? 'budget-warning' : 'muted'}`}>
                  {body.length.toLocaleString('ko-KR')} / {MAX_TEXT_LENGTH.toLocaleString('ko-KR')}자
                </span>
              </div>
              <textarea
                className="textarea"
                rows={11}
                value={body}
                onChange={(event) => setBody(event.target.value.slice(0, MAX_TEXT_LENGTH))}
                maxLength={MAX_TEXT_LENGTH}
              />
              <span className="field__hint">
                추출한 글자를 확인하고, 수업에 필요한 부분만 남겨 주세요. 개인정보가 있으면 여기서 지워 주세요.
              </span>
            </label>

            <div className="source-split__start">
              <button type="button" className="btn btn--sm btn--outline" onClick={startSplit}>
                <Icon name="scissors" width={15} height={15} /> 여러 자료로 나누기
              </button>
              <span className="tiny muted">빈 줄이나 ---로 구분된 부분을 각각 자료 카드로 만들어요.</span>
            </div>
          </>
        )}

        <label className="field">
          <span>신뢰도</span>
          <select className="input" value={reliability} onChange={(event) => setReliability(event.target.value as Reliability)}>
            {Object.entries(RELIABILITY_LABEL).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </label>
      </div>
    </Modal>
  );
}
