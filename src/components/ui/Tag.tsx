import type { ReactNode } from 'react';

export function Tag({
  children,
  tone = 'paper',
  className = '',
}: {
  children: ReactNode;
  tone?: 'paper' | 'sun' | 'teal' | 'stamp' | 'ink' | 'muted';
  className?: string;
}) {
  return <span className={`tag tag--${tone} ${className}`.trim()}>{children}</span>;
}

export function Stamp({
  children,
  tone = 'stamp',
  rotate = -4,
  className = '',
}: {
  children: ReactNode;
  tone?: 'stamp' | 'teal' | 'gold';
  rotate?: number;
  className?: string;
}) {
  return (
    <span
      className={`stamp stamp--${tone} ${className}`.trim()}
      style={{ transform: `rotate(${rotate}deg)` }}
    >
      {children}
    </span>
  );
}
