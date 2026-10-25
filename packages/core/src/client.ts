// The typed API client factory every Rice product's UI shares. Each product owns its generated OpenAPI
// types (openapi-typescript output, published with the product) and binds them here as the Paths
// parameter, so this package carries no product contract. The fetch policy lives here once: the base URL,
// a bearer token supplied per request, one refresh-and-retry after a 401, an optional timeout, and no HTTP
// caching of reads.
import createClient, { type Client } from 'openapi-fetch';
import { type ApiProblem, normalizeProblem } from './problem.js';
import type { Session } from './session.js';

const responseTokens = new WeakMap<Response, string[]>();
const safeMessage = (message: string, tokens: string[]) => tokens.reduce((text, token) => (token ? text.split(token).join('[redacted]') : text), message);

type Token = string | null | undefined;

export type ProductClientOptions = {
  session?: Session;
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
  const { session, getToken, onUnauthorized, timeoutMs, fetch: custom } = options;
  if (session && (getToken || onUnauthorized)) throw new TypeError('session owns getToken and onUnauthorized');

  async function send(request: Request): Promise<Response> {
    const init: RequestInit = {};
    if (request.method === 'GET' && bypassCache(request.url)) init.cache = 'no-store';
    if (session?.credentials) init.credentials = session.credentials;
    if (timeoutMs !== undefined) init.signal = AbortSignal.any([request.signal, AbortSignal.timeout(timeoutMs)]);
    return (custom ?? globalThis.fetch)(request, Object.keys(init).length > 0 ? init : undefined);
  }

  async function authorize(request: Request) {
    if (session) await session.authorize(request);
    else {
      const token = await getToken?.();
      if (getToken) request.headers.delete('Authorization');
      if (token) request.headers.set('Authorization', `Bearer ${token}`);
    }
    return request.headers.get('Authorization')?.replace(/^Bearer /, '') ?? '';
  }

  return createClient<Paths>({
    baseUrl: options.baseUrl ?? globalThis.location?.origin ?? '',
    fetch: async (request) => {
      const spare = session || onUnauthorized ? request.clone() : undefined;
      let revision = session?.getSnapshot().revision;
      const epoch = session?.getSnapshot().epoch;
      const tokens = [await authorize(request)];
      let response = await send(request);
      if (response.status === 401 && spare) {
        const retry = session
          ? session.getSnapshot().epoch === epoch && session.getSnapshot().state === 'authenticated' && (session.getSnapshot().revision !== revision || (await session.refresh()))
          : (await onUnauthorized?.()) !== false;
        if (retry && (!session || (session.getSnapshot().epoch === epoch && session.getSnapshot().state === 'authenticated'))) {
          revision = session?.getSnapshot().revision;
          tokens.push(await authorize(spare));
          response = await send(spare);
        }
      }
      responseTokens.set(response, tokens);
      if (session && (response.status === 401 || response.status === 403) && revision === session.getSnapshot().revision) {
        const clearing = session.invalidate(response.status === 403 ? 'denied' : 'expired', { status: response.status, body: undefined });
        const failureRevision = session.getSnapshot().revision;
        await clearing;
        const body: unknown = await response
          .clone()
          .json()
          .catch(() => undefined);
        const code = parseApiErrorObject(body)?.code ?? '';
        const state = response.status === 403 ? 'denied' : code.includes('revoked') ? 'revoked' : 'expired';
        const message = safeMessage(parseApiErrorObject(body)?.message ?? `request failed: ${response.status}`, tokens);
        session.recordFailure({ status: response.status, body, message }, failureRevision, state);
      }
      return response;
    },
  });
}

// ApiErrorObject is the normalized error object of the Rice api/v1 conventions (rice-contracts
// schemas/api/v1/error.schema.json, golden fixtures fixtures/api/valid/error-*.json): a class (denied, stale-version,
// not-found, invalid, unavailable-backend, canceled, rate-limited, unsupported, conflict), a stable kebab-case code, a
// message and a correlation id, plus optional hints. Every wire field is read; a field this version does not know is
// kept under extra, so the object survives a round trip (serializeApiErrorObject). requestId, retryAfterSeconds and
// requiredScope are the 0.1.0 names, kept as mirrors of correlationId, retry.afterSeconds and the first requiredScopes entry.
export type ApiErrorObject = {
  class: string;
  code: string;
  message: string;
  // correlationId is required by the contract. It is optional here because an older or non conforming server may omit it.
  correlationId?: string;
  retry?: { retryable: boolean; afterSeconds?: number };
  // retryable mirrors retry.retryable; absent when the server said nothing about retrying.
  retryable?: boolean;
  requiredScopes?: string[];
  currentVersion?: string;
  fields?: { pointer: string; code: string }[];
  // extra holds the wire fields this version does not interpret, unchanged.
  extra?: Record<string, unknown>;
  requestId?: string;
  retryAfterSeconds?: number;
  requiredScope?: string;
};

const text = (value: unknown): string | undefined => (typeof value === 'string' && value !== '' ? value : undefined);
const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const seconds = (value: unknown): number | undefined => (typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : undefined);

// The wire keys parseApiErrorObject interprets: the contract's and the 0.1.0 aliases. Anything else goes to extra.
const KNOWN_KEYS = new Set([
  'class',
  'code',
  'message',
  'correlationId',
  'retry',
  'requiredScopes',
  'currentVersion',
  'fields',
  'correlation_id',
  'request_id',
  'requestId',
  'retry_after_seconds',
  'retryAfterSeconds',
  'required_scope',
  'requiredScope',
]);

// parseApiErrorObject normalizes a failed response body: the object itself or an object under an `error` key. The
// contract's camelCase fields are read, and the 0.1.0 snake_case and request id spellings still are. Anything that has
// no class, code and message (a proxy's HTML page, a plain string) is not an api/v1 error and yields undefined. A known
// field of the wrong type is dropped rather than failing the whole error, because the message and code are still what a
// person needs.
export function parseApiErrorObject(body: unknown): ApiErrorObject | undefined {
  if (!isRecord(body)) return undefined;
  const source = isRecord(body.error) ? body.error : body;
  const [errorClass, code, message] = [text(source.class), text(source.code), text(source.message)];
  if (!errorClass || !code || !message) return undefined;
  const parsed: ApiErrorObject = { class: errorClass, code, message };
  const correlationId = text(source.correlationId) ?? text(source.correlation_id) ?? text(source.request_id) ?? text(source.requestId);
  if (correlationId) {
    parsed.correlationId = correlationId;
    parsed.requestId = correlationId;
  }
  const retry = isRecord(source.retry) ? source.retry : undefined;
  const retryable = typeof retry?.retryable === 'boolean' ? retry.retryable : undefined;
  const afterSeconds = seconds(retry?.afterSeconds) ?? seconds(source.retry_after_seconds) ?? seconds(source.retryAfterSeconds);
  if (retryable !== undefined) {
    parsed.retry = afterSeconds === undefined ? { retryable } : { retryable, afterSeconds };
    parsed.retryable = retryable;
  }
  if (afterSeconds !== undefined) parsed.retryAfterSeconds = afterSeconds;
  const scopes = Array.isArray(source.requiredScopes) ? source.requiredScopes.filter((s): s is string => text(s) !== undefined) : [];
  const legacyScope = text(source.required_scope) ?? text(source.requiredScope);
  if (scopes.length > 0) parsed.requiredScopes = scopes;
  else if (legacyScope) parsed.requiredScopes = [legacyScope];
  if (parsed.requiredScopes) parsed.requiredScope = parsed.requiredScopes[0];
  const currentVersion = text(source.currentVersion);
  if (currentVersion) parsed.currentVersion = currentVersion;
  if (Array.isArray(source.fields)) {
    const fields = source.fields.flatMap((f) =>
      isRecord(f) && typeof f.pointer === 'string' && typeof f.code === 'string' && f.code !== '' ? [{ pointer: f.pointer, code: f.code }] : [],
    );
    if (fields.length > 0) parsed.fields = fields;
  }
  // Object.fromEntries defines own properties, so a hostile "__proto__" key stays data and never changes a prototype.
  const extra = Object.fromEntries(Object.entries(source).filter(([key]) => !KNOWN_KEYS.has(key)));
  if (Object.keys(extra).length > 0) parsed.extra = extra;
  return parsed;
}

// serializeApiErrorObject writes a parsed error back as the contract's wire object: the contract's fields, then the
// unknown ones from extra. A body that conforms to the schema comes back as the same JSON value.
export function serializeApiErrorObject(error: ApiErrorObject): Record<string, unknown> {
  const wire: Record<string, unknown> = { ...error.extra, class: error.class, code: error.code, message: error.message };
  if (error.correlationId !== undefined) wire.correlationId = error.correlationId;
  if (error.retry !== undefined) wire.retry = error.retry;
  if (error.requiredScopes !== undefined) wire.requiredScopes = error.requiredScopes;
  if (error.currentVersion !== undefined) wire.currentVersion = error.currentVersion;
  if (error.fields !== undefined) wire.fields = error.fields;
  return wire;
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
  readonly problem?: ApiProblem;
  readonly retryAfterMs?: number;
  // retryable is the server's own word (error.retry.retryable); absent when it said nothing, so useLoad falls back to the status.
  readonly retryable?: boolean;
  constructor(status: number, body?: unknown, message?: string, retryAfterMs?: number) {
    const error = parseApiErrorObject(body);
    const problem = normalizeProblem(body);
    super(message ?? error?.message ?? problem?.detail ?? problem?.title ?? `request failed: ${status}`);
    this.name = 'ApiError';
    this.status = status;
    this.body = body;
    if (error) this.error = error;
    if (problem) this.problem = problem;
    if (error?.retryable !== undefined) this.retryable = error.retryable;
    const hint = retryAfterMs ?? (error?.retryAfterSeconds !== undefined ? error.retryAfterSeconds * 1000 : undefined);
    if (hint !== undefined) this.retryAfterMs = hint;
  }
}

// unwrap turns an openapi-fetch result into its data, or throws an ApiError for a failed response. An empty
// success (204) has no data and returns undefined.
export function unwrap<D>(result: { data?: D; error?: unknown; response: Response }): D {
  if (result.error !== undefined || !result.response.ok) {
    const message =
      parseApiErrorObject(result.error)?.message ?? normalizeProblem(result.error)?.detail ?? normalizeProblem(result.error)?.title ?? `request failed: ${result.response.status}`;
    throw new ApiError(
      result.response.status,
      result.error,
      safeMessage(message, responseTokens.get(result.response) ?? []),
      parseRetryAfter(result.response.headers.get('Retry-After')),
    );
  }
  return result.data as D;
}
