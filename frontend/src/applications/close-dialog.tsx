import { useState, type FormEvent } from 'react';
import type { Application, ApplicationStatus } from '../api/types.ts';
import { Button } from '../ui/button.tsx';
import { Dialog } from '../ui/dialog.tsx';
import { Field } from '../ui/field.tsx';
import { CLOSED_STATUSES, STAGES, TRANSITIONS } from './stages.ts';

const HINTS = {
  rejected: 'The company said no',
  withdrawn: 'You decided not to continue',
};

type CloseDialogProps = {
  application: Application;
  initial?: ApplicationStatus;
  onConfirm: (status: ApplicationStatus, note?: string) => void;
  onCancel: () => void;
};

// Closed stages have no way back, so unlike the others they ask before moving.
export const CloseDialog = ({ application, initial, onConfirm, onCancel }: CloseDialogProps) => {
  const options = CLOSED_STATUSES.filter((status) =>
    TRANSITIONS[application.status].includes(status),
  );
  const [status, setStatus] = useState<ApplicationStatus>(initial ?? options[0]);

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const note = String(new FormData(event.currentTarget).get('note')).trim();
    onConfirm(status, note || undefined);
  };

  return (
    <Dialog title={`Close ${application.company}?`} onClose={onCancel}>
      <form onSubmit={onSubmit} className="space-y-5">
        <fieldset className="space-y-2">
          <legend className="mb-2 text-sm text-muted">
            A closed application cannot be opened again. Its history stays.
          </legend>
          {options.map((option) => (
            <label key={option} className="flex items-baseline gap-3">
              <input
                type="radio"
                name="status"
                value={option}
                checked={status === option}
                onChange={() => setStatus(option)}
                className="accent-accent"
              />
              <span>
                <span className="font-medium">{STAGES[option].label}</span>{' '}
                <span className="text-sm text-muted">{HINTS[option]}</span>
              </span>
            </label>
          ))}
        </fieldset>
        <Field label="Note (optional)" hint="What you would want to remember next time">
          {(control) => <textarea name="note" rows={2} maxLength={1000} {...control} />}
        </Field>
        <div className="flex justify-end gap-2">
          <Button variant="quiet" onClick={onCancel}>
            Cancel
          </Button>
          <Button type="submit">Close application</Button>
        </div>
      </form>
    </Dialog>
  );
};
