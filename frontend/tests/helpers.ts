import { vi } from 'vitest';

export const jsonResponse = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

// Replaces fetch for the current test. The responses are returned in order.
export const mockFetch = (...responses: (Response | Error | DOMException)[]) => {
  const fetchMock = vi.fn<typeof fetch>();

  for (const response of responses) {
    if (response instanceof Response) {
      fetchMock.mockResolvedValueOnce(response);
    } else {
      fetchMock.mockRejectedValueOnce(response);
    }
  }

  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

export const authResult = {
  token: 'a-token',
  tokenType: 'Bearer',
  expiresIn: 3600,
  user: { id: '1', email: 'ana@example.com', name: 'Ana' },
};

// Answers by method and path ("GET /applications"), ignoring the query. Use it when a screen
// makes several requests. A function receives the JSON body that was sent.
export const mockApi = (routes: Record<string, unknown | ((body: unknown) => Response)>) => {
  const fetchMock = vi.fn(async (url: string, init: RequestInit) => {
    const route = `${init.method} ${url.replace(/^\/api/, '').replace(/\?.*/, '')}`;
    if (!(route in routes)) {
      throw new Error(`Unexpected request: ${route}`);
    }
    const answer = routes[route];
    return typeof answer === 'function'
      ? answer(init.body ? JSON.parse(String(init.body)) : undefined)
      : jsonResponse(200, answer);
  });

  vi.stubGlobal('fetch', fetchMock);

  return {
    // Requests made so far as "METHOD /path"
    calls: () =>
      fetchMock.mock.calls.map(([url, init]) => `${init.method} ${url.replace(/^\/api/, '')}`),
  };
};

export const signIn = ({ isDemo = false } = {}) =>
  sessionStorage.setItem(
    'alnitak.session',
    JSON.stringify({
      token: 'a-token',
      user: authResult.user,
      isDemo,
      expiresAt: Date.now() + 3_600_000,
    }),
  );
