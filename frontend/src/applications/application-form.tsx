import type { FormEvent } from 'react';
import type { Application, ApplicationInput, ApplicationStatus, WorkMode } from '../api/types.ts';
import { Button } from '../ui/button.tsx';
import { Dialog } from '../ui/dialog.tsx';
import { Field, TextField } from '../ui/field.tsx';
import { Notice } from '../ui/notice.tsx';
import { TextAreaField } from '../ui/text-area-field.tsx';
import { useSubmit } from '../ui/use-submit.ts';
import { ACTIVE_STATUSES, STAGES } from './stages.ts';

const PLATFORMS = ['LinkedIn', 'Computrabajo', 'Magneto', 'Indeed', 'Company website', 'Referral'];

const readForm = (form: HTMLFormElement) => {
  const data = new FormData(form);
  const text = (name: string) => String(data.get(name) ?? '').trim();

  const input: ApplicationInput = {
    company: text('company'),
    position: text('position'),
    jobUrl: text('jobUrl') || null,
    jobDescription: text('jobDescription') || null,
    platform: text('platform') || null,
    workMode: (text('workMode') as WorkMode) || null,
    appliedAt: text('appliedAt') || null,
  };

  return { input, status: text('status') as ApplicationStatus };
};

type ApplicationFormProps = {
  // Without one, the form creates a new application.
  application?: Application;
  onSave: (input: ApplicationInput, status: ApplicationStatus) => Promise<unknown>;
  onClose: () => void;
};

export const ApplicationForm = ({ application, onSave, onClose }: ApplicationFormProps) => {
  const { pending, error, fieldErrors, submit } = useSubmit();

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const { input, status } = readForm(event.currentTarget);
    if (await submit(() => onSave(input, status))) {
      onClose();
    }
  };

  return (
    <Dialog
      title={application ? `Edit ${application.company}` : 'New application'}
      onClose={onClose}
      className="max-w-2xl"
    >
      <form onSubmit={onSubmit} className="grid gap-5 sm:grid-cols-2">
        <TextField
          label="Company"
          name="company"
          maxLength={200}
          required
          autoFocus
          defaultValue={application?.company}
          error={fieldErrors.company}
        />
        <TextField
          label="Position"
          name="position"
          maxLength={200}
          required
          defaultValue={application?.position}
          error={fieldErrors.position}
        />
        {!application && (
          <Field label="Stage" error={fieldErrors.status}>
            {(control) => (
              <select name="status" defaultValue="saved" {...control}>
                {ACTIVE_STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {STAGES[status].label}
                  </option>
                ))}
              </select>
            )}
          </Field>
        )}
        <TextField
          label="Application date"
          name="appliedAt"
          type="date"
          defaultValue={application?.appliedAt ?? ''}
          error={fieldErrors.appliedAt}
        />
        <TextField
          label="Found on"
          name="platform"
          list="platforms"
          maxLength={100}
          defaultValue={application?.platform ?? ''}
          error={fieldErrors.platform}
        />
        <datalist id="platforms">
          {PLATFORMS.map((platform) => (
            <option key={platform} value={platform} />
          ))}
        </datalist>
        <Field label="Work mode" error={fieldErrors.workMode}>
          {(control) => (
            <select name="workMode" defaultValue={application?.workMode ?? ''} {...control}>
              <option value="">Not specified</option>
              <option value="remote">Remote</option>
              <option value="hybrid">Hybrid</option>
              <option value="onsite">On site</option>
            </select>
          )}
        </Field>
        <TextField
          label="Link to the offer"
          name="jobUrl"
          type="url"
          placeholder="https://"
          maxLength={2048}
          className="sm:col-span-2"
          defaultValue={application?.jobUrl ?? ''}
          error={fieldErrors.jobUrl}
        />
        <div className="sm:col-span-2">
          <TextAreaField
            label="Job description"
            name="jobDescription"
            rows={7}
            maxLength={20_000}
            defaultValue={application?.jobDescription ?? ''}
            hint="Paste the full text: it is what your CV is compared with"
            error={fieldErrors.jobDescription}
          />
        </div>
        {error && (
          <Notice tone="error" className="sm:col-span-2">
            {error}
          </Notice>
        )}
        <div className="flex justify-end gap-2 sm:col-span-2">
          <Button variant="quiet" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={pending}>
            {pending ? 'Saving…' : application ? 'Save changes' : 'Save application'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
};
