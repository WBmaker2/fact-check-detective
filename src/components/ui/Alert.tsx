import type { ReactNode } from 'react';
import { Icon } from './Icon';

interface AlertProps {
  children: ReactNode;
  variant?: 'error' | 'info' | 'sun' | 'success';
  requestId?: string;
}

const ICONS = {
  error: 'alert',
  info: 'info',
  sun: 'alert',
  success: 'check-circle',
} as const;

export function Alert({ children, variant = 'error', requestId }: AlertProps) {
  return (
    <div className={`alert alert--${variant}`} role={variant === 'error' ? 'alert' : 'status'}>
      <Icon name={ICONS[variant]} width={19} height={19} />
      <div>
        <div>{children}</div>
        {requestId ? <div className="alert__request">문의 번호: {requestId.slice(0, 18)}…</div> : null}
      </div>
    </div>
  );
}
