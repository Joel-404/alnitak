import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import type { Application } from '../api/types.ts';
import { ApplicationForm } from '../applications/application-form.tsx';
import { toSkyStar } from '../applications/insights.ts';
import { MoveSelect } from '../applications/move-select.tsx';
import { StageMark } from '../applications/stage-mark.tsx';
import { useApplications } from '../applications/store.tsx';
import { useMove } from '../applications/use-move.tsx';
import { MatchSection } from '../matches/match-section.tsx';
import { SkyMap } from '../sky/sky-map.tsx';
import { useSession } from '../session/session.tsx';
import { Button, ButtonLink } from '../ui/button.tsx';
import { ConfirmDialog } from '../ui/confirm-dialog.tsx';
import { useToast } from '../ui/toast.tsx';

const WORK_MODES = { remote: 'Remote', hybrid: 'Hybrid', onsite: 'On site' };

const dateFormat = new Intl.DateTimeFormat('en', { dateStyle: 'medium' });

// appliedAt has no time. Read as UTC and shown as UTC, it stays on the same day everywhere.
const dayFormat = new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeZone: 'UTC' });

const Facts = ({ application }: { application: Application }) => {
  const { platform, workMode, appliedAt, createdAt, jobUrl } = application;
  const facts = [
    ['Found on', platform],
    ['Work mode', workMode && WORK_MODES[workMode]],
    ['Application date', appliedAt && dayFormat.format(new Date(appliedAt))],
    ['Added', dateFormat.format(new Date(createdAt))],
  ].filter(([, value]) => value);

  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2">
      {facts.map(([term, value]) => (
        <div key={term} className="contents">
          <dt className="text-muted">{term}</dt>
          <dd>{value}</dd>
        </div>
      ))}
      {/* The API only stores http(s) addresses, so this can never be a javascript: link. */}
      {jobUrl && (
        <div className="contents">
          <dt className="text-muted">Offer</dt>
          <dd>
            <a href={jobUrl} target="_blank" rel="noreferrer" className="text-accent underline">
              Open the original
            </a>
          </dd>
        </div>
      )}
    </dl>
  );
};

export const ApplicationPage = () => {
  const { id } = useParams();
  const { state, edit, remove } = useApplications();
  const { session } = useSession();
  const notify = useToast();
  const navigate = useNavigate();
  const [open, setOpen] = useState<'edit' | 'delete' | null>(null);
  const { requestMove, dialog } = useMove();
  const [now] = useState(() => Date.now());

  if (state.phase !== 'ready') {
    return null;
  }

  const application = state.applications.find((item) => item.id === id);

  if (!application) {
    return (
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Application not found</h1>
        <p className="mt-3 mb-6 text-muted">It may have been deleted.</p>
        <ButtonLink to="/applications">See all applications</ButtonLink>
      </div>
    );
  }

  const events = state.journeys[application.id]?.events ?? [];

  return (
    <article>
      <Link to="/applications" className="text-sm text-muted underline hover:text-ink">
        All applications
      </Link>
      <header className="mt-4 flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
        <div>
          <h1 className="text-4xl font-extrabold tracking-tight sm:text-5xl">
            {application.company}
          </h1>
          <p className="mt-2 text-xl text-muted">{application.position}</p>
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <StageMark status={application.status} />
          <MoveSelect
            application={application}
            onMove={(to) => requestMove(application, to)}
            className="min-h-10"
          />
          <Button variant="secondary" onClick={() => setOpen('edit')} disabled={session?.isDemo}>
            Edit
          </Button>
          <Button variant="danger" onClick={() => setOpen('delete')} disabled={session?.isDemo}>
            Delete
          </Button>
        </div>
      </header>

      <div className="mt-10 grid gap-x-12 gap-y-14 lg:grid-cols-[2fr_1fr]">
        <section aria-labelledby="path">
          <h2 id="path" className="mb-4 text-xl font-bold">
            Path so far
          </h2>
          <SkyMap
            stars={[toSkyStar(application, state.journeys[application.id])]}
            // A move made on this page is newer than the moment the page was opened.
            now={Math.max(now, ...events.map(({ changedAt }) => Date.parse(changedAt)))}
            height={340}
            label={`Path of ${application.company}`}
            caption={false}
          />
        </section>
        <section aria-labelledby="history">
          <h2 id="history" className="mb-4 text-xl font-bold">
            History
          </h2>
          <ol className="space-y-4">
            {events.map(({ id: eventId, toStatus, note, changedAt }) => (
              <li key={eventId}>
                <p className="flex flex-wrap items-baseline justify-between gap-x-4">
                  <StageMark status={toStatus} />
                  <time dateTime={changedAt} className="text-sm text-muted">
                    {dateFormat.format(new Date(changedAt))}
                  </time>
                </p>
                {note && <p className="mt-1 pl-5">{note}</p>}
              </li>
            ))}
          </ol>
        </section>

        <section aria-labelledby="match" className="border-t border-line pt-10 lg:col-span-2">
          <h2 id="match" className="mb-5 text-xl font-bold">
            Your CV against this offer
          </h2>
          <MatchSection key={application.id} application={application} />
        </section>

        <section aria-labelledby="description" className="border-t border-line pt-10">
          <h2 id="description" className="mb-4 text-xl font-bold">
            Job description
          </h2>
          {application.jobDescription ? (
            <p className="max-w-prose whitespace-pre-line">{application.jobDescription}</p>
          ) : (
            <p className="text-muted">Not saved yet. Offers disappear, so keep a copy here.</p>
          )}
        </section>
        <section aria-labelledby="details" className="border-t border-line pt-10">
          <h2 id="details" className="mb-4 text-xl font-bold">
            Details
          </h2>
          <Facts application={application} />
        </section>
      </div>
      {dialog}
      {open === 'edit' && (
        <ApplicationForm
          application={application}
          onClose={() => setOpen(null)}
          onSave={async (input) => {
            await edit(application.id, input);
            notify('Changes saved');
          }}
        />
      )}
      {open === 'delete' && (
        <ConfirmDialog
          title={`Delete ${application.company}?`}
          action="Delete application"
          onClose={() => setOpen(null)}
          onConfirm={async () => {
            await remove(application.id);
            notify(`${application.company} deleted`);
            navigate('/applications', { replace: true });
          }}
        >
          Its history and analyses are deleted too. If the company said no, move it to Rejected
          instead and keep the record.
        </ConfirmDialog>
      )}
    </article>
  );
};
