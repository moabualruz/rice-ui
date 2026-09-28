// Typed OpenAPI client over the served contract. `npm run gen:api` generates schema.d.ts; this file
// owns the shared fetch policy. Helpers in ../api.ts alias their types to those generated schemas.
import createClient from 'openapi-fetch';

import type { paths, components } from './schema';

export type { components };

// client is the typed fetch client over the same-origin API. Callers get path/param/response types
// straight from the contract. The base is the page origin because the client builds a Request, which
// needs an absolute URL outside a browser; fetch is resolved per call so a stubbed or polyfilled
// global is honoured.
export const client = createClient<paths>({
  baseUrl: globalThis.location?.origin ?? '',
  fetch: (req) => globalThis.fetch(req, req.method === 'GET' ? { cache: 'no-store' } : undefined),
});
