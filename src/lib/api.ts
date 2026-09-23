// Typed client for the rice-observe REST face. The generated openapi-fetch client lives in
// ./api/client.ts (types straight from the served contract); these ergonomic helpers wrap it. The
// SchemaItem drift check below fails tsc if the Go-side Item ever diverges from this hand-written one.
import type { SchemaItem, SchemaFleetHealth, SchemaRelated, SchemaDocLink, SchemaEvent } from './api/client';
import type { components } from './api/schema';

export type Item = {
  id: string;
  kind: string;
  title: string;
  status: string;
  blockedBy: number;
  unblocks: number;
  assignee?: string;
  priority?: string;
  createdAt?: string;
};

// Compile-time proof that Item and the contract's Item are mutually assignable. If a Go field is
// added/renamed and the schema is regenerated, one of these assignments stops type-checking.
type AssertEqual<A extends B, B extends C, C = A> = true;
const _itemMatchesContract: AssertEqual<Item, SchemaItem> = true;
void _itemMatchesContract;

// listOp fetches any Item[]-returning list op (frontier, failures, incidents, adapters, releases),
// optionally scoped. All of them share the `{items}` envelope, so one function serves every view (DRY).
export async function listOp(op: string, scope = ''): Promise<Item[]> {
  const q = scope ? `?scope=${encodeURIComponent(scope)}` : '';
  const res = await fetch(`/api/${op}${q}`);
  if (!res.ok) throw new Error(`${op} request failed: ${res.status}`);
  const body = (await res.json()) as { items?: Item[] };
  return body.items ?? [];
}

export type Order = { ordered: Item[]; cyclic: Item[] };

// getOrder fetches one kind in execution/merge order (prerequisites first) plus any items stuck in a cycle.
export async function getOrder(kind: string, scope = ''): Promise<Order> {
  const q = new URLSearchParams({ kind });
  if (scope) q.set('scope', scope);
  const res = await fetch(`/api/order?${q}`);
  if (!res.ok) throw new Error(`${kind} request failed: ${res.status}`);
  const body = (await res.json()) as { ordered?: Item[] | null; cyclic?: Item[] | null };
  return { ordered: body.ordered ?? [], cyclic: body.cyclic ?? [] };
}

// getKind lists every node of one kind in scope via the order op, so one loader serves every Entities
// and Fleet entry in the rail.
export async function getKind(kind: string, scope = ''): Promise<Item[]> {
  const o = await getOrder(kind, scope);
  return [...o.ordered, ...o.cyclic];
}

// Scope is shared by every view and survives reloads (docs/design/od/unified/DESIGN.md "Scope").
export const loadScope = () => localStorage.getItem('rice.scope') ?? '';
export const saveScope = (scope: string) => localStorage.setItem('rice.scope', scope);

// getFrontier fetches the open, unblocked work, optionally scoped to a workspace or repo.
export const getFrontier = (scope = '') => listOp('frontier', scope);
export const getFailures = (scope = '') => listOp('failures', scope);
export const getIncidents = (scope = '') => listOp('incidents', scope);
export const getAdapters = (scope = '') => listOp('adapters', scope);
export const getReleases = (scope = '') => listOp('releases', scope);

// Related is a neighbour by a typed edge in either direction: out means item -rel-> neighbour, in means
// neighbour -rel-> item (the PR that implements it, the Plan that documents it).
export type Related = { rel: string; dir: 'out' | 'in'; item: Item };
// DocLink is an external document hung off the node (payload links[] annotation, http(s) only).
export type DocLink = { url: string; title?: string; source?: string; addedBy?: string };
// source names the Source a mirrored item syncs from; it owns the item's title, status, priority and
// assignee, so those are edited there, not here (ADR-0018). Absent for items rice-observe owns.
export type Context = { item: Item; blockers: Item[]; related: Related[]; links: DocLink[]; source?: string };
const _relatedMatchesContract: AssertEqual<Related, SchemaRelated> = true;
const _docLinkMatchesContract: AssertEqual<DocLink, SchemaDocLink> = true;
void _relatedMatchesContract;
void _docLinkMatchesContract;
// DONE_STATUSES mirrors graph.DoneStatuses (the Go owner): a node in one of them is done and no longer
// blocks; every other status is outstanding work.
export const DONE_STATUSES = ['resolved', 'done', 'closed', 'merged', 'released', 'cancelled'];
export const isDone = (status: string) => DONE_STATUSES.includes(status.toLowerCase());

// getContext fetches the task-shaped packet for one node: the item, its transitive blockers, and its
// linked neighbours (deps/ADRs/plans) - the "what to do, what blocks it, what to gather" view.
export async function getContext(id: string): Promise<Context> {
  const res = await fetch(`/api/context/${encodeURIComponent(id)}`);
  if (!res.ok) throw new Error(`context request failed: ${res.status}`);
  return (await res.json()) as Context;
}

export type GraphEdge = { src: string; dst: string; rel: string };
export type Graph = { root: string; depth: number; nodes: Item[]; edges: GraphEdge[] };

// searchItems runs the full-text search op (title or id), optionally within a scope, for the palette.
export async function searchItems(q: string, scope = ''): Promise<Item[]> {
  const params = new URLSearchParams({ q });
  if (scope) params.set('scope', scope);
  const res = await fetch(`/api/search?${params}`);
  if (!res.ok) throw new Error(`search failed: ${res.status}`);
  return ((await res.json()) as { items: Item[] | null }).items ?? [];
}

// getGraph fetches the connected subgraph within `depth` hops of a node id, for the graph explorer.
export async function getGraph(id: string, depth = 1): Promise<Graph> {
  const res = await fetch(`/api/graph?id=${encodeURIComponent(id)}&depth=${depth}`);
  if (res.status === 404) throw new Error(`No node with id "${id}".`);
  if (!res.ok) throw new Error(`graph request failed: ${res.status}`);
  return (await res.json()) as Graph;
}

// VMMatrix mirrors the VictoriaMetrics/Prometheus range-query response the Fleet chart consumes.
export type VMMatrix = {
  data: { result: { metric: Record<string, string>; values: [number, string][] }[] };
};

// getMetricsRange fetches a time-series range query through the server's read-only VictoriaMetrics
// proxy (/api/metrics/query_range). With no metrics backend configured the server answers 503, surfaced
// as MetricsNotConfigured so the view can say how to configure one rather than show a failure.
export class MetricsNotConfigured extends Error {
  constructor() {
    super('no metrics backend configured');
  }
}

export async function getMetricsRange(query = 'up'): Promise<VMMatrix> {
  const res = await fetch(`/api/metrics/query_range?query=${encodeURIComponent(query)}`);
  if (res.status === 503) throw new MetricsNotConfigured();
  if (!res.ok) throw new Error(`metrics request failed: ${res.status}`);
  return (await res.json()) as VMMatrix;
}

// FleetHealth is the contract's fleet op result (machines, runners, queue depth, unhealthy set).
export type FleetHealth = SchemaFleetHealth;

// getFleetHealth fetches the graph-backed fleet rollup; it needs no metrics backend.
export async function getFleetHealth(): Promise<FleetHealth> {
  const res = await fetch('/api/fleet');
  if (!res.ok) throw new Error(`fleet request failed: ${res.status}`);
  return (await res.json()) as FleetHealth;
}

export type ReleasePlan = {
  release: Item;
  status: string;
  total: number;
  done: number;
  open: number;
  shippable: boolean;
  remaining: Item[];
  contents: Item[];
  notes: { section: string; items: Item[] }[]; // Keep a Changelog sections (Added, Changed, Fixed)
  supersedes: Item[]; // the version history, newest first
  version?: string;
  nextVersion?: string; // the SemVer the notes imply over the prior release
  changelog: string; // Keep a Changelog markdown
};

// getReleasePlan fetches the readiness rollup (snapshot burndown) for a Release id.
export async function getReleasePlan(id: string): Promise<ReleasePlan> {
  const res = await fetch(`/api/release/${encodeURIComponent(id)}`);
  if (!res.ok) throw new Error(`release request failed: ${res.status}`);
  return (await res.json()) as ReleasePlan;
}

// Settings is the contract's config shape, used directly: PUT /api/config takes back exactly what GET
// served, so a hand-written copy that lagged the Go side would drop fields on save.
export type Settings = components['schemas']['Settings'];
export type SourceInfo = components['schemas']['Source'];
// SavedView is one config `views:` entry: a list op with an optional pinned scope and kind and a preset
// status filter (research 22: saved views are config).
export type SavedView = components['schemas']['View'];

// getConfig fetches the running configuration (no secret values) for the Config view.
export async function getConfig(): Promise<Settings> {
  const res = await fetch('/api/config');
  if (!res.ok) throw new Error(`config request failed: ${res.status}`);
  return (await res.json()) as Settings;
}

// DepStatus is one capability's resolved backend (GET /api/deps): the configured mode, the choice the
// runtime was wired from, and why (the contract's deps Status).
export type DepStatus = components['schemas']['Status'];

// getDeps fetches which backend each capability uses (the same report as `rice-observe doctor`).
export async function getDeps(): Promise<DepStatus[]> {
  const res = await fetch('/api/deps');
  if (!res.ok) throw new Error(`deps request failed: ${res.status}`);
  return ((await res.json()) as { deps?: DepStatus[] }).deps ?? [];
}

// Mutation is one graph write in a POST /api/mutate batch (service.Mutation).
export type Mutation = {
  op: 'upsert-node' | 'add-edge' | 'remove-edge' | 'set-status' | 'merge-payload';
  id?: string;
  kind?: string;
  title?: string;
  status?: string;
  payload?: string;
  src?: string;
  dst?: string;
  rel?: string;
};

// mutate applies one atomic batch of graph writes; a failed batch throws with the server's detail.
export async function mutate(mutations: Mutation[]): Promise<{ applied: number }> {
  const res = await fetch('/api/mutate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ mutations }),
  });
  if (!res.ok) throw new Error(`mutate failed: ${res.status} ${await res.text()}`);
  return (await res.json()) as { applied: number };
}

// ChangeEvent is one change-log entry: actor is the Person that made it (absent for the system), nodes
// are the node ids it touched.
export type ChangeEvent = { id: number; ts: string; kind: string; summary: string; actor?: string; nodes?: string[] | null };
const _eventMatchesContract: AssertEqual<ChangeEvent, SchemaEvent> = true;
void _eventMatchesContract;

// getEvents fetches the change log, newest first, optionally one node's history or one actor's trail.
export async function getEvents(limit = 50, filter: { node?: string; actor?: string } = {}): Promise<ChangeEvent[]> {
  const q = new URLSearchParams({ limit: String(limit) });
  if (filter.node) q.set('node', filter.node);
  if (filter.actor) q.set('actor', filter.actor);
  const res = await fetch(`/api/events?${q}`);
  if (!res.ok) throw new Error(`events request failed: ${res.status}`);
  return ((await res.json()) as { events?: ChangeEvent[] | null }).events ?? [];
}

// putConfig persists settings through the bearer-guarded PUT /api/config, which patches the file: only
// the keys sent are replaced. The token is passed per call and never stored.
export async function putConfig(cfg: Partial<Settings>, token: string): Promise<Settings> {
  const res = await fetch('/api/config', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(cfg),
  });
  if (!res.ok) throw new Error(`config save failed: ${res.status} ${(await res.text()).trim()}`);
  return (await res.json()) as Settings;
}


// watch subscribes to the server's change stream (GET /api/watch, Server-Sent Events) and calls onEvent
// for every change-log event. Events are unnamed (the kind is inside the data), so one onmessage
// handler sees every kind, including ones added later. No-op where EventSource is missing (tests).
export function watch(onEvent: () => void): () => void {
  if (typeof EventSource === 'undefined') return () => {};
  const es = new EventSource('/api/watch');
  es.onmessage = () => onEvent();
  return () => es.close();
}
