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

export const RegisterPage = () => {
  const { session, api, login } = useSession();
  const { state } = useLocation();
  const { pending, error, fieldErrors, submit } = useSubmit();

  // The demo can come here to get a real account.
  if (session && !session.isDemo) {
    return <Navigate to={returnPath(state)} replace />;
  }

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const email = String(data.get('email'));
    const password = String(data.get('password'));

    void submit(async () => {
      await api.post('/auth/register', { name: String(data.get('name')), email, password });
      await login({ email, password });
    });
  };

  return (
    <AuthPage
      title="Create an account"
      footer={
        <>
          Already have one?{' '}
          <Link to="/login" state={state} className="font-medium text-accent underline">
            Log in
          </Link>
        </>
      }
    >
      <form onSubmit={onSubmit} className="space-y-5">
        <TextField
          label="Name"
          name="name"
          autoComplete="name"
          maxLength={100}
          required
          error={fieldErrors.name}
        />
        <TextField
          label="Email"
          name="email"
          type="email"
          autoComplete="email"
          required
          error={fieldErrors.email}
        />
        <TextField
          label="Password"
          name="password"
          type="password"
          autoComplete="new-password"
          minLength={8}
          maxLength={128}
          required
          hint="At least 8 characters"
          error={fieldErrors.password}
        />
        {error && <Notice tone="error">{error}</Notice>}
        <Button type="submit" disabled={pending} className="w-full">
          {pending ? 'Creating your account…' : 'Create account'}
        </Button>
        <WakingNotice active={pending} />
      </form>
    </AuthPage>
  );
};
