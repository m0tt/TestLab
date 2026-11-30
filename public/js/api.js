/**
 * Small fetch wrapper for the TestLab API. Sends and parses JSON, keeps the session cookie,
 * and throws an `ApiRequestError` carrying the API's `{ error: { code, message, details } }`.
 *
 *   const product = await api.get('/api/products/1');
 *   await api.post('/api/orders', { items, shipping });
 *   const { status, headers, data } = await request('/api/flaky');
 */

export class ApiRequestError extends Error {
  constructor(status, data) {
    const error = data && typeof data === 'object' ? data.error : undefined;
    super(error?.message ?? `Request failed with status ${status}`);
    this.name = 'ApiRequestError';
    this.status = status;
    this.code = error?.code ?? 'HTTP_ERROR';
    this.details = error?.details ?? [];
    this.data = data;
  }
}

/** Sends a request and resolves to `{ status, headers, data }`; rejects on 4xx/5xx. */
export async function request(path, { method = 'GET', body, headers = {}, signal } = {}) {
  const init = {
    method,
    headers: { Accept: 'application/json', ...headers },
    credentials: 'same-origin',
    signal,
  };
  if (body instanceof FormData || body instanceof Blob || typeof body === 'string') {
    init.body = body;
  } else if (body !== undefined) {
    init.body = JSON.stringify(body);
    init.headers['Content-Type'] = 'application/json';
  }

  const res = await fetch(path, init);
  const type = res.headers.get('Content-Type') ?? '';
  let data = null;
  if (res.status !== 204 && res.status !== 304) {
    data = type.includes('json') ? await res.json() : await res.text();
  }
  if (!res.ok) throw new ApiRequestError(res.status, data);
  return { status: res.status, headers: res.headers, data };
}

const send = (method) => async (path, body, options) =>
  (await request(path, { ...options, method, body })).data;

export const api = {
  get: (path, options) => send('GET')(path, undefined, options),
  post: send('POST'),
  put: send('PUT'),
  patch: send('PATCH'),
  delete: (path, options) => send('DELETE')(path, undefined, options),
};
