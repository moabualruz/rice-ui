import * as stylex from '@stylexjs/stylex';
import { useEffect, useRef, useState } from 'react';

import { t } from '../tokens/tokens.stylex';
import { bp } from '../ui/media.stylex';
import {
  claim as claimItem,
  getContext,
  getNodeHistory,
  getKind,
  getSimilar,
  getSources,
  incident as incidentAction,
  isDone,
  mutate,
  reportProgress,
  searchItems,
  SimilarityNotConfigured,
  type ChangeEvent,
  type Context,
  type FleetHealth,
  type Item,
  type Mutation,
  type Related,
  type Relation,
  type ScoredItem,
} from '../lib/api';
import { shortId, sourceFreshUntil, sourceIsStale, statusOf } from '../lib/status';
import { useLoad } from '../lib/useLoad';
import { subscribeLiveMessages } from '../lib/live';
import { Icon, kindIcon } from '../ui/Icon';
import { Badge, Button, Failed, Pri, Skeleton, Status, Who, x } from '../ui/kit';
import { useTimeLabelClock } from './useMetricFreshnessClock';

// ContextPanel is the drawer's context packet (docs/design/od/unified/DESIGN.md section 5): the kind
// badge and id, the title, the contract fields by their exact names (blockedBy and unblocks as id
// chips that open the item), then the packet sections: Next steps, Gather first (each entry in graph
// or to gather), Related (each a button with its relation and direction), the MCP, API and CLI calls,
// and the actions (Grab this item, Copy packet JSON). Writes sit below in an Edit disclosure, since
// the packet is read far more than it is edited; an Incident gets its lifecycle actions instead of
// work statuses. load, write, history, people, search, claim and act are injectable for tests.
const s = stylex.create({
  dk: { display: 'flex', flexWrap: 'wrap', alignItems: 'center', rowGap: t.sp3, columnGap: t.sp4, fontSize: t.fs1, color: t.fg3 },
  h2: {
    marginTop: t.sp5,
    marginBottom: 0,
    fontFamily: t.fontDisplay,
    fontSize: t.fs4,
    lineHeight: t.lhSnug,
    fontWeight: t.fwAnnounce,
    letterSpacing: t.trackDisplay,
    textWrap: 'balance',
    overflowWrap: 'anywhere',
  },
  props: {
    display: 'grid',
    gridTemplateColumns: 'max-content minmax(0, 1fr)',
    rowGap: t.sp3,
    columnGap: t.sp6,
    marginTop: t.sp6,
    marginBottom: 0,
    paddingBlock: t.sp5,
    borderTopWidth: '1px',
    borderTopStyle: 'solid',
    borderTopColor: t.border,
    borderBottomWidth: '1px',
    borderBottomStyle: 'solid',
    borderBottomColor: t.border,
    fontSize: t.fs1,
  },
  dt: { color: t.fg3, fontFamily: t.fontMono, paddingTop: '2px' },
  dd: { margin: 0, minWidth: 0, display: 'flex', alignItems: 'center', gap: t.sp3, flexWrap: 'wrap', color: t.fg, overflowWrap: 'anywhere' },
  chip: {
    borderWidth: 0,
    paddingBlock: '1px',
    paddingInline: t.sp3,
    borderRadius: t.rXs,
    backgroundColor: { default: t.surface2, [bp.hover]: { default: t.surface2, ':hover': t.border } },
    boxShadow: `inset 0 0 0 1px ${t.border}`,
    fontFamily: t.fontMono,
    fontSize: '11.5px',
    fontWeight: t.fwEmph,
    color: t.fg,
    cursor: 'pointer',
  },
  pk: { marginTop: t.sp8 },
  h3: { display: 'flex', alignItems: 'center', gap: t.sp4, marginTop: 0, marginBottom: t.sp4 },
  h3n: { marginInlineStart: 'auto' },
  steps: { listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: t.sp5 },
  step: { display: 'grid', gridTemplateColumns: '22px minmax(0, 1fr)', gap: t.sp4, alignItems: 'start', lineHeight: t.lhSnug },
  stepN: {
    display: 'grid',
    placeItems: 'center',
    width: '22px',
    height: '22px',
    borderRadius: '50%',
    fontFamily: t.fontMono,
    fontSize: '11px',
    lineHeight: 1,
    fontWeight: t.fwAnnounce,
    color: t.fg,
    boxShadow: `inset 0 0 0 1px ${t.borderStrong}`,
  },
  stepT: { paddingTop: '2px', overflowWrap: 'anywhere' },
  stepDone: { color: t.success, boxShadow: `inset 0 0 0 1px ${t.success}` },
  body: { marginTop: t.sp5, marginBottom: 0, color: t.fg2, maxWidth: t.measure, whiteSpace: 'pre-line', overflowWrap: 'anywhere', maxHeight: '12em', overflowY: 'auto' },
  gather: { listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: t.sp4 },
  gi: { display: 'grid', gridTemplateColumns: '16px minmax(0, 1fr) auto', gap: t.sp4, alignItems: 'start', lineHeight: t.lhSnug },
  ok: { color: t.success, marginTop: '1px' },
  todo: { color: t.fg3, marginTop: '1px' },
  em: { fontStyle: 'normal', fontSize: t.fs0, color: t.fg3, paddingTop: '2px', whiteSpace: 'nowrap' },
  a: { color: t.accentText, textDecoration: { default: 'none', ':hover': 'underline' } },
  links: { listStyle: 'none', margin: 0, padding: 0, borderTopWidth: '1px', borderTopStyle: 'solid', borderTopColor: t.border },
  li: { borderBottomWidth: '1px', borderBottomStyle: 'solid', borderBottomColor: t.border },
  link: {
    display: 'grid',
    gridTemplateColumns: '96px minmax(0, 1fr)',
    rowGap: t.sp2,
    columnGap: t.sp4,
    alignItems: 'center',
    width: '100%',
    paddingBlock: t.sp4,
    paddingInline: t.sp2,
    borderWidth: 0,
    backgroundColor: { default: 'transparent', [bp.hover]: { default: 'transparent', ':hover': t.surface2 } },
    color: t.fg,
    textAlign: 'start',
    fontFamily: 'inherit',
    fontSize: 'inherit',
    cursor: 'pointer',
  },
  rel: { fontFamily: t.fontMono, fontSize: '11px', fontWeight: t.fwEmph, color: t.fg2, gridRow: 'span 2', alignSelf: 'start', paddingTop: '3px' },
  lt: { minWidth: 0, display: 'flex', alignItems: 'center', gap: t.sp3 },
  ls: { fontSize: t.fs1, color: t.fg3 },
  api: {
    marginTop: t.sp8,
    marginBottom: 0,
    padding: t.sp5,
    borderRadius: t.rMd,
    backgroundColor: t.surfaceSunk,
    boxShadow: `inset 0 0 0 1px ${t.border}`,
    fontFamily: t.fontMono,
    fontSize: '12px',
    lineHeight: 1.7,
    color: t.fg2,
    overflowX: 'auto',
    whiteSpace: 'pre',
  },
  apiB: { color: t.accentText, fontWeight: t.fwEmph },
  dact: { display: 'flex', gap: t.sp4, marginTop: t.sp8, flexWrap: 'wrap' },
  linkActs: { display: 'flex', gap: t.sp4, flexWrap: 'wrap', gridColumn: '2 / -1' },
  note: { marginTop: t.sp4, marginBottom: 0, fontSize: t.fs1, color: t.fg2 },
  alert: { marginTop: t.sp4, marginBottom: 0, fontSize: t.fs1, color: t.danger },
  details: { marginTop: t.sp8, borderTopWidth: '1px', borderTopStyle: 'solid', borderTopColor: t.border, paddingTop: t.sp5 },
  summary: { cursor: 'pointer' },
  form: { display: 'grid', gridTemplateColumns: 'max-content minmax(0, 1fr) auto', gap: t.sp4, alignItems: 'center', marginTop: t.sp5, fontSize: t.fs1 },
  wide: { gridColumn: '2 / -1' },
  hist: { listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: t.sp3, fontSize: t.fs1 },
  histMeta: { color: t.fg3, fontFamily: t.fontMono },
  diff: { listStyle: 'none', marginTop: t.sp2, marginBottom: 0, paddingInlineStart: t.sp5, display: 'grid', gap: t.sp1 },
  old: { color: t.fg2 },
  new: { color: t.fg, textDecoration: 'none' },
});

// shown is a field value as the history prints it: an absent one reads "none".
const shown = (v: unknown) => (v === null || v === undefined || v === '' ? 'none' : String(v));

// Knowledge kinds a worker should read before starting: listed as the gather checklist.
const KNOWLEDGE = new Set(['ADR', 'Research', 'Plan', 'Spec']);

// nextSteps are the packet's numbered steps, derived from the graph: wait for each open blocker, read
// the linked knowledge, then take the item and say what finishing it frees.
// Used when the API serves no authored steps for the item.
export function nextSteps(ctx: Context): string[] {
  const open = ctx.blockers.filter((b) => !isDone(b.status));
  const knowledge = ctx.related.filter((r) => KNOWLEDGE.has(r.item.kind));
  const steps = open.slice(0, 3).map((b) => `Wait for ${shortId(b.id)} (${b.title}) to finish; it blocks this item.`);
  if (open.length > 3) steps.push(`Then the ${open.length - 3} other open blockers.`);
  if (knowledge.length) steps.push(`Read ${knowledge.map((r) => shortId(r.item.id)).join(', ')} before starting.`);
  const u = ctx.item.unblocks;
  if (open.length === 0) steps.push(`Grab it and do it${u > 0 ? `; finishing it unblocks ${u} item${u === 1 ? '' : 's'}` : ''}.`);
  return steps;
}

const STATUSES = ['open', 'in-progress', 'in-review', 'blocked', 'done', 'closed'];
const PRIORITIES = ['P0', 'P1', 'P2', 'P3'];
// The relations the Edit section offers: the vocabulary mutate writes, typed by the contract so an
// invented relation fails the type check (docs/design/od/unified/DESIGN.md section 4).
const RELATIONS: Relation[] = ['blocks', 'depends-on', 'implements', 'decides', 'supersedes', 'documents', 'references', 'part-of', 'targets', 'runs-on', 'owns', 'authored-by', 'assigned-to', 'mirrors'];
// An Incident moves through its response lifecycle (ADR-0017): the actions its state allows.
const INCIDENT_NEXT: Record<string, [string, string][]> = {
  open: [['ack', 'Acknowledge'], ['mitigate', 'Mark mitigated'], ['resolve', 'Resolve']],
  acknowledged: [['mitigate', 'Mark mitigated'], ['resolve', 'Resolve']],
  mitigated: [['resolve', 'Resolve']],
  resolved: [['postmortem', 'Start postmortem'], ['declare', 'Reopen']],
};

// Node pages: kinds that are not work to grab. The same panel serves them with their fields, their
// edges grouped by relation in place of the packet sections, and the actions each kind has.
const NODE_PAGES: Record<string, { scope?: boolean; activity?: boolean }> = {
  Spec: {},
  Project: { scope: true },
  Workspace: { scope: true },
  Job: {},
  Deployment: {},
  Event: {},
  Source: {},
  AgentSlot: {},
  AgentRunner: {},
  Person: { activity: true },
  Team: {},
};
// The work-only fields a node page leaves out.
const WORK_FIELDS = new Set(['blockedBy', 'unblocks', 'priority', 'assigned-to']);

// byRelation groups a node's edges by relation and direction, in first-seen order.
export function byRelation(related: Related[]): [string, Related[]][] {
  const out = new Map<string, Related[]>();
  for (const r of related) {
    const k = r.dir === 'in' ? `${r.rel} (incoming)` : r.rel;
    out.set(k, [...(out.get(k) ?? []), r]);
  }
  return [...out];
}

// decisionLog is an ADR's supersedes chain (research 22: the decision log IS that chain), newest first:
// the ADRs superseding it, itself, then the ones it supersedes, one packet read per step.
// ponytail: follows the first supersedes link each way, capped at 20; a branching log shows one line.
export async function decisionLog(ctx: Context, load: (id: string) => Promise<Context>): Promise<Item[]> {
  const seen = new Set([ctx.item.id]);
  const walk = async (from: Context, dir: 'in' | 'out') => {
    const out: Item[] = [];
    for (let c = from, i = 0; i < 20; i++) {
      const next = c.related.find((r) => r.rel === 'supersedes' && r.dir === dir && !seen.has(r.item.id))?.item;
      if (!next) break;
      seen.add(next.id);
      out.push(next);
      c = await load(next.id);
    }
    return out;
  };
  const [newer, older] = await Promise.all([walk(ctx, 'in'), walk(ctx, 'out')]);
  return [...newer.reverse(), ctx.item, ...older];
}

// nodeHistory is the node's own change log (who changed what on it), newest first.
const nodeHistory = (id: string) => getNodeHistory(id);
// assignable lists who an item can be assigned-to: every Person and Team.
const assignable = async () => (await Promise.all([getKind('Person'), getKind('Team')])).flat();
const CHOICE_TELEMETRY = new Set([
  'machine_health', 'stats_snapshot', 'source_config', 'source_status', 'forge_rates', 'forge_hits',
  'knowledge', 'knowledge_sync', 'incident', 'oncall', 'progress', 'error', 'failure', 'fleet', 'forget', 'schedule',
  'claim', 'release-claim', 'enroll', 'quality', 'release', 'outbox_link', 'search_index', 'drill', 'view', 'slo_error_budget',
]);

export function ContextPanel({
  id,
  onOpen,
  load = getContext,
  write = mutate,
  history = nodeHistory,
  people = assignable,
  search = searchItems,
  claim = claimItem,
  act = incidentAction,
  similar = getSimilar,
  sourceReport = getSources,
  progress = reportProgress,
  onGo,
  me: caller = '',
  why,
  fleet = null,
  reload = 0,
  sourcesReload = 0,
  sourceStatusReload = 0,
}: {
  id: string;
  onOpen?: (it: Item) => void;
  load?: (id: string) => Promise<Context>;
  write?: (m: Mutation[]) => Promise<unknown>;
  history?: (id: string) => Promise<ChangeEvent[]>;
  people?: () => Promise<Item[]>;
  search?: (q: string) => Promise<Item[]>;
  claim?: (id: string, claimer: string) => Promise<unknown>;
  act?: (id: string, action: string) => Promise<unknown>;
  similar?: (id: string) => Promise<ScoredItem[]>;
  sourceReport?: typeof getSources;
  progress?: (id: string, req: { status?: string; note?: string }) => Promise<unknown>;
  // onGo runs a node page action: go to a view (graph, activity with an actor) or 'scope' to scope to id.
  onGo?: (view: string, params?: Record<string, string>) => void;
  // me is the caller /api/whoami names, who Grab this item claims for.
  me?: string;
  // why is the reason behind its state the fleet op serves (a runner's offlineReason).
  why?: string | null;
  // fleet is the shell's existing fleet read, reused for agent runner state.
  fleet?: FleetHealth | null;
  // reload changes on every live change (the watch stream): the packet refetches in place, so a claim
  // made elsewhere, or a Grab of the item already open, shows at once.
  reload?: number;
  sourcesReload?: number;
  sourceStatusReload?: number;
}) {
  const [rev, setRev] = useState(0);
  const [actErr, setActErr] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [assignee, setAssignee] = useState('');
  // Status and priority are drafts committed by an explicit Apply: a select fires change on every
  // keyboard step, which must not write a mutation per arrow press.
  const [status, setStatus] = useState<string | null>(null);
  const [priority, setPriority] = useState<string | null>(null);
  const [rel, setRel] = useState<Relation>(RELATIONS[0]);
  const [target, setTarget] = useState('');

  // keep: after a write the packet stays on screen while it reloads (no Loading flash per action); the
  // shell remounts the panel per id, so a kept packet is always this item's.
  // Tenant source events redact IDs. Reconcile the accepted packet when it contains a Source;
  // an initial pending packet is unknown and must also reconcile if a source changes meanwhile.
  const acceptedPacket = useRef<{ id: string; load: typeof load; ctx: Context } | null>(null);
  const prior = acceptedPacket.current?.id === id && acceptedPacket.current.load === load ? acceptedPacket.current.ctx : null;
  const sourceBearing = !prior || prior.item.kind === 'Source' || prior.related.some((r) => r.item.kind === 'Source') || prior.blockers.some((it) => it.kind === 'Source');
  const sourceCoreReload = sourceBearing ? sourceStatusReload : 0;
  const [knowledgeReload, setKnowledgeReload] = useState(0);
  const [knowledgeSearchReload, setKnowledgeSearchReload] = useState(0);
  const [knowledgeHistoryReload, setKnowledgeHistoryReload] = useState(0);
  const [knowledgeSimilarReload, setKnowledgeSimilarReload] = useState(0);
  useEffect(() => {
    let pending: ReturnType<typeof setTimeout> | undefined;
    let searchChanged = false;
    let packetChanged = false;
    let historyChanged = false;
    const unsubscribe = subscribeLiveMessages((event) => {
      if (event.kind !== 'knowledge' && event.kind !== 'knowledge_sync') return;
      const nodes = event.nodes ?? [];
      // Field-only knowledge ingress concerns one file and its unchanged folders. The selected
      // file is excluded from link choices; edits elsewhere still invalidate the active search.
      // New nodes, scope/ref edits and cross-file mirror changes retain the generic sync reset.
      const complete = nodes.length > 0 && event.nodeCount === nodes.length && !event.truncated;
      const packet = acceptedPacket.current;
      const samePacket = packet?.id === id && packet.load === load;
      const packetIds = samePacket ? [id, ...packet.ctx.related.map((r) => r.item.id), ...packet.ctx.blockers.map((it) => it.id)] : [];
      packetChanged ||= !complete || !samePacket || nodes.some((node) => packetIds.includes(node));
      historyChanged ||= !complete || nodes.includes(id);
      searchChanged ||= !complete || !nodes.includes(id);
      pending ??= setTimeout(() => {
        pending = undefined;
        if (packetChanged) { packetChanged = false; setKnowledgeReload((n) => n + 1); }
        if (historyChanged) { historyChanged = false; setKnowledgeHistoryReload((n) => n + 1); }
        setKnowledgeSimilarReload((n) => n + 1);
        if (searchChanged) { searchChanged = false; setKnowledgeSearchReload((n) => n + 1); }
      }, 250);
    });
    return () => { unsubscribe(); clearTimeout(pending); };
  }, [id, load]);
  const { data: ctx, error } = useLoad(() => load(id), [id, load, rev, reload, sourceCoreReload, knowledgeReload], true, [id, load]);
  if (ctx) acceptedPacket.current = { id, load, ctx };
  const [choicesReload, setChoicesReload] = useState(0);
  const { data: known, error: peopleErr } = useLoad(people, [people, reload, choicesReload], true, [people]);
  const acceptedChoices = useRef<{ people: typeof people; ids: Set<string> | null }>({ people, ids: null });
  if (acceptedChoices.current.people !== people) acceptedChoices.current = { people, ids: null };
  if (known) acceptedChoices.current.ids = new Set(known.map((item) => item.id));
  useEffect(() => {
    let pending: ReturnType<typeof setTimeout> | undefined;
    const unsubscribe = subscribeLiveMessages((event) => {
      if (CHOICE_TELEMETRY.has(event.kind)) return;
      const nodes = event.nodes ?? [];
      const ids = acceptedChoices.current.ids;
      const complete = nodes.length > 0 && nodes.every((id) => typeof id === 'string' && id.length > 0) &&
        event.nodeCount === nodes.length && !event.truncated;
      const relevant = !ids || !complete || nodes.some((id) => {
        if (ids.has(id)) return true;
        const kind = event.changes?.[id]?.kind;
        return !kind || typeof kind.new !== 'string' || (kind.old != null && typeof kind.old !== 'string') ||
          kind.new === 'Person' || kind.new === 'Team' || kind.old === 'Person' || kind.old === 'Team';
      });
      if (!relevant) return;
      // The shell coalesces packet reloads at 250ms. Give that existing read precedence;
      // otherwise reconcile this secondary resource while the selected packet stays closed.
      pending ??= setTimeout(() => { pending = undefined; setChoicesReload((n) => n + 1); }, 300);
    });
    return () => { unsubscribe(); clearTimeout(pending); };
  }, [people, reload]);
  const [historyRev, setHistoryRev] = useState(0);
  // History is secondary; retain its last result and recover failed live reads without hiding the packet.
  const historyRead = useLoad(() => history(id), [id, history, rev, reload, historyRev, knowledgeHistoryReload], true, [id, history]);
  const events = historyRead.data ?? [];
  // Similar can contain Sources absent from the core packet. Retain its accepted query identity
  // and revision so an unknown result reconciles, while known results without Sources stay idle.
  const acceptedSimilar = useRef<{ id: string; similar: typeof similar; data: ScoredItem[] } | null>(null);
  const priorSimilar = acceptedSimilar.current?.id === id && acceptedSimilar.current.similar === similar ? acceptedSimilar.current.data : null;
  const [indexReload, setIndexReload] = useState(0);
  const indexQuery = useRef({ id, similar, disabled: false, request: 0 });
  if (indexQuery.current.id !== id || indexQuery.current.similar !== similar) indexQuery.current = { id, similar, disabled: false, request: 0 };
  const currentIndexQuery = indexQuery.current;
  const knowledgeSimilarRevision = useRef(knowledgeSimilarReload);
  if (!currentIndexQuery.disabled) knowledgeSimilarRevision.current = knowledgeSimilarReload;
  const similarSourceRevision = useRef(sourceStatusReload);
  // A canonical deployment-off result belongs to this query identity. Source status cannot
  // enable it; pending queries and successful Source-bearing results still reconcile.
  if (!currentIndexQuery.disabled && (!priorSimilar || priorSimilar.some((hit) => hit.item.kind === 'Source'))) similarSourceRevision.current = sourceStatusReload;
  const sim = useLoad(() => {
    const request = ++currentIndexQuery.request;
    currentIndexQuery.disabled = false;
    return similar(id).then((data) => {
      if (request === currentIndexQuery.request) currentIndexQuery.disabled = false;
      return data;
    }, (error: unknown) => {
      if (request === currentIndexQuery.request) currentIndexQuery.disabled = error instanceof SimilarityNotConfigured;
      throw error;
    });
  }, [id, similar, reload, similarSourceRevision.current, indexReload, knowledgeSimilarRevision.current], true, [id, similar]);
  if (sim.data) acceptedSimilar.current = { id, similar, data: sim.data };
  useEffect(() => {
    let pending: ReturnType<typeof setTimeout> | undefined;
    const unsubscribe = subscribeLiveMessages((event) => {
      if (event.kind !== 'search_index' || !Array.isArray(event.nodes) || event.nodes.length === 0 ||
        event.nodes.some((node) => typeof node !== 'string' || node.length === 0) ||
        event.nodeCount !== event.nodes.length || event.truncated === true) return;
      if (currentIndexQuery.disabled) return;
      pending ??= setTimeout(() => {
        pending = undefined;
        if (!currentIndexQuery.disabled) setIndexReload((n) => n + 1);
      }, 250);
    });
    return () => { unsubscribe(); clearTimeout(pending); };
  }, [id, similar]);
  useEffect(() => {
    let pending: ReturnType<typeof setTimeout> | undefined;
    const unsubscribe = subscribeLiveMessages((event) => {
      if (event.kind !== 'search_index' || !Array.isArray(event.nodes) || event.nodes.length === 0 ||
        event.nodes.some((node) => typeof node !== 'string' || node.length === 0) ||
        event.nodeCount !== event.nodes.length || event.truncated === true || !event.nodes.includes(id)) return;
      pending ??= setTimeout(() => {
        pending = undefined;
        setHistoryRev((n) => n + 1);
      }, 250);
    });
    return () => { unsubscribe(); clearTimeout(pending); };
  }, [id, history]);
  // The log consumes the ADR itself and supersedes links. A Source relation's status cannot
  // change that chain; ordinary packet writes/live revisions still refresh its descendants.
  const decisionInputs = JSON.stringify(ctx?.item.kind === 'ADR' ? [ctx.item, ctx.related.filter((r) => r.rel === 'supersedes')] : null);
  const [knowledgeLogReload, setKnowledgeLogReload] = useState(0);
  const decisionQuery = useRef({ id, load, decisionInputs, requested: 0, accepted: 0, ids: null as Set<string> | null });
  if (decisionQuery.current.id !== id || decisionQuery.current.load !== load || decisionQuery.current.decisionInputs !== decisionInputs) {
    decisionQuery.current = { id, load, decisionInputs, requested: 0, accepted: 0, ids: null };
  }
  const currentDecisionQuery = decisionQuery.current;
  const logRead = useLoad(() => {
    const request = ++currentDecisionQuery.requested;
    return (ctx?.item.kind === 'ADR' ? decisionLog(ctx, load) : Promise.resolve(null as Item[] | null))
      .then((items) => ({ request, items }));
  }, [decisionInputs, load, rev, reload, knowledgeLogReload], true, [id, load, decisionInputs]);
  const log = logRead.data?.items ?? null;
  if (logRead.data) {
    // Only the snapshot accepted by useLoad contributes dependencies. A pending replacement
    // cannot borrow another query's IDs, and a late answer cannot replace the rendered chain.
    currentDecisionQuery.ids = logRead.data.items ? new Set(logRead.data.items.map((item) => item.id)) : null;
    currentDecisionQuery.accepted = logRead.data.request;
  }
  useEffect(() => {
    if (decisionInputs === 'null') return;
    let pending: ReturnType<typeof setTimeout> | undefined;
    const unsubscribe = subscribeLiveMessages((event) => {
      if (event.kind !== 'knowledge' && event.kind !== 'knowledge_sync') return;
      const query = decisionQuery.current;
      const nodes = event.nodes ?? [];
      const complete = nodes.length > 0 && event.nodeCount === nodes.length && !event.truncated;
      if (complete && query.ids && query.accepted === query.requested && !nodes.some((node) => query.ids!.has(node))) return;
      pending ??= setTimeout(() => {
        pending = undefined;
        setKnowledgeLogReload((n) => n + 1);
      }, 250);
    });
    return () => { unsubscribe(); clearTimeout(pending); };
  }, [id, load, decisionInputs]);
  const sources = useLoad(() => (ctx?.item.kind === 'Source' ? sourceReport() : undefined), [ctx?.item.id, ctx?.item.kind, sourceReport, reload, sourcesReload], true, [ctx?.item.id, ctx?.item.kind, sourceReport]);
  const sourceHealth = ctx?.item.kind === 'Source' ? sources.data?.sources?.find((source) => source.name === ctx.item.id) : undefined;
  const sourceNow = useTimeLabelClock([], undefined, [], [], sourceHealth ? [sourceFreshUntil(sourceHealth)] : []);

  // The link target keeps its accepted choices while a pushed refresh recovers.
  const linkQuery = target.trim();
  const found = useLoad(
    () => linkQuery.length < 2 ? undefined : search(linkQuery).then((items) => items.filter((item) => item.id !== id).slice(0, 8)),
    [linkQuery, search, id, reload, knowledgeSearchReload], true, [linkQuery, search, id],
  ).data ?? [];

  const run = (p: Promise<unknown>) => {
    setActErr(null);
    p.then(() => {
      setStatus(null);
      setPriority(null);
      setRev((r) => r + 1);
    }).catch((e) => setActErr(String(e).replace(/^Error: /, '')));
  };

  if (error) return <Failed what="this packet" error={error} retry={() => setRev((r) => r + 1)} />;
  if (!ctx) return <Skeleton rows={8} label="Loading packet" />;

  const it = ctx.item;
  const st = statusOf(it);
  // Direct blockers are incoming blocks edges; what it unblocks are its outgoing ones.
  const blockedBy = ctx.related.filter((r) => r.rel === 'blocks' && r.dir === 'in').map((r) => r.item);
  const unblocks = ctx.related.filter((r) => r.rel === 'blocks' && r.dir === 'out').map((r) => r.item);
  // The packet's own steps and gather list when the API serves them (the issue's task list, its linked
  // knowledge); otherwise derived from the graph.
  const steps = ctx.steps?.length ? ctx.steps : nextSteps(ctx).map((text) => ({ text, done: false }));
  const gather = ctx.gather?.length
    ? ctx.gather
    : ctx.related
        .filter((r, i, all) => KNOWLEDGE.has(r.item.kind) && all.findIndex((o) => o.item.id === r.item.id) === i)
        .map((r) => ({ id: r.item.id, kind: r.item.kind, title: r.item.title, inGraph: true, rel: r.rel }));
  const inGraph = gather.filter((g) => g.inGraph).length;
  const me = caller || localStorage.getItem('rice.me') || '';
  const forge = it.url ? (/github/i.test(it.url) ? 'GitHub' : /gitlab/i.test(it.url) ? 'GitLab' : it.source || 'source') : '';
  const incident = it.kind === 'Incident';
  const page = NODE_PAGES[it.kind];
  const syncStatus = sourceHealth ? (sourceHealth.failing ? 'failing' : sourceIsStale(sourceHealth, sourceNow) ? 'stale' : 'healthy') : sources.error ? 'unavailable' : sources.data ? 'not reported' : 'loading';
  const rateBudget = [
    typeof sourceHealth?.rateLimitRemaining === 'number'
      ? `${sourceHealth.rateLimitRemaining} source requests remaining${sourceHealth.rateLimitReset ? ` (resets ${sourceHealth.rateLimitReset})` : ''}`
      : '',
    ...(sources.data?.budget
      ? [
          sources.data.budget.perHour > 0 ? `${sources.data.budget.usedLastHour}/${sources.data.budget.perHour} shared requests this hour` : 'uncapped hourly budget',
          sources.data.budget.perRun > 0 ? `${sources.data.budget.perRun} per run` : 'uncapped per run',
        ]
      : []),
    ...(sources.data?.identities ?? []).map((i) =>
      `${i.identity} ${i.remaining < 0 ? 'not reported' : `${i.remaining}/${i.limit} remaining`}${i.low ? ' (low)' : ''}${i.reset ? ` (resets ${i.reset})` : ''}${i.backoffUntil ? ` (backoff until ${i.backoffUntil})` : ''}`,
    ),
  ].filter(Boolean).join('; ') || (sources.error ? `unavailable (${sources.error.replace(/^Error: /, '')})` : sources.data ? 'not reported' : 'loading');
  const agentPage = it.kind === 'AgentSlot' || it.kind === 'AgentRunner';
  const fleetMachine = agentPage
    ? fleet?.machines?.find((m) => m.runnerState?.[it.id] || m.runners?.some((r) => r.id === it.id))
    : undefined;
  const runnerState = fleetMachine?.runnerState?.[it.id];
  const machine = ctx.related.find((r) => r.rel === 'runs-on' && r.dir === 'out' && r.item.kind === 'Machine')?.item ?? fleetMachine?.machine;
  const linkedJob = ctx.related.find((r) => r.rel === 'runs-on' && r.dir === 'in' && r.item.kind === 'Job')?.item;
  const currentJob = runnerState?.job
    ? `${runnerState.job.repo}${runnerState.job.runId ? ` #${runnerState.job.runId}` : ''}${runnerState.job.name ? ` · ${runnerState.job.name}` : ''}`
    : linkedJob
      ? `${linkedJob.id} · ${linkedJob.title}`
      : 'none';

  // The typed assignee resolves to an existing Person or Team (by id, by title, or as person/<name>, the
  // authz id convention); only a name matching none creates a Person. Assign waits for the list, so an
  // existing node is never overwritten by an upsert.
  // ponytail: a Person created elsewhere after the list loaded would be overwritten; a create-if-absent
  // mutation op closes that race.
  const typed = assignee.trim();
  const match = known?.find((p) => p.id === typed || p.id === `person/${typed}` || p.title.toLowerCase() === typed.toLowerCase());
  const person = match?.id ?? `person/${typed}`;
  const targetId = target.trim();

  const idList = (items: Item[]) =>
    items.length ? (
      items.map((b) => (
        <button key={b.id} type="button" title={b.title} onClick={() => onOpen?.(b)} {...stylex.props(s.chip)}>
          {shortId(b.id)}
        </button>
      ))
    ) : (
      <span {...stylex.props(x.muted)}>[] none</span>
    );
  const linkRow = (key: string, label: string, item: Item, meta: string) => (
    <li key={key} {...stylex.props(s.li)}>
      <button type="button" onClick={() => onOpen?.(item)} {...stylex.props(s.link)}>
        <span {...stylex.props(s.rel)}>{label}</span>
        <span {...stylex.props(s.lt)}>
          <Icon name={kindIcon(item.kind)} />
          <span {...stylex.props(x.mono)}>{shortId(item.id)}</span>
          <span {...stylex.props(x.truncate)}>{item.title}</span>
        </span>
        <span {...stylex.props(s.ls)}>
          {statusOf(item).word} · {meta}
        </span>
      </button>
    </li>
  );
  const relatedRow = (r: Related) => linkRow(r.dir + r.rel + r.item.id, r.rel, r.item, r.dir === 'in' ? 'incoming' : 'outgoing');
  // Similar items by embedding cosine (GET /api/similar); a deployment with no embedding backend says so.
  const similarBody = (
    <>
      {sim.error && <p {...stylex.props(s.note)}>
        {sim.error.startsWith('SimilarityNotConfigured: ') ? 'Similarity is off: this deployment has no embedding backend.' : `Similar items did not load (${sim.error.replace(/^Error: /, '')}).`}
      </p>}
      {!sim.data ? (
        !sim.error && <Skeleton rows={2} label="Loading similar items" />
      ) : sim.data.length ? (
        <ul {...stylex.props(s.links)}>{sim.data.map((h) => linkRow('sim' + h.item.id, `${Math.round(h.score * 100)}%`, h.item, h.item.kind))}</ul>
      ) : (
        <p {...stylex.props(s.note)}>Nothing similar yet.</p>
      )}
    </>
  );
  const section = (title: string, n: React.ReactNode, body: React.ReactNode) => (
    <section {...stylex.props(s.pk)} aria-label={title}>
      <h3 {...stylex.props(x.caps, s.h3)}>
        {title} <span {...stylex.props(x.n, s.h3n)}>{n}</span>
      </h3>
      {body}
    </section>
  );
  const allFields: [string, React.ReactNode][] = [
    ['id', <span {...stylex.props(x.mono)}>{it.id}</span>],
    ['kind', it.kind],
    ['title', it.title],
    [agentPage ? 'state' : 'status', <Status tone={st.tone} word={st.word} why={why} />],
    ['blockedBy', idList(blockedBy)],
    ['unblocks', unblocks.length || !it.unblocks ? idList(unblocks) : String(it.unblocks)],
    ...(it.repository ? ([['repository', <span {...stylex.props(x.mono)}>{it.repository}</span>]] as [string, React.ReactNode][]) : []),
    ['priority', <Pri p={it.priority} />],
    ['assigned-to', <Who name={it.assignee} />],
    ...(ctx.source ? ([['source', `owned by ${ctx.source}`]] as [string, React.ReactNode][]) : []),
    ...(it.kind === 'Source'
      ? ([
          ['syncStatus', syncStatus],
          ['lastRun', sourceHealth?.lastRun || 'never'],
          ['lastError', sourceHealth?.lastError || (sources.error ? `unavailable: ${sources.error.replace(/^Error: /, '')}` : 'none')],
          ['rateBudget', rateBudget],
        ] as [string, React.ReactNode][])
      : []),
    ...(agentPage
      ? ([
          ['machine', machine?.title ?? 'none'],
          ['currentJob', currentJob],
          ['lease', ctx.lease ? `${ctx.lease.claimer} until ${ctx.lease.expiresAt}` : 'none'],
        ] as [string, React.ReactNode][])
      : []),
    ...Object.entries(ctx.health ?? {}).map(([k, v]): [string, React.ReactNode] => [k, k === 'up' ? (v ? 'yes' : 'no') : `${Math.round(Number(v) * 100)}%`]),
    ...(ctx.agent?.running ? ([['agent', `${ctx.agent.running}${ctx.agent.drift ? ` (wants ${ctx.agent.desired})` : ''}`]] as [string, React.ReactNode][]) : []),
  ];

  const fields = page ? allFields.filter(([k]) => !WORK_FIELDS.has(k)) : allFields;

  return (
    <div>
      <div {...stylex.props(s.dk)}>
        <span {...stylex.props(x.caps)}>Context packet</span>
        <Badge icon={kindIcon(it.kind)}>{it.kind}</Badge>
        <span {...stylex.props(x.mono)} title={it.id}>
          {shortId(it.id)}
        </span>
      </div>
      <h2 {...stylex.props(s.h2)}>{it.title}</h2>
      {(it.url || ctx.author) && (
        <p {...stylex.props(s.note)}>
          {ctx.author && <>by {ctx.author}. </>}
          {it.url && (
            <a href={it.url} target="_blank" rel="noopener noreferrer" {...stylex.props(s.a)}>
              <Icon name="i-external" size={13} /> Open in {forge}
            </a>
          )}
        </p>
      )}
      {ctx.body && <p {...stylex.props(s.body)}>{ctx.body}</p>}
      {it.kind === 'Failure' && ctx.stackTrace.length > 0 && (
        <section {...stylex.props(s.pk)} aria-label="Stack trace">
          <h3 {...stylex.props(x.caps, s.h3)}>
            Stack trace <span {...stylex.props(x.n, s.h3n)}>{ctx.stackTrace.length}</span>
          </h3>
          <ol aria-label="Stack frames" {...stylex.props(s.steps)}>
            {ctx.stackTrace.map((frame, i) => (
              <li key={`${frame.filename}:${frame.line}:${i}`} {...stylex.props(s.step)}>
                <span {...stylex.props(s.stepN)} aria-hidden="true">
                  {i + 1}
                </span>
                <span {...stylex.props(s.stepT)}>
                  <code {...stylex.props(x.mono)}>{frame.function}</code> at <code {...stylex.props(x.mono)}>{frame.filename}:{frame.line}</code>
                </span>
              </li>
            ))}
          </ol>
        </section>
      )}
      <dl {...stylex.props(s.props)} aria-label="Item fields">
        {fields.map(([k, v]) => (
          <div key={k} style={{ display: 'contents' }}>
            <dt {...stylex.props(s.dt)}>{k}</dt>
            <dd {...stylex.props(s.dd)}>{v}</dd>
          </div>
        ))}
      </dl>

      {page ? (
        byRelation(ctx.related).map(([k, rs]) => <div key={k}>{section(k, rs.length, <ul {...stylex.props(s.links)}>{rs.map(relatedRow)}</ul>)}</div>)
      ) : (
        <>
          {section(
        'Next steps',
        steps.length,
        <ol {...stylex.props(s.steps)}>
          {steps.map((step, i) => (
            <li key={step.text + i} {...stylex.props(s.step)}>
              <span {...stylex.props(s.stepN, step.done && s.stepDone)} aria-hidden="true">
                {step.done ? <Icon name="i-check" size={12} /> : i + 1}
              </span>
              <span {...stylex.props(s.stepT, step.done && x.muted)}>
                {step.text}
                {step.done && <span {...stylex.props(x.sr)}> (done)</span>}
              </span>
            </li>
          ))}
        </ol>,
      )}
      {section(
        'Gather first',
        `${inGraph} of ${gather.length + ctx.links.length} in graph`,
        gather.length + ctx.links.length === 0 ? (
          <p {...stylex.props(s.note)}>No linked ADRs, research, plans, specs or documents. Link one from Edit below.</p>
        ) : (
          <ul {...stylex.props(s.gather)} data-gather>
            {gather.map((g) => (
              <li key={'g' + (g.id || g.title)} {...stylex.props(s.gi)}>
                <Icon name={g.inGraph ? 'i-check' : 'i-open'} xstyle={g.inGraph ? s.ok : s.todo} />
                <span>
                  {g.id ? `${g.kind} ${shortId(g.id)}: ` : ''}
                  {g.title}
                </span>
                <em {...stylex.props(s.em)}>{g.inGraph ? 'in graph' : 'to gather'}</em>
              </li>
            ))}
            {ctx.links.map((l) => (
              <li key={'l' + l.url} {...stylex.props(s.gi)}>
                <Icon name="i-open" xstyle={s.todo} />
                <a href={l.url} target="_blank" rel="noopener noreferrer" {...stylex.props(s.a)}>
                  {l.title || l.url}
                </a>
                <em {...stylex.props(s.em)}>to gather{l.source ? ` · ${l.source}` : ''}</em>
              </li>
            ))}
          </ul>
        ),
      )}
      {section(
        'Related',
        ctx.related.length,
        ctx.related.length ? <ul {...stylex.props(s.links)}>{ctx.related.map(relatedRow)}</ul> : <p {...stylex.props(s.note)}>No links yet.</p>,
      )}
        </>
      )}
      {log &&
        section(
          'Decision log',
          log.length,
          <ol {...stylex.props(s.links)}>
            {log.map((d) =>
              d.id === it.id ? (
                <li key={d.id} {...stylex.props(s.li)}>
                  <span {...stylex.props(s.link)}>
                    <span {...stylex.props(s.rel)}>this decision</span>
                    <span {...stylex.props(s.lt)}>
                      <Icon name={kindIcon(d.kind)} />
                      <span {...stylex.props(x.mono)}>{shortId(d.id)}</span>
                      <span {...stylex.props(x.truncate)}>{d.title}</span>
                    </span>
                    <span {...stylex.props(s.ls)}>{statusOf(d).word}</span>
                  </span>
                </li>
              ) : (
                linkRow('log' + d.id, 'supersedes', d, log.indexOf(d) < log.findIndex((l) => l.id === it.id) ? 'newer' : 'older')
              ),
            )}
          </ol>,
        )}
      {page && ctx.related.length === 0 && section('Linked', 0, <p {...stylex.props(s.note)}>No links yet.</p>)}
      {section('Similar', sim.data?.length ?? '', similarBody)}

      <pre {...stylex.props(s.api)} aria-label="MCP, API and CLI">
        <b {...stylex.props(s.apiB)}>mcp</b>
        {`  context({ id: "${it.id}" })\n`}
        <b {...stylex.props(s.apiB)}>api</b>
        {`  GET /api/context/${encodeURIComponent(it.id)}\n`}
        <b {...stylex.props(s.apiB)}>cli</b>
        {`  rice-observe context ${it.id}`}
      </pre>

      <div {...stylex.props(s.dact)}>
        {page ? (
          <>
            <Button variant="primary" onClick={() => onGo?.('graph')}>
              Open in graph
            </Button>
            {page.scope && <Button onClick={() => onGo?.('scope', { id: it.id })}>Scope to this</Button>}
            {page.activity && <Button onClick={() => onGo?.('activity', { actor: it.id })}>See activity</Button>}
          </>
        ) : incident ? (
          (INCIDENT_NEXT[it.status] ?? []).map(([a, label], i) => (
            <Button key={a} variant={i === 0 ? 'primary' : 'default'} onClick={() => run(act(it.id, a))}>
              {label}
            </Button>
          ))
        ) : isDone(it.status) ? (
          // Review (J9): a reviewer reopens finished work; on a mirrored item the reopen is written back.
          <Button variant="primary" onClick={() => run(progress(it.id, { status: 'open' }))}>
            Reopen
          </Button>
        ) : (
          <Button
            variant="primary"
            disabled={st.word !== 'Ready' || !me}
            title={me ? undefined : 'Grab once from the Ready frontier to set who you are'}
            onClick={() => run(claim(it.id, me))}
          >
            {st.word === 'Ready' ? 'Grab this item' : st.word === 'Claimed' ? 'Claimed' : 'Not ready yet'}
          </Button>
        )}
        <Button
          variant="ghost"
          onClick={() => {
            void navigator.clipboard?.writeText(
              JSON.stringify({ id: it.id, kind: it.kind, title: it.title, status: it.status, blockedBy: blockedBy.map((b) => b.id), unblocks: unblocks.map((u) => u.id) }, null, 2),
            );
            setCopied(true);
          }}
        >
          <Icon name="i-copy" />
          {copied ? 'Copied' : 'Copy packet JSON'}
        </Button>
      </div>
      {actErr && (
        <p role="alert" {...stylex.props(s.alert)}>
          {actErr}
        </p>
      )}

      <details {...stylex.props(s.details)}>
        <summary {...stylex.props(x.caps, s.summary)}>Edit</summary>
        {ctx.source && <p {...stylex.props(s.note)}>Status, priority and assignee are owned by {ctx.source}; edit them there and the next sync brings them in.</p>}
        {!ctx.source && peopleErr && (
          <p role="alert" {...stylex.props(s.alert)}>
            Assign is off: the people list did not load ({peopleErr})
          </p>
        )}
        <div {...stylex.props(s.form)}>
          {/* A mirrored item's own fields belong to its source (ADR-0018): no second editor here. */}
          {!ctx.source && !incident && it.kind !== 'Event' && (
            <>
              <label {...stylex.props(s.dt)} htmlFor="act-status">
                Status
              </label>
              <select id="act-status" {...stylex.props(x.select)} value={status ?? it.status} onChange={(e) => setStatus(e.target.value)}>
                {[...new Set([it.status, ...STATUSES])].map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
              <Button small aria-label="Apply status" disabled={status === null || status === it.status} onClick={() => run(write([{ op: 'set-status', id: it.id, status: status ?? it.status }]))}>
                Apply
              </Button>
              <label {...stylex.props(s.dt)} htmlFor="act-priority">
                Priority
              </label>
              <select id="act-priority" {...stylex.props(x.select)} value={priority ?? it.priority ?? ''} onChange={(e) => setPriority(e.target.value)}>
                <option value="">none</option>
                {PRIORITIES.map((p) => (
                  <option key={p}>{p}</option>
                ))}
              </select>
              <Button
                small
                aria-label="Apply priority"
                disabled={priority === null || priority === (it.priority ?? '')}
                onClick={() => run(write([{ op: 'merge-payload', id: it.id, payload: JSON.stringify({ priority: priority ?? '' }) }]))}
              >
                Apply
              </Button>
            </>
          )}
          {!ctx.source && (
            <>
              <label {...stylex.props(s.dt)} htmlFor="act-assignee">
                Assignee
              </label>
              <input id="act-assignee" list="act-assignees" {...stylex.props(x.input)} placeholder={it.assignee ?? 'person name'} value={assignee} onChange={(e) => setAssignee(e.target.value)} />
              <datalist id="act-assignees">
                {known?.map((p) => (
                  <option key={p.id} value={p.title}>
                    {p.kind} {p.id}
                  </option>
                ))}
              </datalist>
              <Button
                small
                disabled={!typed || known === null}
                onClick={() =>
                  run(
                    write([
                      // Reassign, not add: drop the current assignee edge(s) in the same atomic batch.
                      ...ctx.related
                        .filter((r) => r.rel === 'assigned-to' && r.dir === 'out' && r.item.id !== person)
                        .map((r) => ({ op: 'remove-edge' as const, src: it.id, dst: r.item.id, rel: 'assigned-to' })),
                      ...(match ? [] : [{ op: 'upsert-node' as const, id: person, kind: 'Person', title: typed, status: 'active' }]),
                      { op: 'add-edge', src: it.id, dst: person, rel: 'assigned-to' },
                    ]),
                  )
                }
              >
                Assign
              </Button>
            </>
          )}
          <label {...stylex.props(s.dt)} htmlFor="act-rel">
            Relation
          </label>
          <select id="act-rel" {...stylex.props(x.select, s.wide)} value={rel} onChange={(e) => setRel(e.target.value as Relation)}>
            {/* The source owns a mirrored item's assignment and provenance too; the server refuses both. */}
            {RELATIONS.filter((r) => !ctx.source || (r !== 'assigned-to' && r !== 'mirrors')).map((r) => (
              <option key={r}>{r}</option>
            ))}
          </select>
          <label {...stylex.props(s.dt)} htmlFor="act-target">
            Link to
          </label>
          <input id="act-target" list="act-targets" placeholder="Search a title or id" {...stylex.props(x.input, s.wide)} value={target} onChange={(e) => setTarget(e.target.value)} />
          <datalist id="act-targets">
            {found.map((f) => (
              <option key={f.id} value={f.id}>
                {f.kind}: {f.title}
              </option>
            ))}
          </datalist>
          <span {...stylex.props(s.linkActs)}>
            {(['add-edge', 'remove-edge'] as const).map((op) => (
              <Button key={op} small disabled={!targetId} onClick={() => run(write([{ op, src: it.id, dst: targetId, rel }]))}>
                {op === 'add-edge' ? 'Add link' : 'Remove link'}
              </Button>
            ))}
          </span>
        </div>
        {section(
          'History',
          events.length,
          <>
          {historyRead.error && <p role="alert" {...stylex.props(s.note)}>{historyRead.error} <Button small onClick={() => setHistoryRev((n) => n + 1)}>Retry history</Button></p>}
          {historyRead.data === null ? (
            !historyRead.error && <p {...stylex.props(s.note)}>Loading history...</p>
          ) : events.length === 0 ? (
            <p {...stylex.props(s.note)}>No recorded changes.</p>
          ) : (
            <ol aria-label="History" {...stylex.props(s.hist)}>
              {events.map((e) => {
                // The fields a sync changed on this node, each old to new.
                const diff = Object.entries(e.changes?.[id] ?? {});
                return (
                  <li key={e.id}>
                    <span {...stylex.props(s.histMeta)}>
                      {e.ts.replace('T', ' ').slice(0, 16)} {e.actor || 'system'}
                    </span>{' '}
                    {e.summary || e.kind}
                    {diff.length > 0 && (
                      <ul aria-label="Field changes" {...stylex.props(s.diff)}>
                        {diff.map(([k, c]) => (
                          <li key={k}>
                            <span {...stylex.props(s.histMeta)}>{k}</span> <del {...stylex.props(s.old)}>{shown(c.old)}</del> → <ins {...stylex.props(s.new)}>{shown(c.new)}</ins>
                          </li>
                        ))}
                      </ul>
                    )}
                  </li>
                );
              })}
            </ol>
          )}
          </>,
        )}
      </details>
    </div>
  );
}
