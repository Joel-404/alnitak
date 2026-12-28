import { act, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { returnPath } from '../src/session/after-login.ts';
import { authResult, jsonResponse, mockFetch } from './helpers.ts';
import { button, click, fill, renderApp } from './render-app.tsx';

const fillLogin = () => {
  fill('Email', 'ana@example.com');
  fill('Password', 'correct-horse');
};

describe('login', () => {
  it('sends the credentials and leaves the login page', async () => {
    const fetchMock = mockFetch(jsonResponse(200, authResult));
    await renderApp('/login');
    fillLogin();

    await click(button('Log in'));

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/auth/login');
    expect(JSON.parse(String(init!.body))).toEqual({
      email: 'ana@example.com',
      password: 'correct-horse',
    });
    expect(screen.queryByRole('heading', { name: 'Log in' })).not.toBeInTheDocument();
    expect(screen.getByText('Ana')).toBeInTheDocument();
  });

  it('shows a wrong password next to the form and keeps the email', async () => {
    mockFetch(jsonResponse(401, { error: { message: 'Invalid email or password' } }));
    await renderApp('/login');
    fillLogin();

    await click(button('Log in'));

    expect(screen.getByRole('alert')).toHaveTextContent('Invalid email or password');
    expect(screen.getByLabelText('Email')).toHaveValue('ana@example.com');
  });

  it('explains the wait when the server takes long to answer', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('fetch', () => new Promise(() => {}));
    await renderApp('/login');
    fillLogin();
    await click(button('Log in'));
    expect(screen.queryByText(/server was asleep/)).not.toBeInTheDocument();

    act(() => vi.advanceTimersByTime(4_000));

    expect(screen.getByText(/server was asleep/)).toBeInTheDocument();
    expect(button('Logging in…')).toBeDisabled();
  });
});

describe('register', () => {
  const fillRegister = () => {
    fill('Name', 'Ana');
    fillLogin();
  };

  it('creates the account and logs in with it', async () => {
    const fetchMock = mockFetch(
      jsonResponse(201, { user: authResult.user }),
      jsonResponse(200, authResult),
    );
    await renderApp('/register');
    fillRegister();

    await click(button('Create account'));

    expect(fetchMock.mock.calls.slice(0, 2).map(([url]) => url)).toEqual([
      '/api/auth/register',
      '/api/auth/login',
    ]);
    expect(screen.getByText('Ana')).toBeInTheDocument();
  });

  it('shows what the API rejected next to its field', async () => {
    mockFetch(
      jsonResponse(400, {
        error: { message: 'Invalid request body', details: { email: ['Invalid email address'] } },
      }),
    );
    await renderApp('/register');
    fillRegister();

    await click(button('Create account'));

    expect(screen.getByLabelText('Email')).toHaveAccessibleDescription('Invalid email address');
    expect(screen.getByLabelText('Email')).toBeInvalid();
  });

  it('shows the message for too many attempts', async () => {
    mockFetch(
      jsonResponse(429, { error: { message: 'Too many registration attempts, try again later' } }),
    );
    await renderApp('/register');
    fillRegister();

    await click(button('Create account'));

    expect(screen.getByRole('alert')).toHaveTextContent('Too many registration attempts');
  });
});

describe('demo', () => {
  it('enters from the home page with one click', async () => {
    const user = { ...authResult.user, name: 'Valentina' };
    const fetchMock = mockFetch(jsonResponse(200, { ...authResult, user }));
    await renderApp('/');

    await click(button('View demo'));

    expect(fetchMock.mock.calls[0][0]).toBe('/api/auth/demo');
    expect(screen.getByText('Valentina')).toBeInTheDocument();
  });
});

describe('returnPath', () => {
  it('only accepts addresses inside the app', () => {
    expect(returnPath({ from: '/applications/3?tab=x' })).toBe('/applications/3?tab=x');
    for (const from of [
      '//evil.example.com',
      '/\\evil.example.com',
      'https://evil.example.com',
      '',
      3,
      undefined,
    ]) {
      expect(returnPath({ from })).toBe(returnPath(null));
    }
  });
});
