// Typed OpenAPI client generated from the served contract. schema.d.ts is produced by
// `npm run gen:api` off `rice-observe openapi` (the single source of truth, ADR-0002), so the client
// and the Go routes can never silently drift. The hand-written helpers in ../api.ts delegate their
// shapes to these generated types (see the SchemaItem drift check there).
import createClient from 'openapi-fetch';

import type { paths, components } from './schema';

// client is the typed fetch client over the same-origin API. Callers get path/param/response types
// straight from the contract.
export const client = createClient<paths>({ baseUrl: '' });

// SchemaItem is the contract's Item shape; ../api.ts asserts its hand-written Item stays assignable
// to and from this, so a Go-side field change breaks tsc until the client is regenerated.
export type SchemaItem = components['schemas']['Item'];

// SchemaRelated and SchemaDocLink are the contract's context-packet parts, drift-checked like SchemaItem.
export type SchemaRelated = components['schemas']['Related'];
export type SchemaDocLink = components['schemas']['DocLink'];

// SchemaEvent is the contract's change-log entry, drift-checked against ChangeEvent.
export type SchemaEvent = components['schemas']['Event'];

// SchemaFleetHealth is the contract's fleet op shape, used directly (no hand-written copy to drift).
export type SchemaFleetHealth = components['schemas']['FleetHealth'];
