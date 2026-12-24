import { describe, expect, it, vi } from 'vitest';
import { createApiClient } from '../src/api/client.ts';
import { jsonResponse, mockFetch } from './helpers.ts';

const lastRequest = (fetchMock: ReturnType<typeof mockFetch>) => {
  const [url, init] = fetchMock.mock.lastCall!;
  return { url, method: init!.method, body: init!.body, headers: init!.headers as Headers };
};

describe('API client', () => {
  it('sends the token, the JSON body and the method', async () => {
    const fetchMock = mockFetch(jsonResponse(201, { ok: true }));
    const api = createApiClient({ baseUrl: '/api', token: 'a-token' });

    expect(await api.post('/applications', { company: 'Orbita' })).toEqual({ ok: true });

    const { url, method, body, headers } = lastRequest(fetchMock);
    expect([url, method, body]).toEqual(['/api/applications', 'POST', '{"company":"Orbita"}']);
    expect(headers.get('Authorization')).toBe('Bearer a-token');
    expect(headers.get('Content-Type')).toBe('application/json');
  });

  it('builds the query and leaves out undefined values', async () => {
    const fetchMock = mockFetch(jsonResponse(200, {}));

    await createApiClient({ baseUrl: '/api' }).get('/applications', {
      query: { status: undefined, limit: 20, offset: 0 },
    });

    const { url, headers } = lastRequest(fetchMock);
    expect(url).toBe('/api/applications?limit=20&offset=0');
    expect(headers.has('Authorization')).toBe(false);
  });

  it('returns undefined for 204', async () => {
    mockFetch(new Response(null, { status: 204 }));

    expect(await createApiClient({ baseUrl: '' }).delete('/applications/1')).toBeUndefined();
  });

  it('turns an API error into an ApiError with its message and details', async () => {
    const details = { email: ['Invalid email'] };
    mockFetch(jsonResponse(400, { error: { message: 'Validation failed', details } }));

    await expect(createApiClient({ baseUrl: '' }).post('/auth/register', {})).rejects.toMatchObject(
      { name: 'ApiError', status: 400, message: 'Validation failed', details },
    );
  });

  it('gives a readable message when the answer is not JSON', async () => {
    mockFetch(new Response('<html>Bad gateway</html>', { status: 502 }));

    await expect(createApiClient({ baseUrl: '' }).get('/health')).rejects.toMatchObject({
      status: 502,
      message: 'The server is not available right now',
    });
  });

  it('reports a network failure with status 0', async () => {
    mockFetch(new TypeError('Failed to fetch'));

    await expect(createApiClient({ baseUrl: '' }).get('/health')).rejects.toMatchObject({
      name: 'ApiError',
      status: 0,
    });
  });

  it('does not report a cancelled request as an API error', async () => {
    const controller = new AbortController();
    controller.abort();
    mockFetch(new DOMException('Aborted', 'AbortError'));

    await expect(
      createApiClient({ baseUrl: '' }).get('/health', { signal: controller.signal }),
    ).rejects.toMatchObject({ name: 'AbortError' });
  });

  it('calls onUnauthorized only when a token was sent', async () => {
    const unauthorized = () => jsonResponse(401, { error: { message: 'No' } });
    const onUnauthorized = vi.fn();
    mockFetch(unauthorized(), unauthorized());

    await expect(
      createApiClient({ baseUrl: '', onUnauthorized }).post('/auth/login', {}),
    ).rejects.toMatchObject({ status: 401 });
    expect(onUnauthorized).not.toHaveBeenCalled();

    await expect(
      createApiClient({ baseUrl: '', token: 'old', onUnauthorized }).get('/applications'),
    ).rejects.toMatchObject({ status: 401 });
    expect(onUnauthorized).toHaveBeenCalledOnce();
  });
});
