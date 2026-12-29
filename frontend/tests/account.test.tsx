import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { workspaceRoutes } from './fixtures.ts';
import { jsonResponse, mockApi, signIn } from './helpers.ts';
import { button, click, fill, renderApp } from './render-app.tsx';

const openAccount = async (routes = {}, options = {}) => {
  signIn(options);
  const api = mockApi({ ...workspaceRoutes, ...routes });
  await renderApp('/account');
  return api;
};

describe('account page', () => {
  it('deletes the account with the password, confirms it and closes the session', async () => {
    let sent: unknown;
    await openAccount({
      'DELETE /auth/me': (body: unknown) => {
        sent = body;
        return new Response(null, { status: 204 });
      },
    });
    expect(screen.getByText('ana@example.com')).toBeInTheDocument();
    await click(button('Delete account'));
    fill('Your password', 'correct-horse');

    await click(button('Delete everything'));

    expect(sent).toEqual({ password: 'correct-horse' });
    expect(screen.getByRole('dialog', { name: 'Your account was deleted' })).toBeInTheDocument();
    await click(button('Close'));
    expect(screen.getByRole('heading', { name: 'Log in' })).toBeInTheDocument();
    expect(sessionStorage).toHaveLength(0);
  });

  it('keeps the session and explains a wrong password', async () => {
    await openAccount({
      'DELETE /auth/me': () => jsonResponse(403, { error: { message: 'Wrong password' } }),
    });
    await click(button('Delete account'));
    fill('Your password', 'nope');

    await click(button('Delete everything'));

    expect(screen.getByRole('alert')).toHaveTextContent('Wrong password');
    expect(sessionStorage).toHaveLength(1);
  });

  it('cannot delete the demo account', async () => {
    await openAccount({}, { isDemo: true });

    expect(button('Delete account')).toBeDisabled();
  });
});
