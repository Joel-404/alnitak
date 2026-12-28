import type { FormEvent } from 'react';
import type { Resume } from '../api/types.ts';
import { Button } from '../ui/button.tsx';
import { Dialog } from '../ui/dialog.tsx';
import { TextField } from '../ui/field.tsx';
import { Notice } from '../ui/notice.tsx';
import { TextAreaField } from '../ui/text-area-field.tsx';
import { useSubmit } from '../ui/use-submit.ts';

type ResumeFormProps = {
  resume?: Resume;
  readOnly?: boolean;
  onSave: (input: Pick<Resume, 'title' | 'content'>) => Promise<unknown>;
  onClose: () => void;
};

export const ResumeForm = ({ resume, readOnly = false, onSave, onClose }: ResumeFormProps) => {
  const { pending, error, fieldErrors, submit } = useSubmit();

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const input = {
      title: String(data.get('title')).trim(),
      content: String(data.get('content')).trim(),
    };
    if (await submit(() => onSave(input))) {
      onClose();
    }
  };

  return (
    <Dialog title={resume?.title ?? 'New CV'} onClose={onClose} className="max-w-3xl">
      <form onSubmit={onSubmit} className="space-y-5">
        <TextField
          label="Name"
          name="title"
          maxLength={120}
          required
          readOnly={readOnly}
          autoFocus={!readOnly}
          defaultValue={resume?.title}
          hint="To tell your versions apart, such as “Backend, English”"
          error={fieldErrors.title}
        />
        <TextAreaField
          label="Text of the CV"
          name="content"
          rows={16}
          maxLength={30_000}
          required
          readOnly={readOnly}
          defaultValue={resume?.content}
          hint="Copy the text from your PDF or Word file. The format does not matter"
          error={fieldErrors.content}
        />
        {error && <Notice tone="error">{error}</Notice>}
        <div className="flex justify-end gap-2">
          <Button variant="quiet" onClick={onClose}>
            {readOnly ? 'Close' : 'Cancel'}
          </Button>
          {!readOnly && (
            <Button type="submit" disabled={pending}>
              {pending ? 'Saving…' : 'Save CV'}
            </Button>
          )}
        </div>
      </form>
    </Dialog>
  );
};
