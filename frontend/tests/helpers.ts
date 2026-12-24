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
