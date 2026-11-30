import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Icon, type IconName } from './Icon';

interface StickerButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  children: ReactNode;
  variant?: 'primary' | 'ghost' | 'outline' | 'danger' | 'sun';
  size?: 'sm' | 'md' | 'lg';
  block?: boolean;
  pulse?: boolean;
  loading?: boolean;
  iconBefore?: IconName;
  iconAfter?: IconName;
}

export function StickerButton({
  children,
  variant = 'primary',
  size = 'md',
  block = false,
  pulse = false,
  loading = false,
  iconBefore,
  iconAfter,
  className = '',
  disabled,
  ...rest
}: StickerButtonProps) {
  return (
    <button
      type="button"
      className={[
        'btn',
        `btn--${variant}`,
        size !== 'md' ? `btn--${size}` : '',
        block ? 'btn--block' : '',
        pulse ? 'btn-pulse' : '',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      {loading ? (
        <span className="btn__spinner" aria-hidden="true" />
      ) : iconBefore ? (
        <Icon name={iconBefore} width={18} height={18} />
      ) : null}
      <span>{children}</span>
      {iconAfter && !loading ? <Icon name={iconAfter} width={18} height={18} /> : null}
    </button>
  );
}
