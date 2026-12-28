import type { ApplicationStatus } from '../api/types.ts';
import { cx } from '../ui/cx.ts';
import { isClosed, STAGES } from './stages.ts';

// A filled star while the application is open, a ring once it is closed.
export const StageDot = ({
  status,
  className,
}: {
  status: ApplicationStatus;
  className?: string;
}) => (
  <svg viewBox="0 0 12 12" aria-hidden="true" className={cx('size-3 shrink-0', className)}>
    {isClosed(status) ? (
      <circle cx="6" cy="6" r="4" fill="none" strokeWidth="1.8" className={STAGES[status].stroke} />
    ) : (
      <circle cx="6" cy="6" r="5" className={STAGES[status].fill} />
    )}
  </svg>
);

export const StageMark = ({ status }: { status: ApplicationStatus }) => (
  <span className={cx('inline-flex items-center gap-2 font-medium', STAGES[status].text)}>
    <StageDot status={status} />
    {STAGES[status].label}
  </span>
);
