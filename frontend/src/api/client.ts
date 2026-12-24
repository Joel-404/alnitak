type Method = 'GET' | 'POST' | 'PATCH' | 'DELETE';

type QueryValue = string | number | undefined;

export type RequestOptions = {
  body?: unknown;
  // Undefined values are left out, so an optional filter can be passed as it is.
  query?: Record<string, QueryValue>;
  // Lets a screen cancel a request it no longer needs.
  signal?: AbortSignal;
};

type ApiClientOptions = {
  baseUrl: string;
  token?: string;
  // Called when the API rejects the token that was sent.
  onUnauthorized?: () => void;
};

// The only error a screen has to handle. Status 0 means the API could not be reached.
export class ApiError extends Error {
  readonly status: number;
  readonly details: unknown;

  constructor(status: number, message: string, details?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.details = details;
  }
}

const toApiError = async (res: Response): Promise<ApiError> => {
  // A proxy in front of the API can answer with HTML, for example while it is waking up.
  const body = await res.json().catch(() => null);
  const message = body?.error?.message;

  return new ApiError(
    res.status,
    typeof message === 'string' ? message : 'The server is not available right now',
    body?.error?.details,
  );
};

const buildUrl = (baseUrl: string, path: string, query: Record<string, QueryValue> = {}) => {
  const params = new URLSearchParams();

  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined) {
      params.set(key, String(value));
    }
  }

  return `${baseUrl}${path}${params.size > 0 ? `?${params}` : ''}`;
};

export const createApiClient = ({ baseUrl, token, onUnauthorized }: ApiClientOptions) => {
  const send = async <T>(
    method: Method,
    path: string,
    { body, query, signal }: RequestOptions = {},
  ): Promise<T> => {
    const headers = new Headers();
    if (token) {
      headers.set('Authorization', `Bearer ${token}`);
    }
    if (body !== undefined) {
      headers.set('Content-Type', 'application/json');
    }

    let res: Response;
    try {
      res = await fetch(buildUrl(baseUrl, path, query), {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
        signal,
      });
    } catch (err) {
      // Cancelled on purpose: not a failure to show to the user.
      if (signal?.aborted) {
        throw err;
      }
      throw new ApiError(0, 'Could not reach the server. Check your connection and try again');
    }

    if (!res.ok) {
      // Without a token, a 401 is a wrong password on the login form, not an expired session.
      if (res.status === 401 && token) {
        onUnauthorized?.();
      }
      throw await toApiError(res);
    }

    return (res.status === 204 ? undefined : await res.json()) as T;
  };

  return {
    get: <T>(path: string, options?: Omit<RequestOptions, 'body'>) => send<T>('GET', path, options),
    post: <T>(path: string, body?: unknown, options?: Omit<RequestOptions, 'body'>) =>
      send<T>('POST', path, { ...options, body }),
    patch: <T>(path: string, body: unknown, options?: Omit<RequestOptions, 'body'>) =>
      send<T>('PATCH', path, { ...options, body }),
    delete: (path: string, options?: Omit<RequestOptions, 'body'>) =>
      send<void>('DELETE', path, options),
  };
};

export type ApiClient = ReturnType<typeof createApiClient>;
