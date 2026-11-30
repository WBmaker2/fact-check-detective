import { Link } from 'react-router-dom';
import type { CaseStatus, Difficulty, GradeBand } from '../../../shared/contracts/case';
import { CASE_STATUS_LABEL, DIFFICULTY_LABEL, GRADE_LABEL } from '../../lib/format';
import { Icon } from '../ui/Icon';
import { Tag } from '../ui/Tag';

interface CaseFolderProps {
  caseNumber: string;
  title: string;
  subtitle?: string;
  gradeBand: GradeBand;
  difficulty: Difficulty;
  sourceCount: number;
  errorCount?: number;
  estimatedMinutes?: number;
  status?: CaseStatus;
  to?: string;
  solvedRank?: string;
  footer?: string;
}

export function CaseFolder({
  caseNumber,
  title,
  subtitle,
  gradeBand,
  difficulty,
  sourceCount,
  errorCount,
  estimatedMinutes,
  status,
  to,
  solvedRank,
  footer,
}: CaseFolderProps) {
  const content = (
    <>
      <span className="case-folder__tab">{caseNumber}</span>
      <div className="case-folder__paper">
        <div className="row row--between" style={{ alignItems: 'flex-start' }}>
          <div className="row" style={{ gap: 6 }}>
            <Tag tone="paper">{GRADE_LABEL[gradeBand]}</Tag>
            <Tag tone="teal">{DIFFICULTY_LABEL[difficulty]}</Tag>
          </div>
          {solvedRank ? <span className="stamp stamp--gold stamp--sm">{solvedRank}</span> : null}
          {!solvedRank && status ? (
            <Tag tone={status === 'published' ? 'teal' : status === 'review' ? 'sun' : 'muted'}>
              {CASE_STATUS_LABEL[status]}
            </Tag>
          ) : null}
        </div>
        <h3>{title}</h3>
        {subtitle ? <p className="case-folder__subtitle">{subtitle}</p> : null}
        <div className="case-folder__meta">
          <span><Icon name="file" width={15} height={15} /> 자료 {sourceCount}개</span>
          {typeof errorCount === 'number' ? (
            <span><Icon name="search" width={15} height={15} /> 오류 {errorCount}개</span>
          ) : null}
          <span><Icon name="clock" width={15} height={15} /> {estimatedMinutes ? `${estimatedMinutes}분` : '25~40분'}</span>
        </div>
        {footer ? <div className="case-folder__footer">{footer}</div> : null}
      </div>
    </>
  );

  if (to) {
    return (
      <Link to={to} className="case-folder case-folder--link">
        {content}
      </Link>
    );
  }
  return <article className="case-folder">{content}</article>;
}
