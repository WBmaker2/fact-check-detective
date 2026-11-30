import { Icon } from '../ui/Icon';
import { useReaderScale, useSpeech, type ReaderScale } from '../../lib/reader';

export function ReaderToolbar({
  articleText,
  sourceText,
}: {
  articleText: string;
  sourceText?: string;
}) {
  const { scale, changeScale } = useReaderScale();
  const { supported, speaking, speak, stop } = useSpeech();
  const scales: ReaderScale[] = [100, 115, 130];

  return (
    <div className="reader-toolbar" aria-label="읽기 도우미">
      <div className="reader-toolbar__group">
        <span className="tiny muted">글자</span>
        {scales.map((item) => (
          <button
            key={item}
            type="button"
            className={scale === item ? 'is-active' : ''}
            onClick={() => changeScale(item)}
            aria-pressed={scale === item}
          >
            {item}%
          </button>
        ))}
      </div>
      <div className="reader-toolbar__group">
        {speaking ? (
          <button type="button" className="reader-toolbar__speak is-speaking" onClick={stop}>
            <Icon name="x" width={15} height={15} /> 읽기 멈추기
          </button>
        ) : (
          <button type="button" className="reader-toolbar__speak" onClick={() => speak(articleText)} disabled={!supported} title={supported ? '기사를 소리 내어 읽어요' : '이 브라우저는 읽어주기를 지원하지 않아요'}>
            <Icon name="megaphone" width={15} height={15} /> 기사 읽기
          </button>
        )}
        {sourceText ? (
          <button type="button" className="reader-toolbar__speak" onClick={() => speak(sourceText)} disabled={!supported}>
            <Icon name="book" width={15} height={15} /> 자료 읽기
          </button>
        ) : null}
      </div>
    </div>
  );
}
