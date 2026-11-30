import type { Hint } from '../../../shared/contracts/case';
import { Icon } from '../ui/Icon';
import { Tag } from '../ui/Tag';

export function HintNote({
  hint,
  hintsRemaining,
  onRequest,
  loading,
}: {
  hint?: Hint;
  hintsRemaining: number;
  onRequest: () => void;
  loading: boolean;
}) {
  return (
    <div className="hint-note">
      <div className="hint-note__head">
        <span className="hint-note__owl"><Icon name="search" width={20} height={20} /></span>
        <div>
          <strong>부엉 탐정의 힌트</strong>
          <p className="tiny muted">정답 대신 읽는 방법을 알려 줘요.</p>
        </div>
        <Tag tone="sun">{hintsRemaining}개 남음</Tag>
      </div>
      {hint ? (
        <div className="hint-note__bubble">
          <span className="hint-level">힌트 {hint.level}</span>
          <p>{hint.text}</p>
        </div>
      ) : (
        <p className="tiny muted">막힐 때만 열어 보세요. 힌트를 써도 점수는 그대로예요.</p>
      )}
      <button type="button" className="btn btn--sm btn--outline" onClick={onRequest} disabled={loading || hintsRemaining <= 0}>
        <Icon name="search" width={16} height={16} />
        {loading ? '찾는 중' : hintsRemaining > 0 ? '힌트 보기' : '힌트를 모두 썼어요'}
      </button>
    </div>
  );
}
