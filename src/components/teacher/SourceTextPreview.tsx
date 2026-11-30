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
import { RELIABILITY_LABEL, SOURCE_TYPE_LABEL } from '../../lib/format';
import type { Reliability, SourceType, TeacherSourceInput } from '../../../shared/contracts/case';

interface SourceTextPreviewProps {
  document: ExtractedDocument;
  onClose: () => void;
  onConfirm: (source: TeacherSourceInput) => void;
}

export function SourceTextPreview({ document, onClose, onConfirm }: SourceTextPreviewProps) {
  const [title, setTitle] = useState(document.title);
  const [publisher, setPublisher] = useState('');
  const [date, setDate] = useState(todaySourceDate());
  const [type, setType] = useState<SourceType>('notice');
  const [reliability, setReliability] = useState<Reliability>('primary');
  const [body, setBody] = useState(document.text);
  const [error, setError] = useState('');

  const sensitive = useMemo(() => findSensitivePatterns(body), [body]);

  function confirm() {
    const cleanTitle = title.trim();
    const cleanPublisher = publisher.trim();
    const cleanBody = body.trim();
    if (!cleanTitle) {
      setError('자료 제목을 적어 주세요.');
      return;
    }
    if (!cleanPublisher) {
      setError('발행처를 적어 주세요. 모르면 “교사 자료”라고 적어도 괜찮아요.');
      return;
    }
    if (date.trim().length < 4) {
      setError('날짜를 4자 이상 적어 주세요. 예: 2026-11-30');
      return;
    }
    if (cleanBody.length < MIN_TEXT_LENGTH) {
      setError(`자료로 쓰려면 본문이 ${MIN_TEXT_LENGTH}자 이상 필요해요.`);
      return;
    }
    if (cleanBody.length > MAX_TEXT_LENGTH) {
      setError(`본문은 ${MAX_TEXT_LENGTH.toLocaleString('ko-KR')}자까지 넣을 수 있어요.`);
      return;
    }
    onConfirm({
      type,
      title: cleanTitle,
      publisher: cleanPublisher,
      date: date.trim(),
      reliability,
      body: cleanBody,
    });
  }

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
            이 텍스트를 자료로 추가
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
