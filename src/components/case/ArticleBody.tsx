import type { ReactNode } from 'react';
import type { Claim } from '../../../shared/contracts/case';
import { Icon } from '../ui/Icon';

interface ArticleBodyProps {
  paragraphs: { id: string; text: string }[];
  claims: Claim[];
  flaggedClaimIds?: Set<string>;
  onClaimClick?: (claim: Claim) => void;
  readOnly?: boolean;
}

export function ArticleBody({
  paragraphs,
  claims,
  flaggedClaimIds = new Set(),
  onClaimClick,
  readOnly = false,
}: ArticleBodyProps) {
  return (
    <div className="article-body">
      {paragraphs.map((paragraph) => {
        const paragraphClaims = claims
          .filter((claim) => claim.paragraphId === paragraph.id)
          .map((claim) => ({ claim, index: paragraph.text.indexOf(claim.text) }))
          .filter((item) => item.index >= 0)
          .sort((a, b) => a.index - b.index);

        const fragments: ReactNode[] = [];
        let cursor = 0;
        for (const { claim, index } of paragraphClaims) {
          if (index > cursor) fragments.push(paragraph.text.slice(cursor, index));
          const isFlagged = flaggedClaimIds.has(claim.id);
          if (readOnly) {
            fragments.push(
              <mark key={claim.id} className={`claim-mark${isFlagged ? ' is-flagged' : ''}`}>
                {claim.text}
              </mark>,
            );
          } else {
            fragments.push(
              <span key={claim.id} className="claim-span-wrap">
                <button
                  type="button"
                  className={`claim-span${isFlagged ? ' is-flagged' : ''}`}
                  onClick={() => onClaimClick?.(claim)}
                  aria-pressed={isFlagged}
                  title={isFlagged ? '표시한 주장 · 다시 열어 수정' : '이 주장을 의심해 표시하기'}
                >
                  {claim.text}
                </button>
                <span className={`claim-badge${isFlagged ? ' is-flagged' : ''}`}>
                  {isFlagged ? <Icon name="check" width={12} height={12} /> : '주장'}
                </span>
              </span>,
            );
          }
          cursor = index + claim.text.length;
        }
        if (cursor < paragraph.text.length) fragments.push(paragraph.text.slice(cursor));

        return <p key={paragraph.id}>{fragments}</p>;
      })}
    </div>
  );
}
