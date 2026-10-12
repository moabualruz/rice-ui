// The typed API client factory every Rice product's UI shares. Each product owns its generated OpenAPI
// types (openapi-typescript output, published with the product) and binds them here as the Paths
// parameter, so this package carries no product contract. The fetch policy lives here once: the base URL,
// a bearer token supplied per request, and no HTTP caching of reads.
import createClient, { type Client } from 'openapi-fetch';

export type ProductClientOptions = {
  // baseUrl is the API origin. It defaults to the page origin (same-origin web); native and Tauri pass the
  // product's server URL. The client builds a Request, which needs an absolute URL outside a browser.
  baseUrl?: string;
  // getToken supplies the bearer token for each request: from a cookie-less web session, secure storage on
  // native, or the Tauri keychain. Return nothing to send the request unauthenticated.
  getToken?: () => string | null | undefined | Promise<string | null | undefined>;
  // fetch replaces the global fetch (tests, React Native polyfills). It is resolved per call, so a stubbed
  // or polyfilled global is honoured when none is given.
  fetch?: (request: Request, init?: RequestInit) => Promise<Response>;
};

// createProductClient is the openapi-fetch client over a product's generated paths.
export function createProductClient<Paths extends object>(options: ProductClientOptions = {}): Client<Paths> {
  const { getToken, fetch: custom } = options;
  const client = createClient<Paths>({
    baseUrl: options.baseUrl ?? globalThis.location?.origin ?? '',
    fetch: (request) => (custom ?? globalThis.fetch)(request, request.method === 'GET' ? { cache: 'no-store' } : undefined),
  });
  if (getToken) {
    client.use({
      async onRequest({ request }) {
        const token = await getToken();
        if (token) request.headers.set('Authorization', `Bearer ${token}`);
        return request;
      },
    });
  }
  return client;
}

// ApiError is a failed response as an Error: the status drives useLoad's retry decision, the body is
// whatever the product's error object was.
export class ApiError extends Error {
  readonly status: number;
  readonly body: unknown;
  constructor(status: number, body?: unknown, message = `request failed: ${status}`) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.body = body;
  }
}

// unwrap turns an openapi-fetch result into its data, or throws an ApiError for a failed response. An empty
// success (204) has no data and returns undefined.
export function unwrap<D>(result: { data?: D; error?: unknown; response: Response }): D {
  if (result.error !== undefined || !result.response.ok) throw new ApiError(result.response.status, result.error);
  return result.data as D;
}
