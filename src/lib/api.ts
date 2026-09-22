// Typed client for the rice-observe REST face. The generated openapi-fetch client lives in
// ./api/client.ts (types straight from the served contract); these ergonomic helpers wrap it. The
// SchemaItem drift check below fails tsc if the Go-side Item ever diverges from this hand-written one.
import type { SchemaItem, SchemaFleetHealth } from './api/client';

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

// getKind lists every node of one kind in scope via the order op (prerequisites first), so one loader
// serves every Entities and Fleet entry in the rail.
export async function getKind(kind: string, scope = ''): Promise<Item[]> {
  const q = new URLSearchParams({ kind });
  if (scope) q.set('scope', scope);
  const res = await fetch(`/api/order?${q}`);
  if (!res.ok) throw new Error(`${kind} request failed: ${res.status}`);
  const body = (await res.json()) as { ordered?: Item[] | null; cyclic?: Item[] | null };
  return [...(body.ordered ?? []), ...(body.cyclic ?? [])];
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

export type Related = { rel: string; item: Item };
export type Context = { item: Item; blockers: Item[]; related: Related[] };

// getContext fetches the task-shaped packet for one node: the item, its transitive blockers, and its
// linked neighbours (deps/ADRs/plans) - the "what to do, what blocks it, what to gather" view.
export async function getContext(id: string): Promise<Context> {
  const res = await fetch(`/api/context/${encodeURIComponent(id)}`);
  if (!res.ok) throw new Error(`context request failed: ${res.status}`);
  return (await res.json()) as Context;
}

export type GraphEdge = { src: string; dst: string; rel: string };
export type Graph = { root: string; depth: number; nodes: Item[]; edges: GraphEdge[] };

// getGraph fetches the connected subgraph within `depth` hops of a node id, for the graph explorer.
export async function getGraph(id: string, depth = 1): Promise<Graph> {
  const res = await fetch(`/api/graph?id=${encodeURIComponent(id)}&depth=${depth}`);
  if (!res.ok) throw new Error(`graph request failed: ${res.status}`);
  return (await res.json()) as Graph;
}

// VMMatrix mirrors the VictoriaMetrics/Prometheus range-query response the Fleet chart consumes.
export type VMMatrix = {
  data: { result: { metric: Record<string, string>; values: [number, string][] }[] };
};

// getMetricsRange fetches a time-series range query through the server's read-only VictoriaMetrics
// proxy (/api/metrics/query_range). With no metrics backend configured the server answers 503 and the
// chart shows that error instead of failing silently.
export async function getMetricsRange(query = 'up'): Promise<VMMatrix> {
  const res = await fetch(`/api/metrics/query_range?query=${encodeURIComponent(query)}`);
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
};

// getReleasePlan fetches the readiness rollup (snapshot burndown) for a Release id.
export async function getReleasePlan(id: string): Promise<ReleasePlan> {
  const res = await fetch(`/api/release/${encodeURIComponent(id)}`);
  if (!res.ok) throw new Error(`release request failed: ${res.status}`);
  return (await res.json()) as ReleasePlan;
}

export type SourceInfo = { name: string; kind: string; repo: string };
export type Settings = {
  mode: string;
  isolation: string;
  addr: string;
  storePath: string;
  sources: SourceInfo[];
};

// getConfig fetches the running configuration (no secret values) for the Config view.
export async function getConfig(): Promise<Settings> {
  const res = await fetch('/api/config');
  if (!res.ok) throw new Error(`config request failed: ${res.status}`);
  return (await res.json()) as Settings;
}

// DepStatus is one capability's resolved backend (GET /api/deps): the configured mode and the choice.
export type DepStatus = { capability: string; mode: string; chosen: string; external: boolean };

// getDeps fetches which backend each capability uses (the same report as `rice-observe doctor`).
export async function getDeps(): Promise<DepStatus[]> {
  const res = await fetch('/api/deps');
  if (!res.ok) throw new Error(`deps request failed: ${res.status}`);
  return ((await res.json()) as { deps?: DepStatus[] }).deps ?? [];
}
