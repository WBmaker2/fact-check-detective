import { ERROR_TYPES, type CaseSource, type ErrorType } from '../../../shared/contracts/case';
import { RELIABILITY_LABEL, SOURCE_TYPE_LABEL } from '../../lib/format';
import { Icon, type IconName } from '../ui/Icon';
import { Tag } from '../ui/Tag';

export function ErrorTypeBadge({ type, small = false }: { type: ErrorType; small?: boolean }) {
  const meta = ERROR_TYPES.find((item) => item.code === type);
  if (!meta) return null;
  return (
    <span className={`error-badge${small ? ' error-badge--sm' : ''}`}>
      <Icon name={meta.icon as IconName} width={small ? 13 : 15} height={small ? 13 : 15} />
      {meta.label}
    </span>
  );
}

export function SourceTabs({
  sources,
  activeId,
  onSelect,
}: {
  sources: CaseSource[];
  activeId: string;
  onSelect: (id: string) => void;
}) {
  return (
    <div className="source-tabs" role="tablist" aria-label="사건 자료">
      {sources.map((source, index) => (
        <button
          key={source.id}
          type="button"
          role="tab"
          aria-selected={activeId === source.id}
          className={`source-tab${activeId === source.id ? ' is-active' : ''}`}
          onClick={() => onSelect(source.id)}
        >
          <span className="source-tab__num">{index + 1}</span>
          <span className="source-tab__label">{SOURCE_TYPE_LABEL[source.type]}</span>
        </button>
      ))}
    </div>
  );
}

export function SourceViewer({
  source,
  index,
  selectedQuote,
  onQuote,
}: {
  source: CaseSource;
  index: number;
  selectedQuote?: string;
  onQuote?: (quote: string) => void;
}) {
  const sentences = source.body
    .split(/(?<=[.!?。？！])\s+|\n+/g)
    .map((sentence) => sentence.trim())
    .filter(Boolean);

  return (
    <article className="source-viewer">
      <div className="source-viewer__top">
        <span className="source-label">자료 {index + 1} · {SOURCE_TYPE_LABEL[source.type]}</span>
        <Tag tone={source.reliability === 'primary' ? 'teal' : source.reliability === 'secondary' ? 'paper' : 'sun'}>
          {RELIABILITY_LABEL[source.reliability]}
        </Tag>
      </div>
      <h3>{source.title}</h3>
      <p className="source-viewer__meta">{source.publisher} · {source.date}</p>
      <div className="source-viewer__body">
        {sentences.map((sentence, sentenceIndex) => {
          const selected = selectedQuote === sentence;
          if (!onQuote) return <p key={sentenceIndex}>{sentence}</p>;
          return (
            <button
              key={sentenceIndex}
              type="button"
              className={`source-sentence${selected ? ' is-selected' : ''}`}
              onClick={() => onQuote(sentence)}
              aria-pressed={selected}
            >
              {sentence}
              <span className="source-sentence__hint">{selected ? '인용 선택됨' : '눌러서 인용'}</span>
            </button>
          );
        })}
      </div>
    </article>
  );
}
