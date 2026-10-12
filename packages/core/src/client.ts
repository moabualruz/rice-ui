// The typed API client factory every Rice product's UI shares. Each product owns its generated OpenAPI
// types (openapi-typescript output, published with the product) and binds them here as the Paths
// parameter, so this package carries no product contract. The fetch policy lives here once: the base URL,
// a bearer token supplied per request, one refresh-and-retry after a 401, an optional timeout, and no HTTP
// caching of reads.
import createClient, { type Client } from 'openapi-fetch';

type Token = string | null | undefined;

export type ProductClientOptions = {
  // baseUrl is the API origin. It defaults to the page origin (same-origin web); native and Tauri pass the
  // product's server URL. The client builds a Request, which needs an absolute URL outside a browser.
  baseUrl?: string;
  // getToken supplies the bearer token for each request: from a cookie-less web session, secure storage on
  // native, or the Tauri keychain. Return nothing to send the request unauthenticated.
  getToken?: () => Token | Promise<Token>;
  // onUnauthorized runs when a request is answered 401. When it returns (or resolves to) anything but false the request
  // is sent once more with a fresh getToken() result (refresh the token inside the callback); a second 401
  // is returned as is, so there is never a retry loop. Resolve false to give up without a retry.
  onUnauthorized?: () => unknown;
  // timeoutMs aborts a request that has not answered in time. It rejects with a DOMException named
  // TimeoutError, which useLoad treats as retryable. A caller's own AbortSignal still works alongside it.
  timeoutMs?: number;
  // fetch replaces the global fetch (tests, React Native polyfills). It is resolved per call, so a stubbed
  // or polyfilled global is honoured when none is given.
  fetch?: (request: Request, init?: RequestInit) => Promise<Response>;
};

// bypassCache says whether a read should ask the HTTP cache to be skipped (cache: 'no-store'). WebKit (the macOS
// and Linux Tauri webviews, Safari) lists Cache-Control among the request headers of a cross-origin preflight when
// that mode is set, so a server that does not allow it would reject every authenticated cross-origin read (found
// in the Tauri webview probe, rice-ui-v1 ticket 05). Same-origin requests have no preflight and keep the mode;
// cross-origin requests leave caching to the server's own Cache-Control. Without a page location (Node, React
// Native) there is no CORS and the mode is kept.
export function bypassCache(url: string, origin: string | undefined = globalThis.location?.origin): boolean {
  if (!origin || origin === 'null') return true;
  try {
    return new URL(url, origin).origin === origin;
  } catch {
    return true;
  }
}

// createProductClient is the openapi-fetch client over a product's generated paths.
export function createProductClient<Paths extends object>(options: ProductClientOptions = {}): Client<Paths> {
  const { getToken, onUnauthorized, timeoutMs, fetch: custom } = options;

  async function send(request: Request): Promise<Response> {
    const init: RequestInit = {};
    if (request.method === 'GET' && bypassCache(request.url)) init.cache = 'no-store';
    if (timeoutMs !== undefined) init.signal = AbortSignal.any([request.signal, AbortSignal.timeout(timeoutMs)]);
    return (custom ?? globalThis.fetch)(request, Object.keys(init).length > 0 ? init : undefined);
  }

  async function authorize(request: Request) {
    const token = getToken ? await getToken() : undefined;
    if (token) request.headers.set('Authorization', `Bearer ${token}`);
  }

  return createClient<Paths>({
    baseUrl: options.baseUrl ?? globalThis.location?.origin ?? '',
    fetch: async (request) => {
      // The body of a request can be read once, so keep a spare for the single retry.
      const spare = onUnauthorized ? request.clone() : undefined;
      await authorize(request);
      const response = await send(request);
      if (response.status !== 401 || !onUnauthorized || !spare) return response;
      if ((await onUnauthorized()) === false) return response;
      await authorize(spare);
      return send(spare);
    },
  });
}

// ApiErrorObject is the normalized error object of the Rice api/v1 conventions: a class (denied,
// stale-version, not-found, invalid, unavailable-backend, canceled, rate-limited, unsupported, conflict),
// a stable code, a message, and optional hints. The golden fixture from rice-contracts (rice-family-v1
// issue 03) replaces this local type when v1 ships.
export type ApiErrorObject = {
  class: string;
  code: string;
  message: string;
  requestId?: string;
  retryAfterSeconds?: number;
  requiredScope?: string;
};

const text = (value: unknown): string | undefined => (typeof value === 'string' && value !== '' ? value : undefined);

// parseApiErrorObject normalizes a failed response body: the object itself or an object under an `error`
// key, with the request id under correlation_id, request_id or requestId. Anything that has no class,
// code and message (a proxy's HTML page, a plain string) is not an api/v1 error and yields undefined.
export function parseApiErrorObject(body: unknown): ApiErrorObject | undefined {
  if (typeof body !== 'object' || body === null) return undefined;
  const nested = (body as { error?: unknown }).error;
  const source = (typeof nested === 'object' && nested !== null ? nested : body) as Record<string, unknown>;
  const [errorClass, code, message] = [text(source.class), text(source.code), text(source.message)];
  if (!errorClass || !code || !message) return undefined;
  const parsed: ApiErrorObject = { class: errorClass, code, message };
  const requestId = text(source.correlation_id) ?? text(source.request_id) ?? text(source.requestId);
  if (requestId) parsed.requestId = requestId;
  const retry = source.retry_after_seconds ?? source.retryAfterSeconds;
  if (typeof retry === 'number' && Number.isFinite(retry) && retry >= 0) parsed.retryAfterSeconds = retry;
  const scope = text(source.required_scope) ?? text(source.requiredScope);
  if (scope) parsed.requiredScope = scope;
  return parsed;
}

// parseRetryAfter reads a Retry-After header, in delta seconds or an HTTP date, as milliseconds from now.
export function parseRetryAfter(value: string | null | undefined, now = Date.now()): number | undefined {
  if (!value) return undefined;
  const trimmed = value.trim();
  if (/^\d+$/.test(trimmed)) return Number(trimmed) * 1000;
  const at = Date.parse(trimmed);
  return Number.isNaN(at) ? undefined : Math.max(0, at - now);
}

// ApiError is a failed response as an Error: the status drives useLoad's retry decision, the body is
// whatever the product's error object was, error is that body normalized when it is an api/v1 error
// object, and retryAfterMs is the server's Retry-After (header, else the error object's hint).
export class ApiError extends Error {
  readonly status: number;
  readonly body: unknown;
  readonly error?: ApiErrorObject;
  readonly retryAfterMs?: number;
  constructor(status: number, body?: unknown, message?: string, retryAfterMs?: number) {
    const error = parseApiErrorObject(body);
    super(message ?? error?.message ?? `request failed: ${status}`);
    this.name = 'ApiError';
    this.status = status;
    this.body = body;
    if (error) this.error = error;
    const hint = retryAfterMs ?? (error?.retryAfterSeconds !== undefined ? error.retryAfterSeconds * 1000 : undefined);
    if (hint !== undefined) this.retryAfterMs = hint;
  }
}

// unwrap turns an openapi-fetch result into its data, or throws an ApiError for a failed response. An empty
// success (204) has no data and returns undefined.
export function unwrap<D>(result: { data?: D; error?: unknown; response: Response }): D {
  if (result.error !== undefined || !result.response.ok) {
    throw new ApiError(result.response.status, result.error, undefined, parseRetryAfter(result.response.headers.get('Retry-After')));
  }
  return result.data as D;
}
