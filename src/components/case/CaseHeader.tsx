import type { ReactNode } from 'react';
import type { CaseStatus, GradeBand } from '../../../shared/contracts/case';
import { CASE_STATUS_LABEL, GRADE_LABEL } from '../../lib/format';
import { Icon } from '../ui/Icon';
import { Stamp, Tag } from '../ui/Tag';

interface CaseHeaderProps {
  caseNumber: string;
  title: string;
  subtitle?: string;
  outlet?: string;
  date?: string;
  author?: string;
  gradeBand: GradeBand;
  status?: CaseStatus;
  right?: ReactNode;
  compact?: boolean;
}

export function CaseHeader({
  caseNumber,
  title,
  subtitle,
  outlet,
  date,
  author,
  gradeBand,
  status,
  right,
  compact = false,
}: CaseHeaderProps) {
  return (
    <header className={`case-header${compact ? ' case-header--compact' : ''}`}>
      <div className="case-header__main">
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <span className="mono case-header__number">{caseNumber}</span>
          <Tag tone="paper">{GRADE_LABEL[gradeBand]}</Tag>
          <Tag tone="stamp">가상 사건</Tag>
          {status ? (
            <Tag tone={status === 'published' ? 'teal' : status === 'review' ? 'sun' : 'muted'}>
              {CASE_STATUS_LABEL[status]}
            </Tag>
          ) : null}
        </div>
        <h1>{title}</h1>
        {subtitle ? <p className="case-header__subtitle">{subtitle}</p> : null}
        {outlet ? (
          <p className="case-header__byline">
            <Icon name="file" width={15} height={15} />
            {outlet} · {date} · {author}
          </p>
        ) : null}
      </div>
      <div className="case-header__side">
        <Stamp rotate={-3}>CONFIDENTIAL</Stamp>
        {right}
      </div>
    </header>
  );
}
