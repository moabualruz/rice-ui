// Typed client for the rice-observe REST face. Every helper below goes through the generated
// openapi-fetch client (./api/client.ts), and every object type is an alias of the served contract's
// schema, so any Go-side route or shape change breaks tsc until the client is regenerated (ADR-0002).
// No helper uses raw fetch; only the SSE watch stream bypasses the client, because EventSource reads it.
import { client, type components } from './api/client';
import { setLiveConnected } from './live';

type S = components['schemas'];
// Filled drops the contract's `| null` from list fields (Go encodes an empty slice as null); the helpers
// fill those lists with [] so no view null-checks them.
type Filled<T> = { [K in keyof T]: Exclude<T[K], null> };

export type Item = S['Item'];
export type Order = Filled<S['Order']>;
// Related is a neighbour by a typed edge in either direction: out means item -rel-> neighbour, in means
// neighbour -rel-> item (the PR that implements it, the Plan that documents it).
export type Related = S['Related'];
// DocLink is an external document hung off the node (payload links[] annotation, http(s) only).
export type DocLink = S['DocLink'];
// Context.source names the Source a mirrored item syncs from; it owns the item's title, status,
// priority and assignee, so those are edited there, not here (ADR-0018). Absent for items rice-observe owns.
export type Context = Filled<S['Context']> & {
  stackTrace: NonNullable<S['Context']['stackTrace']>;
};
export type GraphEdge = S['GraphEdge'];
export type Graph = Filled<S['Graph']>;
// NoteSection is one Keep a Changelog section of release notes: the shipped items filed under it, or
// the entries a mirrored release's body lists under that heading.
export type NoteSection = Filled<S['NoteSection']>;
export type ReleasePlan = Omit<Filled<S['ReleasePlan']>, 'notes'> & { notes: NoteSection[] };
export type Stats = Filled<Omit<S['Stats'], 'sourceExpiries'>> & Pick<S['Stats'], 'sourceExpiries'>;
export type PublicStatus = Omit<S['PublicStatus'], 'services' | 'incidents'> & {
  services: NonNullable<S['PublicStatus']['services']>;
  incidents: NonNullable<S['PublicStatus']['incidents']>;
};
export type FleetHealth = S['FleetHealth'];
export type RunnerInfo = S['RunnerInfo'];
// PipelineRuns is one CI workflow's recent history: its latest runs, newest first.
export type PipelineRuns = S['PipelineRuns'];
// Settings is the contract's config shape: PUT /api/config takes back exactly what GET served, so a
// hand-written copy that lagged the Go side would drop fields on save. Sources carry every field.
export type SourceInfo = S['Source'];
export type Settings = Filled<S['Settings']>;
// WorkspaceDef is one config `workspaces:` entry (ADR-0028): a name, repository globs and/or a
// superproject, an optional tenant.
export type WorkspaceDef = S['Workspace'];
// SavedView is one config `views:` entry: a list op with an optional pinned scope and kind and a preset
// status filter (research 22: saved views are config).
export type SavedView = S['View'];
export type DepStatus = S['Status'];
// ChangeEvent is one change-log entry: actor is the Person that made it (absent for the system), nodes
// are the node ids it touched.
export type ChangeEvent = S['Event'];
// WatchMessage is one versioned durable event flattened into GET /api/watch's SSE frame.
export type WatchMessage = ChangeEvent & { schemaVersion: number; cursor: number };
// Relation is an edge relation mutate writes (the contract's Relation enum, service.MutateRels); any
// other is refused with a 400, so a list of relations to offer is typed by it.
export type Relation = S['Relation'];
// Mutation narrows the contract's free-text op to the ops the server accepts (service.Mutation).
export type Mutation = S['Mutation'] & {
  op: 'upsert-node' | 'add-edge' | 'remove-edge' | 'set-status' | 'merge-payload';
};

// data unwraps one typed-client call: the parsed body, or an Error naming the request and its status.
async function data<T>(call: Promise<{ data?: T; response: Response }>, what: string): Promise<T> {
  const { data, response } = await call;
  if (!response.ok || data === undefined) throw new Error(`${what} request failed: ${response.status}`);
  return data;
}

// getPublicStatus fetches the anonymous, operator-allowlisted status view.
export async function getPublicStatus(signal?: AbortSignal): Promise<PublicStatus> {
  const status = await data(client.GET('/api/status/public', { signal }), 'public status');
  return { ...status, services: status.services ?? [], incidents: status.incidents ?? [] };
}

// scoped is the optional scope query: an empty scope means everything and is left off the URL.
const scoped = (scope: string) => (scope ? { scope } : {});

// ListOp is every Item[]-returning list op (frontier, failures, incidents, adapters, releases). All of
// them share the `{items}` envelope and the scope query, so one function serves every view (DRY).
export type ListOp = 'frontier' | 'failures' | 'incidents' | 'adapters' | 'releases';

// listOp fetches one list op, optionally scoped.
export async function listOp(op: ListOp, scope = ''): Promise<Item[]> {
  const body = await data(client.GET(`/api/${op}`, { params: { query: scoped(scope) } }), op);
  return body.items ?? [];
}

// getOrder fetches one kind in execution/merge order (prerequisites first) plus any items stuck in a cycle.
export async function getOrder(kind: string, scope = ''): Promise<Order> {
  const body = await data(client.GET('/api/order', { params: { query: { kind, ...scoped(scope) } } }), kind);
  return { ...body, ordered: body.ordered ?? [], cyclic: body.cyclic ?? [] };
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

// DONE_STATUSES mirrors graph.DoneStatuses (the Go owner): a node in one of them is done and no longer
// blocks; every other status is outstanding work.
export const DONE_STATUSES = ['resolved', 'done', 'closed', 'merged', 'released', 'cancelled'];
export const isDone = (status: string) => DONE_STATUSES.includes(status.toLowerCase());

// getContext fetches the task-shaped packet for one node: the item, its transitive blockers, and its
// linked neighbours (deps/ADRs/plans) - the "what to do, what blocks it, what to gather" view.
export async function getContext(id: string): Promise<Context> {
  const body = await data(client.GET('/api/context/{id}', { params: { path: { id } } }), 'context');
  return {
    ...body,
    blockers: body.blockers ?? [],
    related: body.related ?? [],
    links: body.links ?? [],
    steps: body.steps ?? [],
    gather: body.gather ?? [],
    stackTrace: (body as Context).stackTrace ?? [],
    enrichments: body.enrichments ?? [],
  };
}

// searchItems runs the full-text search op (title or id), optionally within a scope, for the palette.
export async function searchItems(q: string, scope = ''): Promise<Item[]> {
  const body = await data(client.GET('/api/search', { params: { query: { q, ...scoped(scope) } } }), 'search');
  return body.items ?? [];
}

// ScoredItem is one similar-op hit: the item and its cosine score (-1 to 1).
export type ScoredItem = S['ScoredItem'];
export class SimilarityNotConfigured extends Error {
  readonly retryable = false;

  constructor() {
    super('similar request failed: 503');
    this.name = 'SimilarityNotConfigured';
  }
}

// getSimilar lists the k items most semantically similar to a node (GET /api/similar). It fails with
// a 503 when the deployment has no embedding backend.
export async function getSimilar(id: string, k = 8): Promise<ScoredItem[]> {
  const { data: body, error, response } = await client.GET('/api/similar', { params: { query: { id, k } } });
  if (response.status === 503 && error?.detail === 'similar: embedding backend not configured') throw new SimilarityNotConfigured();
  if (!response.ok || body === undefined) throw new Error(`similar request failed: ${response.status}`);
  return body.items ?? [];
}

// getGraph fetches the connected subgraph within `depth` hops of a node id, for the graph explorer.
export async function getGraph(id: string, depth = 1): Promise<Graph> {
  const { data: body, response } = await client.GET('/api/graph', { params: { query: { id, depth } } });
  if (response.status === 404) throw new Error(`No node with id "${id}".`);
  if (!body) throw new Error(`graph request failed: ${response.status}`);
  return { ...body, nodes: body.nodes ?? [], edges: body.edges ?? [] };
}

// getScopeGraph is the scope overview (GET /api/graph with no id): every node in scope and the edges
// among them, only of the given relations when any are named; with limit, only the limit most
// connected nodes (degree over the dependency relations).
export async function getScopeGraph(scope = '', rels: string[] = [], limit = 0): Promise<Graph> {
  const query = { ...scoped(scope), ...(rels.length ? { rel: rels.join(',') } : {}), ...(limit ? { limit } : {}) };
  const body = await data(client.GET('/api/graph', { params: { query } }), 'graph');
  return { ...body, nodes: body.nodes ?? [], edges: body.edges ?? [] };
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

// The window is explicit (the last rangeSec seconds at stepSec resolution): a range query without one
// leaves the span to the backend's defaults.
export async function getMetricsRange(query = 'up', rangeSec = 3600, stepSec = 60): Promise<VMMatrix> {
  const end = Math.floor(Date.now() / 1000);
  const range = { query, start: String(end - rangeSec), end: String(end), step: String(stepSec) };
  const { data: body, response } = await client.GET('/api/metrics/query_range', { params: { query: range } });
  if (response.status === 503) throw new MetricsNotConfigured();
  if (!response.ok || !body) throw new Error(`metrics request failed: ${response.status}`);
  // The contract types the proxied body as an open object: it is the backend's own range-query JSON.
  return body as unknown as VMMatrix;
}

// getStats fetches the scope's graph counts (frontier, blocked, open work, by kind, by status) for the
// dashboard tiles and bars and the rail's counts; it needs no metrics backend.
export async function getStats(scope = ''): Promise<Stats> {
  const body = await data(client.GET('/api/stats', { params: { query: scoped(scope) } }), 'stats');
  return {
    ...body,
    openWork: body.openWork ?? [],
    byScope: body.byScope ?? [],
    byKind: body.byKind ?? [],
    byStatus: body.byStatus ?? [],
    errorBudgets: body.errorBudgets ?? [],
    staleSources: body.staleSources ?? [],
  };
}

// countOf reads one label's count from a stats breakdown (0 when absent).
export const countOf = (counts: Stats['byKind'], label: string) => counts.find((c) => c.label === label)?.n ?? 0;

// getFleetHealth fetches the graph-backed fleet rollup; it needs no metrics backend.
export const getFleetHealth = () => data(client.GET('/api/fleet'), 'fleet');

// getReleasePlan fetches the readiness rollup (snapshot burndown) and release notes for a Release id.
export async function getReleasePlan(id: string): Promise<ReleasePlan> {
  const body = await data(client.GET('/api/release/{id}', { params: { path: { id } } }), 'release');
  return {
    ...body,
    remaining: body.remaining ?? [],
    contents: body.contents ?? [],
    notes: (body.notes ?? []).map((n) => ({ ...n, items: n.items ?? [], entries: n.entries ?? [] })),
    supersedes: body.supersedes ?? [],
  };
}

// getConfig fetches the running configuration (no secret values) for the Config view.
export async function getConfig(): Promise<Settings> {
  return filledSettings(await data(client.GET('/api/config'), 'config'));
}

const filledSettings = (body: S['Settings']): Settings => ({
  ...body,
  sources: body.sources ?? [],
  slos: body.slos ?? [],
  views: body.views ?? [],
  workspaces: body.workspaces ?? [],
  defaultWorkspaces: body.defaultWorkspaces ?? [],
});

// getDeps fetches which backend each capability uses (the same report as `rice-observe doctor`).
export async function getDeps(): Promise<DepStatus[]> {
  return (await data(client.GET('/api/deps'), 'deps')).deps ?? [];
}

// reason is the readable refusal in a failed call's error model: each errors[].message (a cycle, a
// source-owned field, a claim held by someone else) before the generic detail ("mutation failed").
type Problem = { detail?: string; errors?: { message?: string }[] | null } | undefined;
export const reason = (error: Problem) =>
  (error?.errors ?? []).map((e) => e.message).filter(Boolean).join('; ') || error?.detail || JSON.stringify(error);

// mutate applies one atomic batch of graph writes; a refused batch throws with the server's reason.
export async function mutate(mutations: Mutation[]): Promise<{ applied: number }> {
  const { data: body, error, response } = await client.POST('/api/mutate', { body: { mutations } });
  if (!body) throw new Error(`mutate failed: ${response.status} ${reason(error)}`);
  return { applied: body.applied };
}

// scaffold creates one work node (an Issue unless kind says otherwise), optionally part-of a project or
// workspace, implementing a plan or targeting a release; a refused request throws with the reason.
export async function scaffold(req: S['ScaffoldRequest']): Promise<S['MutateResult']> {
  const { data: body, error, response } = await client.POST('/api/scaffold', { body: req });
  if (!body) throw new Error(`create failed: ${response.status} ${reason(error)}`);
  return body;
}

// declareIncident opens an Incident (what is degraded, a severity, the affected nodes).
export async function declareIncident(req: { id: string; title: string; severity: string; occursIn?: string[] }): Promise<Item> {
  const { data: body, error, response } = await client.POST('/api/incidents', { body: { action: 'declare', ...req } });
  if (!body) throw new Error(`declare failed: ${response.status} ${reason(error)}`);
  return body;
}

// gate asks the release gate whether a Release may be promoted at a health scalar: promote when health
// is at or above minHealth, else rollback.
export async function gate(release: string, health: number, minHealth: number): Promise<S['GateResult']> {
  const { data: body, error, response } = await client.POST('/api/release/gate', { body: { release, health, minHealth } });
  if (!body) throw new Error(`gate failed: ${response.status} ${reason(error)}`);
  return body;
}

export type Whoami = S['Whoami'];
export type Series = S['Series'];
export type Access = S['Access'];
export type SourcesReport = S['SourcesReport'];

// whoami names the caller: the person every write is attributed to, how it was established, and the
// scopes it belongs to.
export const whoami = () => data(client.GET('/api/whoami'), 'whoami');

// grab claims the top ready item in scope for the caller (solo mode may name the claimer) and returns
// it with its lease; nothing ready is a 404.
export async function grab(scope = '', claimer = ''): Promise<S['GrabResult']> {
  const { data: body, error, response } = await client.POST('/api/grab', { body: { ...(scope ? { scope } : {}), ...(claimer ? { claimer } : {}) } });
  if (response.status === 404) throw new Error('Nothing is ready to grab in this scope.');
  if (!body) throw new Error(`grab failed: ${response.status} ${reason(error)}`);
  return body;
}

// getSeries is the dashboards' weekly history (4, 12 or 26 weeks) for a scope.
export const getSeries = (scope = '', weeks: 4 | 12 | 26 = 12) => data(client.GET('/api/stats/series', { params: { query: { ...scoped(scope), weeks } } }), 'series');

// getPipelineRuns lists each pipeline's last runs (newest first) in a scope.
export const getPipelineRuns = (scope = '', runs = 5) =>
  data(client.GET('/api/pipelines/runs', { params: { query: { ...scoped(scope), runs } } }), 'pipeline runs').then((b) => b.pipelines ?? []);

// getAccess lists the grants and teams on a scope the caller may see.
export const getAccess = (scope = '') => data(client.GET('/api/access', { params: { query: scoped(scope) } }), 'access');

// getSources reports each configured source's sync health and the shared forge hit budget.
export const getSources = () => data(client.GET('/api/sources'), 'sources');

// enroll mints a machine's one-time agent enrollment token (and its metrics key), optionally serving a
// project or workspace; re-enrolling revokes the old token.
export async function enroll(machine: string, serves = ''): Promise<S['EnrollResult']> {
  const { data: body, error, response } = await client.POST('/api/enroll', { body: { machine, ...(serves ? { serves } : {}) } });
  if (!body) throw new Error(`enroll failed: ${response.status} ${reason(error)}`);
  return body;
}

// incident moves an Incident through its lifecycle (ack, mitigate, resolve, postmortem, or declare to
// reopen); a refused move throws with the server's reason.
export async function incident(id: string, action: string): Promise<Item> {
  const { data: body, error, response } = await client.POST('/api/incidents', { body: { id, action } });
  if (!body) throw new Error(`incident ${action} failed: ${response.status} ${reason(error)}`);
  return body;
}

// claim leases one frontier item to claimer (solo mode takes it as given; team mode names the
// signed-in person), which takes it off the frontier until it is released or the lease lapses.
export async function claim(id: string, claimer: string): Promise<S['Lease']> {
  const { data: body, error, response } = await client.POST('/api/claim', { body: { id, claimer } });
  if (!body) throw new Error(`claim failed: ${response.status} ${reason(error)}`);
  return body;
}

// reportProgress records a progress note and/or a status on a work item (report_progress): a local
// item's status is set; a mirrored one may only reopen or close, written back to its forge.
export async function reportProgress(id: string, req: Omit<S['ProgressRequest'], 'id'>): Promise<S['ProgressResult']> {
  const { data: body, error, response } = await client.POST('/api/progress', { body: { id, ...req } });
  if (!body) throw new Error(`progress failed: ${response.status} ${reason(error)}`);
  return body;
}

// getEvents fetches the change log, newest first, optionally one node's history, actor trail or event kind.
export async function getEvents(limit = 50, filter: { node?: string; actor?: string; kind?: string } = {}): Promise<ChangeEvent[]> {
  const query = {
    limit,
    ...(filter.node ? { node: filter.node } : {}),
    ...(filter.actor ? { actor: filter.actor } : {}),
    ...(filter.kind ? { kind: filter.kind } : {}),
  };
  return (await data(client.GET('/api/events', { params: { query } }), 'events')).events ?? [];
}

// getNodeHistory is a node's own change log, newest first, minus telemetry-only events (every changed
// field a health.* or healthObservedAt.* sample): a heartbeat lands every minute or so, so the newest
// few events of a machine are all samples and a real change (status up to down) would fall out of the
// window. It reads a wide slice, drops the samples, and keeps the newest n.
const sample = /^health(ObservedAt)?\./;
export async function getNodeHistory(id: string, n = 20): Promise<ChangeEvent[]> {
  const isSample = (e: ChangeEvent) => {
    const keys = Object.keys(e.changes?.[id] ?? {});
    return keys.length > 0 && keys.every((k) => sample.test(k));
  };
  return (await getEvents(500, { node: id })).filter((e) => !isSample(e)).slice(0, n);
}

// putConfig persists settings through the admin-key-guarded PUT /api/config, which patches the file:
// only the keys sent are replaced (the contract's SettingsPatch). The key (RICE_ADMIN_TOKEN) is passed
// per call and never stored.
export async function putConfig(cfg: Partial<Settings>, token: string): Promise<Settings> {
  const { data: body, error, response } = await client.PUT('/api/config', {
    body: cfg,
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!body) throw new Error(`config save failed: ${response.status} ${String(error ?? '').trim()}`);
  return filledSettings(body);
}

// What each refusal of sources add or remove means to the person at the form (CONTRACT.md "sources add").
const SOURCE_REFUSED: Record<number, string> = {
  400: 'The definition is invalid',
  401: 'The admin key is missing or wrong',
  403: 'Not allowed: a source on its own host needs its own token, and knowledge roots are added on the host',
  404: 'No such source',
  409: 'A source with that name exists',
  502: 'The vault refused the token; nothing was saved',
  503: 'The server has no vault write path (secrets.bao.writePath), so it cannot keep a token',
};
const refused = (op: string, status: number, error: Problem) => new Error(`${op} failed: ${SOURCE_REFUSED[status] ?? status} (${reason(error)})`);

// addSource adds one config source (admin key). The typed token goes only in this request: the server
// writes it to OpenBao and answers the entry with its bao:// reference, never the token.
export async function addSource(source: SourceInfo, token: string, key: string): Promise<SourceInfo> {
  const { data: body, error, response } = await client.POST('/api/sources', {
    body: { source, ...(token && { token }) },
    headers: { Authorization: `Bearer ${key}` },
  });
  if (!body) throw refused('source add', response.status, error);
  return body.source;
}

// sourceRepos lists a forge account's repositories for the Add source picker (admin key); a token given
// is used for this one listing and never stored.
export async function sourceRepos(req: S['SourceReposRequest'], key: string): Promise<string[]> {
  const { data: body, error, response } = await client.POST('/api/sources/repos', { body: req, headers: { Authorization: `Bearer ${key}` } });
  if (!body) throw refused('repository listing', response.status, error);
  return body.repos ?? [];
}

// removeSource removes one config source (deleting the vault secret sources add kept), then prunes the
// data it mirrored, each sync source id it names.
export async function removeSource(name: string, key: string): Promise<{ secretDeleted: boolean; pruned: string[] }> {
  const auth = { Authorization: `Bearer ${key}` };
  const { data: body, error, response } = await client.DELETE('/api/sources/{name}', { params: { path: { name } }, headers: auth });
  if (!body) throw refused('source remove', response.status, error);
  const pruned = body.prune ?? [];
  for (const id of pruned) {
    const r = await client.POST('/api/sources/prune', { body: { name: id, confirm: true }, headers: auth });
    if (!r.data) throw new Error(`removed ${name}, but pruning ${id} failed: ${r.response.status} ${reason(r.error)}`);
  }
  return { secretDeleted: body.secretDeleted, pruned };
}

// saveView adds one saved view through POST /api/views as the signed-in user (no key: a view is not
// configuration). An id that exists is refused (409).
export async function saveView(v: SavedView): Promise<SavedView> {
  const { data: body, error, response } = await client.POST('/api/views', { body: v });
  if (!body) throw new Error(`view save failed: ${response.status} ${String(error ?? '').trim()}`);
  return body;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isFieldChanges(value: unknown): value is NonNullable<WatchMessage['changes']> {
  if (!isRecord(value)) return false;
  return Object.values(value).every((fields) => isRecord(fields) && Object.values(fields).every((change) =>
    isRecord(change) && Object.hasOwn(change, 'old') && Object.hasOwn(change, 'new'),
  ));
}

// watch subscribes to the server's change stream (GET /api/watch, Server-Sent Events) and passes its
// pushed field deltas through. A null message asks callers to reconcile because its shape is unknown.
// Events are unnamed, so one onmessage handler sees every kind, including ones added later.
export function watch(onEvent: (event: WatchMessage | null) => void): () => void {
  let stopped = false;
  let disconnected = false;
  let terminal = false;
  let delay = 1000;
  let retryTimer: ReturnType<typeof setTimeout> | undefined;
  let es: EventSource | undefined;
  let opened = false;
  let appliedCursor: number | undefined;
  let probe: AbortController | undefined;
  let probeTimer: ReturnType<typeof setTimeout> | undefined;
  const watchURL = () => appliedCursor === undefined ? '/api/watch' : `/api/watch?after=${appliedCursor}`;
  const onVisible = () => {
    if (disconnected && !terminal && document.visibilityState === 'visible') onEvent(null);
  };
  const onPageShow = () => {
    if (disconnected && !terminal) onEvent(null);
  };
  document.addEventListener('visibilitychange', onVisible);
  window.addEventListener('pageshow', onPageShow);

  const retrySnapshot = () => {
    if (stopped || terminal || !disconnected) return;
    retryTimer = setTimeout(() => {
      retryTimer = undefined;
      if (stopped || terminal || !disconnected) return;
      onEvent(null);
      delay = Math.min(delay * 2, 30_000);
      retrySnapshot();
      // CONNECTING already has the browser's retry; only a permanently closed transport needs us.
      if (es?.readyState === 2 && !probe) void recoverClosed();
    }, delay);
  };
  const disconnect = () => {
    if (disconnected) return;
    disconnected = true;
    setLiveConnected(false);
    onEvent(null);
    retrySnapshot();
  };
  const reconnect = () => {
    const wasOpened = opened;
    opened = true;
    setLiveConnected(true);
    if (disconnected) {
      disconnected = false;
      clearTimeout(retryTimer);
      retryTimer = undefined;
      delay = 1000;
    }
    if (wasOpened) onEvent(null);
  };
  const recoverClosed = async () => {
    const controller = new AbortController();
    probe = controller;
    const deadline = setTimeout(() => controller.abort(), 30_000);
    probeTimer = deadline;
    try {
      // EventSource hides HTTP status. This authorized read distinguishes terminal auth errors from
      // transient failures, and cancels its body before opening the replacement native stream.
      const response = await fetch(watchURL(), { signal: controller.signal, cache: 'no-store' });
      await response.body?.cancel();
      controller.abort();
      if (stopped || terminal || !disconnected) return;
      if ((response.status >= 400 && response.status < 500 && response.status !== 408 && response.status !== 429) ||
        (response.ok && !response.headers.get('Content-Type')?.includes('text/event-stream'))) {
        terminal = true;
        clearTimeout(retryTimer);
        retryTimer = undefined;
        return;
      }
      if (response.ok) {
        es?.close();
        openStream();
      }
    } catch {
      // Failed probes share the already scheduled snapshot backoff; stopping aborts them too.
    } finally {
      clearTimeout(deadline);
      if (probeTimer === deadline) probeTimer = undefined;
      if (probe === controller) probe = undefined;
    }
  };
  const openStream = () => {
    const source = new EventSource(watchURL());
    es = source;
    source.onerror = () => { if (!stopped && es === source) disconnect(); };
    source.onopen = () => { if (!stopped && es === source) reconnect(); };
    source.onmessage = (e: MessageEvent) => {
      if (stopped || es !== source) return;
      let event: unknown;
      try {
        event = JSON.parse(e.data);
      } catch {
        onEvent(null);
        return;
      }
      if (!event || typeof event !== 'object') {
        onEvent(null);
        return;
      }
      const message = event as Partial<WatchMessage>;
      if (
        message.schemaVersion !== 1 || typeof message.cursor !== 'number' || !Number.isSafeInteger(message.cursor) || message.cursor < 0 || !Number.isSafeInteger(message.id) ||
        message.id !== message.cursor || typeof message.kind !== 'string' || typeof message.ts !== 'string' ||
        typeof message.summary !== 'string' || (message.nodes != null && !Array.isArray(message.nodes)) ||
        (message.changes !== undefined && !isFieldChanges(message.changes)) ||
        (message.pipelineSeriesChanged !== undefined && typeof message.pipelineSeriesChanged !== 'boolean')
      ) {
        onEvent(null);
        return;
      }
      const pushed = message as WatchMessage;
      const rebase = pushed.kind === 'reset' || pushed.kind === 'bootstrap';
      if (!rebase && appliedCursor !== undefined && pushed.cursor <= appliedCursor) return;
      appliedCursor = pushed.cursor;
      onEvent(pushed);
    };
  };
  if (typeof EventSource !== 'undefined') {
    openStream();
  } else {
    // Keep snapshots fresh in browsers without EventSource; healthy EventSource clients never poll.
    disconnect();
  }
  return () => {
    stopped = true;
    setLiveConnected(false);
    clearTimeout(retryTimer);
    probe?.abort();
    clearTimeout(probeTimer);
    document.removeEventListener('visibilitychange', onVisible);
    window.removeEventListener('pageshow', onPageShow);
    es?.close();
  };
}
