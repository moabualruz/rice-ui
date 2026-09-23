// pathOf reads the path and query a fetch stub was called with, whether the caller passed a URL string
// (raw fetch) or a Request (the typed openapi-fetch client), so stubs match both the same way.
export function pathOf(input: RequestInfo | URL): string {
  const u = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url, 'http://localhost');
  return u.pathname + u.search;
}
