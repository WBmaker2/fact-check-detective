import type { HTMLAttributes, ReactNode } from 'react';

interface PaperCardProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
  tint?: 'paper' | 'sun' | 'teal' | 'stamp' | 'manila';
}

export function PaperCard({ children, tint = 'paper', className = '', ...rest }: PaperCardProps) {
  return (
    <div className={`paper-card paper-card--${tint} ${className}`.trim()} {...rest}>
      {children}
    </div>
  );
}
