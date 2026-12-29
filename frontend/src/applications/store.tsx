import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { ApiError, type ApiClient } from '../api/client.ts';
import type {
  Application,
  ApplicationInput,
  ApplicationJourney,
  ApplicationPage,
  ApplicationStatus,
} from '../api/types.ts';
import { useSession } from '../session/session.tsx';
import { localDay } from '../ui/local-day.ts';
import { errorMessage } from '../ui/use-submit.ts';

type Data = {
  applications: Application[];
  journeys: Record<string, ApplicationJourney>;
};

type State =
  { phase: 'loading' } | { phase: 'error'; message: string } | ({ phase: 'ready' } & Data);

type ApplicationsContextValue = {
  state: State;
  reload: () => void;
  // Rejects with an ApiError after putting the application back where it was.
  move: (application: Application, to: ApplicationStatus, note?: string) => Promise<void>;
  setScore: (applicationId: string, score: number) => void;
  create: (input: ApplicationInput, status: ApplicationStatus) => Promise<Application>;
  edit: (id: string, input: ApplicationInput) => Promise<void>;
  remove: (id: string) => Promise<void>;
};

const PAGE_SIZE = 100;
// Same limit as GET /applications/journeys
const MAX_APPLICATIONS = 500;

const ApplicationsContext = createContext<ApplicationsContextValue | null>(null);

const fetchApplications = async (api: ApiClient, signal: AbortSignal) => {
  const applications: Application[] = [];
  let total = Infinity;

  while (applications.length < Math.min(total, MAX_APPLICATIONS)) {
    const page = await api.get<ApplicationPage>('/applications', {
      query: { limit: PAGE_SIZE, offset: applications.length },
      signal,
    });
    if (page.items.length === 0) {
      break;
    }
    applications.push(...page.items);
    total = page.total;
  }

  return applications;
};

const withApplication = (data: Data, application: Application): Data => ({
  ...data,
  applications: data.applications.map((item) => (item.id === application.id ? application : item)),
});

// Keeps the user's applications in memory, so the board, the sky map and the detail screen
// show the same thing without asking the API again on every page change.
export const ApplicationsProvider = ({ children }: { children: ReactNode }) => {
  const { api, session } = useSession();
  const isDemo = session?.isDemo ?? false;
  const [state, setState] = useState<State>({ phase: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;

    const load = async () => {
      setState({ phase: 'loading' });
      try {
        const [applications, { items }] = await Promise.all([
          fetchApplications(api, signal),
          api.get<{ items: ApplicationJourney[] }>('/applications/journeys', { signal }),
        ]);
        const journeys = Object.fromEntries(items.map((item) => [item.applicationId, item]));
        if (!signal.aborted) {
          setState({ phase: 'ready', applications, journeys });
        }
      } catch (err) {
        if (!signal.aborted) {
          setState({ phase: 'error', message: errorMessage(err) });
        }
      }
    };

    void load();
    return () => controller.abort();
  }, [api, attempt]);

  const update = useCallback(
    (change: (data: Data) => Data) =>
      setState((current) =>
        current.phase === 'ready' ? { phase: 'ready', ...change(current) } : current,
      ),
    [],
  );

  const value = useMemo<ApplicationsContextValue>(() => {
    const reload = () => setAttempt((current) => current + 1);

    return {
      state,
      reload,

      setScore: (applicationId, score) =>
        update((data) => ({
          ...data,
          journeys: {
            ...data.journeys,
            [applicationId]: {
              applicationId,
              events: data.journeys[applicationId]?.events ?? [],
              latestScore: score,
            },
          },
        })),

      async create(input, status) {
        // Creating rejects null: a field without a value is left out.
        const filled = Object.fromEntries(
          Object.entries(input).filter(([, fieldValue]) => fieldValue !== null),
        );
        const { application } = await api.post<{ application: Application }>('/applications', {
          ...filled,
          status,
        });
        const event = {
          id: `${application.id}-created`,
          fromStatus: null,
          toStatus: application.status,
          note: null,
          changedAt: application.createdAt,
        };
        update(({ applications, journeys }) => ({
          applications: [application, ...applications],
          journeys: {
            ...journeys,
            [application.id]: {
              applicationId: application.id,
              latestScore: null,
              events: [event],
            },
          },
        }));
        return application;
      },

      async edit(id, input) {
        const { application } = await api.patch<{ application: Application }>(
          `/applications/${id}`,
          input,
        );
        update((data) => withApplication(data, application));
      },

      async remove(id) {
        await api.delete(`/applications/${id}`);
        update((data) => ({
          ...data,
          applications: data.applications.filter((item) => item.id !== id),
        }));
      },

      async move(application, to, note) {
        // The user's day: the server only knows the UTC one, already tomorrow at night in Colombia.
        const appliedAt = to === 'applied' ? localDay(new Date()) : undefined;
        const moved = {
          ...application,
          status: to,
          appliedAt: application.appliedAt ?? appliedAt ?? null,
        };
        // Shown at once: waiting for the server would make the card jump back and forth.
        update((data) => withApplication(data, moved));

        let saved = { ...moved, updatedAt: new Date().toISOString() };
        // The demo account is read-only in the API, so its moves live only in this tab.
        if (!isDemo) {
          try {
            const res = await api.post<{ application: Application }>(
              `/applications/${application.id}/status`,
              { status: to, note, appliedAt },
            );
            saved = res.application;
          } catch (err) {
            update((data) => withApplication(data, application));
            // Another tab changed it first: what is on screen is old.
            if (err instanceof ApiError && err.status === 409) {
              reload();
            }
            throw err;
          }
        }

        update((data) => {
          const journey = data.journeys[application.id];
          const event = {
            id: `${application.id}-${saved.updatedAt}`,
            fromStatus: application.status,
            toStatus: to,
            note: note ?? null,
            changedAt: saved.updatedAt,
          };
          return {
            ...withApplication(data, saved),
            journeys: {
              ...data.journeys,
              [application.id]: {
                applicationId: application.id,
                latestScore: journey?.latestScore ?? null,
                events: [...(journey?.events ?? []), event],
              },
            },
          };
        });
      },
    };
  }, [state, api, isDemo, update]);

  return <ApplicationsContext value={value}>{children}</ApplicationsContext>;
};

export const useApplications = () => {
  const value = useContext(ApplicationsContext);

  if (!value) {
    throw new Error('useApplications must be used inside <ApplicationsProvider>');
  }

  return value;
};
