import { useState, type FormEvent } from 'react';
import { useSession } from '../session/session.tsx';
import { Button } from '../ui/button.tsx';
import { Dialog } from '../ui/dialog.tsx';
import { TextField } from '../ui/field.tsx';
import { Notice } from '../ui/notice.tsx';
import { useSubmit } from '../ui/use-submit.ts';

const DeleteDialog = ({ onClose, onDeleted }: { onClose: () => void; onDeleted: () => void }) => {
  const { api } = useSession();
  const { pending, error, submit } = useSubmit();

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const password = String(new FormData(event.currentTarget).get('password'));
    if (await submit(() => api.delete('/auth/me', { body: { password } }))) {
      onDeleted();
    }
  };

  return (
    <Dialog title="Delete your account?" onClose={onClose}>
      <form onSubmit={onSubmit} className="space-y-5">
        <p className="text-muted">
          Your applications, their history, your CVs and their analyses are deleted too. This cannot
          be undone.
        </p>
        <TextField
          label="Your password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          autoFocus
        />
        {error && <Notice tone="error">{error}</Notice>}
        <div className="flex justify-end gap-2">
          <Button variant="quiet" onClick={onClose}>
            Keep my account
          </Button>
          <Button type="submit" variant="danger" disabled={pending}>
            {pending ? 'Deleting…' : 'Delete everything'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
};

export const AccountPage = () => {
  const { session, logout } = useSession();
  const [open, setOpen] = useState<'confirm' | 'done' | null>(null);

  if (!session) {
    return null;
  }

  return (
    <div className="max-w-2xl">
      <h1 className="text-3xl font-bold tracking-tight">Account</h1>
      <dl className="mt-6 grid grid-cols-[auto_1fr] gap-x-6 gap-y-2">
        <dt className="text-muted">Name</dt>
        <dd className="break-words">{session.user.name}</dd>
        {!session.isDemo && (
          <>
            <dt className="text-muted">Email</dt>
            <dd className="break-all">{session.user.email}</dd>
          </>
        )}
      </dl>
      <Button variant="secondary" onClick={logout} className="mt-6 sm:hidden">
        Log out
      </Button>

      <section aria-labelledby="delete" className="mt-12 border-t border-line pt-8">
        <h2 id="delete" className="text-xl font-bold">
          Delete your account
        </h2>
        <p className="mt-2 mb-5 text-muted">
          {session.isDemo
            ? 'The demo account is shared, so it cannot be deleted.'
            : 'It also deletes every application, CV and analysis you saved.'}
        </p>
        <Button variant="danger" disabled={session.isDemo} onClick={() => setOpen('confirm')}>
          Delete account
        </Button>
      </section>

      {open === 'confirm' && (
        <DeleteDialog onClose={() => setOpen(null)} onDeleted={() => setOpen('done')} />
      )}
      {/* Logging out leaves this page, so the result is shown before doing it. */}
      {open === 'done' && (
        <Dialog title="Your account was deleted" onClose={logout}>
          <p className="mb-5 text-muted">
            Your applications, CVs and analyses were deleted with it.
          </p>
          <div className="flex justify-end">
            <Button onClick={logout}>Close</Button>
          </div>
        </Dialog>
      )}
    </div>
  );
};
