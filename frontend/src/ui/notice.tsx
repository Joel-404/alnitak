import type { ReactNode } from 'react';
import { cx } from './cx.ts';

type NoticeProps = { tone?: 'info' | 'error'; children: ReactNode; className?: string };

export const Notice = ({ tone = 'info', children, className }: NoticeProps) => (
  <div
    role={tone === 'error' ? 'alert' : 'status'}
    className={cx(
      'rounded-lg border px-4 py-3',
      tone === 'error' ? 'border-danger/50 text-danger' : 'border-line text-muted',
      className,
    )}
  >
    {children}
  </div>
);
