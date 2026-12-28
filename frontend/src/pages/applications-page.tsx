import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { ApplicationForm } from '../applications/application-form.tsx';
import { Board } from '../applications/board.tsx';
import { describeSummary, matchesSearch, summarize, toSkyStar } from '../applications/insights.ts';
import { useApplications } from '../applications/store.tsx';
import { useMove } from '../applications/use-move.tsx';
import { SkyMap } from '../sky/sky-map.tsx';
import { useSession } from '../session/session.tsx';
import { Button } from '../ui/button.tsx';
import { cx } from '../ui/cx.ts';
import { useToast } from '../ui/toast.tsx';

const VIEWS = [
  { key: 'board', label: 'Board' },
  { key: 'sky', label: 'Sky map' },
];

export const ApplicationsPage = () => {
  const { state, create } = useApplications();
  const { session } = useSession();
  const notify = useToast();
  const [creating, setCreating] = useState(false);
  const { requestMove, dialog } = useMove();
  const [now] = useState(() => Date.now());
  // In the address, so a view can be shared, reloaded and reached with the back button.
  const [params, setParams] = useSearchParams();
  const view = params.get('view') === 'sky' ? 'sky' : 'board';
  const query = params.get('q') ?? '';

  if (state.phase !== 'ready') {
    return null;
  }

  const { applications, journeys } = state;
  const visible = applications.filter((application) => matchesSearch(application, query.trim()));

  const withParam = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value) {
      next.set(key, value);
    } else {
      next.delete(key);
    }
    return next;
  };

  return (
    <>
      <div className="mb-8 flex flex-wrap items-end justify-between gap-x-8 gap-y-5">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Applications</h1>
          <p className="mt-1 text-muted">{describeSummary(summarize(applications, journeys))}</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <nav aria-label="View" className="flex rounded-lg border border-line p-1">
            {VIEWS.map(({ key, label }) => (
              <Link
                key={key}
                to={{ search: withParam('view', key === 'sky' ? 'sky' : '').toString() }}
                aria-current={view === key ? 'page' : undefined}
                className={cx(
                  'rounded-md px-3 py-1.5 text-sm font-medium',
                  view === key ? 'bg-accent text-on-accent' : 'text-muted hover:text-ink',
                )}
              >
                {label}
              </Link>
            ))}
          </nav>
          <input
            type="search"
            aria-label="Filter by company, position or platform"
            placeholder="Filter"
            value={query}
            onChange={(event) => setParams(withParam('q', event.target.value), { replace: true })}
            className="w-44 rounded-lg border border-line bg-surface px-3 py-2 placeholder:text-muted"
          />
          <Button onClick={() => setCreating(true)} disabled={session?.isDemo}>
            New application
          </Button>
        </div>
      </div>

      {applications.length === 0 ? (
        <div className="max-w-md">
          <h2 className="text-xl font-semibold">Your sky is empty</h2>
          <p className="mt-2 text-muted">
            Save the first offer that interests you. You can apply later: it stays here with its
            description, even if the company takes it down.
          </p>
        </div>
      ) : visible.length === 0 ? (
        <p className="text-muted">
          No application matches “{query}”.{' '}
          <Link to={{ search: withParam('q', '').toString() }} className="text-accent underline">
            Show all
          </Link>
        </p>
      ) : view === 'sky' ? (
        <SkyMap
          stars={visible.map((application) => toSkyStar(application, journeys[application.id]))}
          now={now}
          height={520}
          label="Sky map of your applications"
          hrefFor={(id) => `/applications/${id}`}
        />
      ) : (
        <Board applications={visible} journeys={journeys} now={now} onMove={requestMove} />
      )}

      <p className="mt-10 hidden text-sm text-muted lg:block">
        Press <kbd className="rounded border border-line px-1.5 py-0.5">Ctrl K</kbd> to jump to any
        application.
      </p>
      {dialog}
      {creating && (
        <ApplicationForm
          onClose={() => setCreating(false)}
          onSave={async (input, status) => {
            const { company } = await create(input, status);
            notify(`${company} saved`);
          }}
        />
      )}
    </>
  );
};
