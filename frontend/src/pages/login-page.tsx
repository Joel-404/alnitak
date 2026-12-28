import type { FormEvent } from 'react';
import { Link, Navigate, useLocation } from 'react-router';
import { returnPath } from '../session/after-login.ts';
import { useSession } from '../session/session.tsx';
import { Button } from '../ui/button.tsx';
import { TextField } from '../ui/field.tsx';
import { Notice } from '../ui/notice.tsx';
import { useSubmit } from '../ui/use-submit.ts';
import { WakingNotice } from '../ui/waking-notice.tsx';
import { AuthPage } from './auth-page.tsx';

export const LoginPage = () => {
  const { session, login } = useSession();
  const { state } = useLocation();
  const { pending, error, submit } = useSubmit();

  // Also what happens right after a successful login: the session appears and this redirects.
  // The demo can come here to get a real account.
  if (session && !session.isDemo) {
    return <Navigate to={returnPath(state)} replace />;
  }

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    void submit(() =>
      login({ email: String(data.get('email')), password: String(data.get('password')) }),
    );
  };

  return (
    <AuthPage
      title="Log in"
      footer={
        <>
          New here?{' '}
          <Link to="/register" state={state} className="font-medium text-accent underline">
            Create an account
          </Link>
        </>
      }
    >
      <form onSubmit={onSubmit} className="space-y-5">
        <TextField label="Email" name="email" type="email" autoComplete="email" required />
        <TextField
          label="Password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
        />
        {error && <Notice tone="error">{error}</Notice>}
        <Button type="submit" disabled={pending} className="w-full">
          {pending ? 'Logging in…' : 'Log in'}
        </Button>
        <WakingNotice active={pending} />
      </form>
    </AuthPage>
  );
};
