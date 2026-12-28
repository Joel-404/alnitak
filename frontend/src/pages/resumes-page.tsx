import { useCallback, useEffect, useState } from 'react';
import type { Resume, ResumeSummary } from '../api/types.ts';
import { ResumeForm } from '../resumes/resume-form.tsx';
import { useSession } from '../session/session.tsx';
import { Button } from '../ui/button.tsx';
import { ConfirmDialog } from '../ui/confirm-dialog.tsx';
import { Notice } from '../ui/notice.tsx';
import { useToast } from '../ui/toast.tsx';
import { errorMessage } from '../ui/use-submit.ts';

const dateFormat = new Intl.DateTimeFormat('en', { dateStyle: 'medium' });
const number = new Intl.NumberFormat('en');

type Open =
  { kind: 'new' } | { kind: 'edit'; resume: Resume } | { kind: 'delete'; resume: ResumeSummary };

export const ResumesPage = () => {
  const { api, session } = useSession();
  const notify = useToast();
  const isDemo = session?.isDemo ?? false;
  const [resumes, setResumes] = useState<ResumeSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<Open | null>(null);

  const load = useCallback(
    async (signal?: AbortSignal) => {
      try {
        const { items } = await api.get<{ items: ResumeSummary[] }>('/resumes', { signal });
        setResumes(items);
        setError(null);
      } catch (err) {
        if (!signal?.aborted) {
          setError(errorMessage(err));
        }
      }
    },
    [api],
  );

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  const close = () => setOpen(null);

  // The list does not bring the text, so it is requested when a CV is opened.
  const edit = async ({ id }: ResumeSummary) => {
    try {
      const { resume } = await api.get<{ resume: Resume }>(`/resumes/${id}`);
      setOpen({ kind: 'edit', resume });
    } catch (err) {
      notify(`The CV could not be opened. ${errorMessage(err)}`, 'error');
    }
  };

  return (
    <div className="max-w-3xl">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">CVs</h1>
          <p className="mt-1 text-muted">Keep one version for each kind of role</p>
        </div>
        <Button onClick={() => setOpen({ kind: 'new' })} disabled={isDemo}>
          Add CV
        </Button>
      </div>

      <div className="mt-8">
        {error && (
          <Notice tone="error">
            <p className="mb-3">Your CVs could not be loaded. {error}</p>
            <Button variant="secondary" onClick={() => load()}>
              Try again
            </Button>
          </Notice>
        )}
        {!error && !resumes && <p className="text-muted">Loading your CVs…</p>}
        {resumes?.length === 0 && (
          <p className="text-muted">
            No CV yet. Add one to see how it matches each offer you save.
          </p>
        )}
        <ul className="divide-y divide-line border-line">
          {resumes?.map((resume) => (
            <li key={resume.id} className="flex flex-wrap items-center justify-between gap-3 py-4">
              <div>
                <p className="text-lg font-semibold">{resume.title}</p>
                <p className="text-sm text-muted">
                  {number.format(resume.contentLength)} characters, updated{' '}
                  {dateFormat.format(new Date(resume.updatedAt))}
                </p>
              </div>
              <div className="flex gap-2">
                <Button
                  variant="secondary"
                  onClick={() => edit(resume)}
                  aria-label={`${isDemo ? 'Read' : 'Edit'} ${resume.title}`}
                >
                  {isDemo ? 'Read' : 'Edit'}
                </Button>
                <Button
                  variant="danger"
                  onClick={() => setOpen({ kind: 'delete', resume })}
                  disabled={isDemo}
                  aria-label={`Delete ${resume.title}`}
                >
                  Delete
                </Button>
              </div>
            </li>
          ))}
        </ul>
      </div>

      {(open?.kind === 'new' || open?.kind === 'edit') && (
        <ResumeForm
          resume={open.kind === 'edit' ? open.resume : undefined}
          readOnly={isDemo}
          onClose={close}
          onSave={async (input) => {
            if (open.kind === 'edit') {
              await api.patch(`/resumes/${open.resume.id}`, input);
            } else {
              await api.post('/resumes', input);
            }
            notify(`${input.title} saved`);
            await load();
          }}
        />
      )}
      {open?.kind === 'delete' && (
        <ConfirmDialog
          title={`Delete ${open.resume.title}?`}
          action="Delete CV"
          onClose={close}
          onConfirm={async () => {
            await api.delete(`/resumes/${open.resume.id}`);
            notify(`${open.resume.title} deleted`);
            close();
            await load();
          }}
        >
          The analyses made with it stay in each application. This cannot be undone.
        </ConfirmDialog>
      )}
    </div>
  );
};
