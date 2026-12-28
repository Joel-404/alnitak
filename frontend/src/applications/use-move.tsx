import { useState } from 'react';
import type { Application, ApplicationStatus } from '../api/types.ts';
import { useSession } from '../session/session.tsx';
import { useToast } from '../ui/toast.tsx';
import { errorMessage } from '../ui/use-submit.ts';
import { CloseDialog } from './close-dialog.tsx';
import { isClosed, STAGES } from './stages.ts';
import { useApplications } from './store.tsx';

// The same way to move an application from the board and from its own page.
// Render `dialog` somewhere: it appears when a move needs confirmation.
export const useMove = () => {
  const { move } = useApplications();
  const { session } = useSession();
  const notify = useToast();
  const [closing, setClosing] = useState<{
    application: Application;
    status?: ApplicationStatus;
  } | null>(null);

  const run = async (application: Application, to: ApplicationStatus, note?: string) => {
    try {
      await move(application, to, note);
      const scope = session?.isDemo ? '. In the demo it lasts until you reload' : '';
      notify(`${application.company} moved to ${STAGES[to].label}${scope}`);
    } catch (err) {
      notify(`${application.company} was not moved. ${errorMessage(err)}`, 'error');
    }
  };

  return {
    // `closed` is the board column for both final stages: the dialog asks which one.
    requestMove: (application: Application, to: ApplicationStatus | 'closed') => {
      if (to === 'closed') {
        setClosing({ application });
      } else if (isClosed(to)) {
        setClosing({ application, status: to });
      } else {
        void run(application, to);
      }
    },
    dialog: closing && (
      <CloseDialog
        application={closing.application}
        initial={closing.status}
        onCancel={() => setClosing(null)}
        onConfirm={(status, note) => {
          setClosing(null);
          void run(closing.application, status, note);
        }}
      />
    ),
  };
};
