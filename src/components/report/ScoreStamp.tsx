import type { CaseScores } from '../../../shared/contracts/case';
import { Icon } from '../ui/Icon';

export function ScoreStamp({ rank, total, showScore = false }: { rank: CaseScores['rank']; total: number; showScore?: boolean }) {
  return (
    <div className={`score-stamp score-stamp--${rank === '명탐정' ? 'gold' : rank === '수석 수사관' ? 'teal' : 'ink'}`}>
      <span className="score-stamp__label">수사 등급</span>
      <strong>{rank}</strong>
      {showScore ? <span className="score-stamp__score">{total}점</span> : null}
      <span className="score-stamp__mark" aria-hidden="true"><Icon name="stamp" width={34} height={34} /></span>
    </div>
  );
}
