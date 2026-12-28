import type { Application, ApplicationStatus } from '../api/types.ts';
import { cx } from '../ui/cx.ts';
import { STAGES, TRANSITIONS } from './stages.ts';

type MoveSelectProps = {
  application: Application;
  onMove: (to: ApplicationStatus) => void;
  className?: string;
};

// The way to move without dragging: with the keyboard, a screen reader or a finger.
export const MoveSelect = ({ application, onMove, className }: MoveSelectProps) => {
  const options = TRANSITIONS[application.status];

  if (options.length === 0) {
    return null;
  }

  return (
    <select
      aria-label={`Move ${application.company} to another stage`}
      value=""
      onChange={(event) => onMove(event.target.value as ApplicationStatus)}
      className={cx(
        'cursor-pointer rounded-md border border-line bg-surface px-2 py-1 text-sm text-ink hover:border-muted',
        className,
      )}
    >
      <option value="" disabled>
        Move to
      </option>
      {options.map((status) => (
        <option key={status} value={status}>
          {STAGES[status].label}
        </option>
      ))}
    </select>
  );
};
