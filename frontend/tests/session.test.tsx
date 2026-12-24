import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { RequireSession } from '../src/session/require-session.tsx';
import { SessionProvider, useSession } from '../src/session/session.tsx';
import { authResult, jsonResponse, mockFetch } from './helpers.ts';

const LoginProbe = () => {
  const { login, enterDemo } = useSession();
  const { state } = useLocation();
  return (
    <>
      <p>Login page, from {state?.from ?? 'nowhere'}</p>
      <button onClick={() => login({ email: 'ana@example.com', password: 'x' }).catch(() => {})}>
        Log in
      </button>
      <button onClick={() => enterDemo()}>Demo</button>
    </>
  );
};

const PrivateProbe = () => {
  const { session, api, logout } = useSession();
  return (
    <>
      <p>
        Hello {session?.user.name}, demo: {String(session?.isDemo)}
      </p>
      <button onClick={() => api.get('/applications').catch(() => {})}>Load</button>
      <button onClick={logout}>Log out</button>
    </>
  );
};

const renderAt = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <SessionProvider>
        <Routes>
          <Route path="/login" element={<LoginProbe />} />
          <Route element={<RequireSession />}>
            <Route path="/applications" element={<PrivateProbe />} />
          </Route>
        </Routes>
      </SessionProvider>
    </MemoryRouter>,
  );

const click = async (name: string) => {
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name }));
  });
};

const signInAndOpen = async (button: string) => {
  const { unmount } = renderAt('/login');
  await click(button);
  // A new render reads the session from storage, like reloading the page.
  unmount();
  renderAt('/applications');
};

describe('session', () => {
  it('sends a visitor to the login page and remembers the address', () => {
    renderAt('/applications?status=applied');

    expect(screen.getByText('Login page, from /applications?status=applied')).toBeInTheDocument();
  });

  it('keeps the session after a reload and sends its token', async () => {
    const fetchMock = mockFetch(jsonResponse(200, authResult), jsonResponse(200, {}));
    await signInAndOpen('Log in');
    expect(screen.getByText('Hello Ana, demo: false')).toBeInTheDocument();

    await click('Load');

    const headers = fetchMock.mock.lastCall![1]!.headers as Headers;
    expect(headers.get('Authorization')).toBe('Bearer a-token');
  });

  it('knows when the session is the demo', async () => {
    const fetchMock = mockFetch(jsonResponse(200, authResult));
    await signInAndOpen('Demo');

    expect(fetchMock.mock.lastCall![0]).toBe('/api/auth/demo');
    expect(screen.getByText('Hello Ana, demo: true')).toBeInTheDocument();
  });

  it('does not start a session when the login fails', async () => {
    mockFetch(jsonResponse(401, { error: { message: 'Invalid email or password' } }));
    await signInAndOpen('Log in');

    expect(screen.getByText(/Login page/)).toBeInTheDocument();
  });

  it('ends on logout and stays closed after a reload', async () => {
    mockFetch(jsonResponse(200, authResult));
    await signInAndOpen('Log in');

    await click('Log out');

    expect(screen.getByText(/Login page/)).toBeInTheDocument();
    expect(sessionStorage).toHaveLength(0);
  });

  it('ends when the API rejects the token', async () => {
    mockFetch(
      jsonResponse(200, authResult),
      jsonResponse(401, { error: { message: 'Invalid or expired token' } }),
    );
    await signInAndOpen('Log in');

    await click('Load');

    expect(screen.getByText(/Login page/)).toBeInTheDocument();
  });

  it('ends when the token expires', async () => {
    vi.useFakeTimers();
    mockFetch(jsonResponse(200, authResult));
    await signInAndOpen('Log in');

    act(() => vi.advanceTimersByTime(3_599_000));
    expect(screen.getByText(/Hello Ana/)).toBeInTheDocument();

    act(() => vi.advanceTimersByTime(1_000));
    expect(screen.getByText(/Login page/)).toBeInTheDocument();
  });

  it('ignores a damaged session in storage', () => {
    for (const value of ['not json', '{}', '{"token":"x"}']) {
      sessionStorage.setItem('alnitak.session', value);
      const { unmount } = renderAt('/applications');

      expect(screen.getByText(/Login page/)).toBeInTheDocument();
      unmount();
    }
  });
});
