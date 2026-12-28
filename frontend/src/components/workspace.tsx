import { Link, Outlet } from 'react-router';
import { ApplicationsProvider, useApplications } from '../applications/store.tsx';
import { useSession } from '../session/session.tsx';
import { Button } from '../ui/button.tsx';
import { Notice } from '../ui/notice.tsx';
import { ToastProvider } from '../ui/toast.tsx';
import { WakingNotice } from '../ui/waking-notice.tsx';
import { CommandPalette } from './command-palette.tsx';

const Content = () => {
  const { state, reload } = useApplications();

  if (state.phase === 'loading') {
    return (
      <div className="space-y-2">
        <p className="text-muted">Loading your applications…</p>
        <WakingNotice active />
      </div>
    );
  }

  if (state.phase === 'error') {
    return (
      <Notice tone="error">
        <p className="mb-3">Your applications could not be loaded. {state.message}</p>
        <Button variant="secondary" onClick={reload}>
          Try again
        </Button>
      </Notice>
    );
  }

  return (
    <>
      <Outlet />
      <CommandPalette />
    </>
  );
};

// Everything behind the login. The pages inside can count on the applications being loaded.
export const Workspace = () => {
  const { session } = useSession();

  return (
    <ToastProvider>
      <ApplicationsProvider>
        {session?.isDemo && (
          <p className="mb-8 border-l-2 border-accent pl-4 text-muted">
            This is a demo with invented companies. Move the cards and look around: nothing you do
            here is saved.{' '}
            <Link to="/register" className="text-accent underline">
              Create an account
            </Link>{' '}
            to add your own.
          </p>
        )}
        <Content />
      </ApplicationsProvider>
    </ToastProvider>
  );
};
