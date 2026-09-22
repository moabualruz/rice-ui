// Typed OpenAPI client generated from the served contract. schema.d.ts is produced by
// `npm run gen:api` off `rice-observe openapi` (the single source of truth, ADR-0002), so the client
// and the Go routes can never silently drift. The helpers in ../api.ts call it and alias their types
// to these generated schemas.
import createClient from 'openapi-fetch';

import type { paths, components } from './schema';

export type { components };

// client is the typed fetch client over the same-origin API. Callers get path/param/response types
// straight from the contract. The base is the page origin because the client builds a Request, which
// needs an absolute URL outside a browser; fetch is resolved per call so a stubbed or polyfilled
// global is honoured.
export const client = createClient<paths>({
  baseUrl: globalThis.location?.origin ?? '',
  fetch: (req) => globalThis.fetch(req),
});
