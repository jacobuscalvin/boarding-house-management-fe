export interface ApiErrorPayload {
  code: string;
  message: string;
  fields?: Record<string, string>;
  requestId?: string;
}

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly fields: Record<string, string>;
  readonly requestId?: string;

  constructor(status: number, payload: Partial<ApiErrorPayload>) {
    super(payload.message || 'The request could not be completed.');
    this.name = 'ApiError';
    this.status = status;
    this.code = payload.code || 'REQUEST_FAILED';
    this.fields = payload.fields || {};
    this.requestId = payload.requestId;
  }
}

export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    const fieldMessages = Object.values(error.fields);
    return fieldMessages.length > 0 ? `${error.message} ${fieldMessages.join(' ')}` : error.message;
  }
  if (error instanceof Error) return error.message;
  return 'Something went wrong. Please try again.';
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  csrfToken?: string;
}

/**
 * Calls /api/v1 and unwraps the standard { data } envelope. Authentication
 * uses the same-origin HttpOnly cookie; CSRF is explicitly supplied only for
 * unsafe authenticated requests. No token is ever stored in web storage.
 */
export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = 'GET', body, csrfToken } = options;
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (csrfToken) headers['X-CSRF-Token'] = csrfToken;
  let response: Response;
  try {
    response = await fetch(`/api/v1${path}`, {
      method,
      headers,
      credentials: 'same-origin',
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, { code: 'NETWORK_ERROR', message: 'The server could not be reached. Check your connection and try again.' });
  }
  if (response.status === 204) {
    return undefined as T;
  }
  const text = await response.text();
  let parsed: { data?: T; error?: ApiErrorPayload } = {};
  try {
    parsed = text ? (JSON.parse(text) as { data?: T; error?: ApiErrorPayload }) : {};
  } catch {
    throw new ApiError(response.status, { code: 'INVALID_RESPONSE', message: 'The server returned an invalid response.' });
  }
  if (!response.ok) {
    throw new ApiError(response.status, parsed.error || { code: 'REQUEST_FAILED', message: 'The request could not be completed.' });
  }
  return parsed.data as T;
}

