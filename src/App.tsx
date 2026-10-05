import * as stylex from '@stylexjs/stylex';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { t } from './tokens/tokens.stylex';
import { bp } from './ui/media.stylex';
import {
  getFrontier,
  getFailures,
  getIncidents,
  getAdapters,
  getReleases,
  getKind,
  getFleetHealth,
  getStats,
  countOf,
  loadScope,
  watch,
  saveScope,
  searchItems,
  whoami,
  type Item,
  type SavedView,
  type Stats,
  type WatchMessage,
} from './lib/api';
import { applyTheme, loadThemePref, type ThemePref } from './lib/theme';
import { canSkipEventReload, isConfigSourcesEvent, publishLiveMessage } from './lib/live';
import { applyPushedChanges, useLoad } from './lib/useLoad';
import { useMedia } from './lib/useMedia';
import { Icon, IconSprite } from './ui/Icon';
import { Empty, IconButton } from './ui/kit';
import { TopBar, type Crumb } from './shell/TopBar';
import { Rail, type NavEntry, type ScopeRow } from './shell/Rail';
import { ItemView } from './views/ItemView';
import { ContextPanel } from './views/ContextPanel';
import { Config } from './views/Config';
import { Activity } from './views/Activity';
import { Order } from './views/Order';
import { Palette, usePaletteHotkey, type PaletteCommand } from './views/Palette';
import { GraphExplorer } from './views/GraphExplorer';
import { Dashboards } from './views/Dashboards';
import { ReleaseView } from './views/ReleaseView';
import { FleetStrip, fleetToCards } from './views/FleetStrip';
import { StatusLine } from './shell/StatusLine';
import { FleetView } from './views/FleetView';
import { MachineFacts } from './views/FleetTables';
import { SaveView, baseOf, boardNav, loadBoards, loadViews, viewNav } from './views/SavedViews';
import { DeclareIncident, NewItem } from './views/Create';
import { Access } from './views/Access';
import { SearchView } from './views/Search';
import { PublicStatusPage } from './PublicStatusPage';
import { useTimeLabelClock } from './views/useMetricFreshnessClock';

// The unified information architecture (docs/design/od/unified/DESIGN.md section 1): top bar, left rail
// (scope tree + nav groups with counts), center view, right context drawer, bottom fleet strip, on one
// viewport-high grid whose regions scroll on their own, separated by 1px seams over the border colour.
// Drawer rule: at 1440px and wider the drawer is a standing grid column; below it overlays the view
// from the right with a scrim, a shadow and a close button. Under 900px the rail is an overlay too and
// the page scrolls under a sticky top bar (the design's small-screen layout).
const s = stylex.create({
  app: {
    display: 'grid',
    gridTemplateColumns: {
      default: `${t.railW} minmax(0, 1fr) ${t.drawerW}`,
      [bp.belowWide]: `${t.railW} minmax(0, 1fr)`,
      [bp.narrow]: 'minmax(0, 1fr)',
    },
    gridTemplateRows: `${t.topH} minmax(0, 1fr) auto`,
    height: { default: '100vh', [bp.narrow]: 'auto' },
    minHeight: { default: 0, [bp.narrow]: '100vh' },
    gap: '1px',
    backgroundColor: t.border,
    color: t.fg,
  },
  main: {
    overflow: { default: 'auto', [bp.narrow]: 'visible' },
    minWidth: 0,
    minHeight: 0,
    backgroundColor: t.bg,
    paddingTop: 0,
    paddingInline: { default: t.sp9, [bp.narrow]: t.sp5 },
    paddingBottom: { default: t.sp10, [bp.narrow]: t.sp9 },
  },
  drawer: {
    overflow: 'auto',
    minWidth: 0,
    minHeight: 0,
    backgroundColor: t.surface,
    paddingTop: t.sp7,
    paddingInline: t.sp8,
    paddingBottom: t.sp10,
    position: { default: 'static', [bp.belowWide]: 'fixed' },
    insetInlineEnd: 0,
    top: t.topH,
    bottom: 0,
    width: { default: 'auto', [bp.belowWide]: `min(${t.drawerW}, 100vw)` },
    zIndex: { default: 'auto', [bp.belowWide]: 30 },
    boxShadow: { default: 'none', [bp.belowWide]: t.shadow3 },
    transform: { default: 'none', [bp.belowWide]: 'translateX(105%)' },
    transitionProperty: 'transform',
    transitionDuration: t.durBase,
    transitionTimingFunction: t.easeOut,
  },
  drawerOpen: { transform: 'none', transitionDuration: t.durDrawer },
  close: { display: { default: 'none', [bp.belowWide]: 'inline-grid' }, float: 'right', marginTop: '-4px', marginInlineEnd: '-8px' },
  scrim: { position: 'fixed', inset: 0, top: t.topH, backgroundColor: t.scrim, zIndex: 29, borderWidth: 0, padding: 0 },
  scrimWide: { display: { default: 'none', [bp.belowWide]: 'block' } },
  scrimNarrow: { display: { default: 'none', [bp.narrow]: 'block' } },
  fleet: { gridColumn: '1 / -1', minWidth: 0, backgroundColor: t.border },
  // The terminal theme adds its status line under the fleet strip.
  withStatus: { gridTemplateRows: `${t.topH} minmax(0, 1fr) auto auto` },
  stale: {
    display: 'flex',
    alignItems: 'center',
    gap: t.sp4,
    marginTop: t.sp6,
    marginBottom: 0,
    paddingBlock: t.sp4,
    paddingInline: t.sp5,
    borderRadius: t.rMd,
    backgroundColor: t.warnSoft,
    boxShadow: `inset 0 0 0 1px ${t.warn}`,
    color: t.fg,
    fontSize: t.fs1,
  },
  // The banner's own ink, underlined: accent text on the warn tint is 4.42:1 in observatory light, under AA.
  staleLink: { color: 'inherit', fontWeight: t.fwEmph, textDecoration: 'underline' },
});

// A rail entry. kind names the node kind the entry lists, which is also what its count tallies.
type Nav = {
  id: string;
  label: string;
  group: string;
  icon: string;
  load?: (scope: string) => Promise<Item[]>;
  empty?: string;
  kind?: string;
  filter?: string; // a saved view's preset status filter
  view?: SavedView; // set on saved-view entries (config views:)
  board?: boolean; // a mirrored tracker board (a View node): its project's list, nothing to save
};

// Nav groups per the design (Views, Entities, Fleet) plus Signals (off-frontier symptoms) and System.
// Entity and Fleet entries list a CONTEXT.md kind verbatim through one loader.
const entity = (kind: string, label: string, group: string, icon = `k-${kind}`): Nav => ({ id: kind, label, group, kind, icon, load: (sc) => getKind(kind, sc) });
export const NAV: Nav[] = [
  { id: 'frontier', label: 'Ready frontier', group: 'Views', icon: 'k-frontier', load: getFrontier, empty: 'No ready work' },
  { id: 'dashboards', label: 'Dashboards', group: 'Views', icon: 'k-dash' },
  { id: 'graph', label: 'Graph', group: 'Views', icon: 'i-graph' },
  { id: 'order', label: 'Order', group: 'Views', icon: 'i-order' },
  entity('Issue', 'Issues', 'Entities'),
  entity('PullRequest', 'PullRequests', 'Entities'),
  entity('ADR', 'ADRs', 'Entities'),
  entity('Plan', 'Plans', 'Entities'),
  entity('Research', 'Research', 'Entities'),
  entity('Dependency', 'Dependencies', 'Entities', 'k-deps'),
  entity('Spec', 'Specs', 'Entities'),
  entity('Project', 'Projects', 'Entities'),
  entity('Workspace', 'Workspaces', 'Entities'),
  entity('Source', 'Sources', 'Entities'),
  { id: 'releases', label: 'Releases', group: 'Entities', icon: 'k-Release', load: getReleases, empty: 'No releases', kind: 'Release' },
  { id: 'failures', label: 'Failures', group: 'Signals', icon: 'k-Failure', load: getFailures, empty: 'No failures', kind: 'Failure' },
  { id: 'incidents', label: 'Incidents', group: 'Signals', icon: 'k-Incident', load: getIncidents, empty: 'No incidents', kind: 'Incident' },
  entity('Runner', 'Runners', 'Fleet'),
  entity('Machine', 'Machines', 'Fleet'),
  entity('Pipeline', 'Pipelines', 'Fleet'),
  entity('Job', 'Jobs', 'Fleet'),
  entity('Deployment', 'Deployments', 'Fleet'),
  entity('AgentSlot', 'Agent slots', 'Fleet'),
  entity('AgentRunner', 'Agent runners', 'Fleet'),
  entity('Person', 'People', 'People'),
  entity('Team', 'Teams', 'People'),
  { id: 'adapters', label: 'Adapters', group: 'System', icon: 'k-Adapter', load: getAdapters, empty: 'No adapters registered', kind: 'Adapter' },
  { id: 'activity', label: 'Activity', group: 'System', icon: 'i-activity' },
  { id: 'access', label: 'Access', group: 'System', icon: 'k-Team' },
  { id: 'config', label: 'Config', group: 'System', icon: 'i-config' },
];
const GROUPS = ['Views', 'Entities', 'Signals', 'Fleet', 'People', 'System'];

// These mutation kinds are emitted by the graph write path and need fresh aggregates and active views.
const GRAPH_ITEM_EVENTS = new Set(['upsert-node', 'title_update', 'set-status', 'merge-payload', 'add-edge', 'remove-edge']);
const GRAPH_ENTITY_KINDS = new Set([
  'Issue', 'PullRequest', 'Project', 'Pipeline', 'Job', 'Deployment', 'Commit', 'Release', 'Research', 'ADR', 'Plan',
  'Spec', 'Workspace', 'Folder', 'Repository', 'View', 'Machine', 'Runner', 'Dependency', 'Person', 'Tenant', 'Team',
  'Failure', 'Incident', 'AgentSlot', 'AgentRunner',
]);
const FLEET_RESOURCE_KINDS = new Set(['Machine', 'Runner', 'Pipeline', 'Job', 'Deployment', 'Incident']);
const GRAPH_FIELD_EVENTS = new Set(['upsert-node', 'title_update', 'set-status', 'merge-payload']);
const IDENTITY_GRAPH_EVENTS = new Set(['upsert-node', 'title_update', 'add-edge', 'remove-edge']);
const FLEET_EVENTS = new Set(['machine_health', 'incident', 'fleet', 'forget', 'schedule', 'claim', 'release-claim', 'enroll']);
// Known event kinds have targeted routing below; unknown kinds reconcile conservatively.
const NON_GRAPH_EVENTS = new Set([
  'machine_health', 'stats_snapshot', 'source_config', 'knowledge', 'knowledge_sync', 'incident', 'oncall', 'progress', 'error', 'failure',
  'fleet', 'forget', 'schedule', 'claim', 'release-claim', 'enroll', 'quality', 'release', 'outbox_link',
  'search_index', 'drill',
]);
const RESET_EVENTS = new Set(['bootstrap', 'reset', 'sync']);

function hasCompleteGraphFieldChanges(event: WatchMessage) {
  if (!GRAPH_FIELD_EVENTS.has(event.kind) || event.truncated || event.nodeCount !== 1 || event.nodes?.length !== 1) return false;
  const [id] = event.nodes;
  const fields = event.changes?.[id];
  return Object.keys(event.changes ?? {}).length === 1 && !!fields && Object.keys(fields).length > 0;
}

function explicitlyNonFleetKinds(event: WatchMessage) {
  const nodes = event.nodes ?? [];
  if (!GRAPH_ITEM_EVENTS.has(event.kind) || event.truncated || event.nodeCount !== nodes.length || nodes.length === 0) return false;
  return nodes.every((id) => {
    const kind = event.changes?.[id]?.kind;
    return !!kind && typeof kind.new === 'string' && !FLEET_RESOURCE_KINDS.has(kind.new) &&
      (kind.old == null || typeof kind.old === 'string' && !FLEET_RESOURCE_KINDS.has(kind.old));
  });
}

function isSingleTitleUpdate(event: WatchMessage) {
  if ((event.kind !== 'upsert-node' && event.kind !== 'title_update') || event.truncated || event.nodeCount !== 1 || event.nodes?.length !== 1) return false;
  if (event.kind === 'title_update') return Object.keys(event.changes ?? {}).length === 0;
  const [id] = event.nodes;
  const fields = event.changes?.[id];
  const title = fields?.title;
  return Object.keys(event.changes ?? {}).length === 1 && Object.keys(fields ?? {}).length === 1 &&
    typeof title?.old === 'string' && typeof title.new === 'string' && title.old !== title.new;
}

function mayChangeScopeTree(event: WatchMessage, scopeIDs: Set<string>) {
  if (event.kind === 'sync' || event.kind === 'reset' || event.kind === 'bootstrap' || event.kind === 'add-edge' || event.kind === 'remove-edge') return true;
  if (GRAPH_FIELD_EVENTS.has(event.kind)) {
    const nodes = event.nodes ?? [];
    if (event.truncated || event.nodeCount !== nodes.length) return true;
    if (nodes.some((id) => scopeIDs.has(id))) return true;
    return !isSingleTitleUpdate(event);
  }
  return !NON_GRAPH_EVENTS.has(event.kind);
}

function sloBudgetTarget(event: WatchMessage) {
  if (event.kind !== 'slo_error_budget' || event.truncated || event.nodeCount !== 1 || event.nodes?.length !== 1) return undefined;
  const [target] = event.nodes;
  if (!target || target.length > 512 || Object.keys(event.changes ?? {}).length !== 1) return undefined;
  const changes = event.changes?.[target];
  if (!changes || Object.keys(changes).length === 0 || Object.keys(changes).length > 2) return undefined;
  const budget = changes['health.errorBudget'];
  if (!budget) return undefined;
  const validBudget = (value: unknown) => value == null || (typeof value === 'number' && Number.isFinite(value));
  if (!validBudget(budget.old) || !validBudget(budget.new)) return undefined;
  const observed = changes['healthObservedAt.errorBudget'];
  const validTime = (value: unknown) => value == null || (typeof value === 'string' && value.length <= 64);
  if (observed && (!validTime(observed.old) || !validTime(observed.new))) return undefined;
  if (Object.keys(changes).some((path) => path !== 'health.errorBudget' && path !== 'healthObservedAt.errorBudget')) return undefined;
  return target;
}

// "All workspaces" (level 1), each Workspace (2) with its Repositories (3), then any Repository under no
// Workspace (2).
const ALL: ScopeRow = { id: '', title: 'All workspaces', kind: '', level: 1 };

// scopeTree flattens Workspace -> Repository nesting into ARIA tree rows. nested[i] is the Repositories
// transitively part-of ws[i], so a Repository can be listed by several Workspaces; it is placed once,
// under the one listing the fewest (the innermost when Workspaces nest), so row ids stay unique.
// ponytail: one Workspace level; a nested Workspace is listed flat beside its parent, add recursion
// when a deployment nests them.
export function scopeTree(ws: Item[], repos: Item[], nested: Item[][]): ScopeRow[] {
  const owner = new Map<string, number>();
  nested.forEach((rs, i) =>
    rs.forEach((r) => {
      const o = owner.get(r.id);
      if (o === undefined || rs.length < nested[o].length) owner.set(r.id, i);
    }),
  );
  const row = (it: Item, level: number): ScopeRow => ({ id: it.id, title: it.title, kind: it.kind, level });
  return [
    ALL,
    ...ws.flatMap((w, i) => [row(w, 2), ...nested[i].filter((r) => owner.get(r.id) === i).map((r) => row(r, 3))]),
    ...repos.filter((r) => !owner.has(r.id)).map((r) => row(r, 2)),
  ];
}

// crumbsOf is the scope's breadcrumb: All workspaces, the enclosing Workspace, then the scope itself.
export function crumbsOf(tree: ScopeRow[], scope: string): Crumb[] {
  const i = tree.findIndex((r) => r.id === scope);
  if (i <= 0) return [ALL];
  const out: Crumb[] = [tree[i]];
  for (let j = i - 1, lvl = tree[i].level; j > 0; j--)
    if (tree[j].level < lvl) {
      out.unshift(tree[j]);
      lvl = tree[j].level;
    }
  return [ALL, ...out];
}

// The open work in a scope: what the tree's counts tally.
export const openWorkOf = (st: Stats) => st.openWork.reduce((a, c) => a + c.n, 0);

// The route is #/<view>[?<query>]: the search page reads q, Activity reads actor.
const routeFromHash = () => {
  const h = location.hash.replace(/^#\/?/, '');
  const i = h.indexOf('?');
  return { view: decodeURIComponent(i < 0 ? h : h.slice(0, i)) || 'frontier', query: i < 0 ? '' : h.slice(i + 1) };
};
const viewFromHash = () => routeFromHash().view;
const loadExpanded = () => {
  try {
    const v = JSON.parse(localStorage.getItem('rice.open') ?? 'null');
    return Array.isArray(v) ? new Set<string>(v) : null;
  } catch {
    return null;
  }
};

function ConsoleApp() {
  const [pref, setPref] = useState<ThemePref>(loadThemePref);
  const [scope, setScope] = useState(loadScope);
  const [tree, setTree] = useState<ScopeRow[]>([ALL]);
  const scopeTreeIDs = useRef(new Set<string>());
  scopeTreeIDs.current = new Set(tree.map((row) => row.id));
  // null until the user toggles a Workspace: every Workspace starts expanded.
  const [expanded, setExpanded] = useState<Set<string> | null>(loadExpanded);
  const [railOpen, setRailOpen] = useState(false);
  const [view, setView] = useState(viewFromHash);
  const [query, setQuery] = useState(() => routeFromHash().query);
  const param = (k: string) => new URLSearchParams(query).get(k) ?? '';
  const [selected, setSelected] = useState<Item | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [fleetSelectionRevision, setFleetSelectionRevision] = useState(0);
  const lastSelectedMachine = useRef<string | null>(null);
  const liveUi = useRef({ view, drawerOpen, paletteOpen, selectedId: selected?.id, selectedKind: selected?.kind });
  liveUi.current = { view, drawerOpen, paletteOpen, selectedId: selected?.id, selectedKind: selected?.kind };
  // live reconciles derived queries after /api/watch; useLoad applies pushed field deltas immediately.
  const [live, setLive] = useState(0);
  const [configLive, setConfigLive] = useState(0);
  const [scopeTreeLive, setScopeTreeLive] = useState(0);
  const [aggregateLive, setAggregateLive] = useState(0);
  const [identityLive, setIdentityLive] = useState(0);
  const identityNodeIDs = useRef(new Set<string>());
  const identityLoaded = useRef(false);
  const [fleetLive, setFleetLive] = useState(0);
  const [packetLive, setPacketLive] = useState(0);
  const [paletteLive, setPaletteLive] = useState(0);
  const [savedViewsLive, setSavedViewsLive] = useState(0);
  const [boardsLive, setBoardsLive] = useState(0);
  const [sloStatsLive, setSloStatsLive] = useState(0);
  const knownSloBudgetTargets = useRef({ scope, ids: new Set<string>() });
  const boardsReady = useRef(false);
  const boardLoadsPending = useRef(0);
  const knownBoardIDs = useRef(new Set<string>());
  const knownFleetIDs = useRef(new Set<string>());
  const [configSourcesRevision, setConfigSourcesRevision] = useState(0);
  const [sourceConfigRevision, setSourceConfigRevision] = useState(0);
  const [sourceStatusRevision, setSourceStatusRevision] = useState(0);
  const [activityReconcile, setActivityReconcile] = useState(0);
  // Saved views (config views:) join the rail's Views group; filter is the open list's status filter.
  const [views, setViews] = useState<SavedView[]>([]);
  const knownSavedViewIDs = useRef(new Set<string>());
  knownSavedViewIDs.current = new Set(views.map((savedView) => savedView.id));
  const viewWriteRevision = useRef(0);
  const viewWrites = useRef(new Map<string, { revision: number; view: SavedView }>());
  const [boards, setBoards] = useState<Item[]>([]);
  const [filter, setFilter] = useState<string | null>(null);
  // A drilldown (a Dashboards tile) opens a list with its status filter preset.
  const [drill, setDrill] = useState<{ view: string; filter: string } | null>(null);
  const wide = useMedia('(min-width: 1440px)');
  const allNav = useMemo<Nav[]>(
    () => [...NAV, ...views.map((v) => ({ ...viewNav(v), icon: 'k-View' })), ...boards.map((b) => ({ ...boardNav(b), icon: 'k-View' }))],
    [views, boards],
  );

  useEffect(() => applyTheme(pref), [pref]);

  // A burst of events (a sync, or the stream's replay on connect) coalesces into one bump.
  // ponytail: fixed 250ms window; make it adaptive if refetch cost ever dominates.
  useEffect(() => {
    let pending: ReturnType<typeof setTimeout> | undefined;
    let scopeTreePending: ReturnType<typeof setTimeout> | undefined;
    let aggregatePending: ReturnType<typeof setTimeout> | undefined;
    let identityPending: ReturnType<typeof setTimeout> | undefined;
    let fleetPending: ReturnType<typeof setTimeout> | undefined;
    let packetPending: ReturnType<typeof setTimeout> | undefined;
    let palettePending: ReturnType<typeof setTimeout> | undefined;
    let savedViewsPending: ReturnType<typeof setTimeout> | undefined;
    let boardsPending: ReturnType<typeof setTimeout> | undefined;
    let sloStatsPending: ReturnType<typeof setTimeout> | undefined;
    let activityPending: ReturnType<typeof setTimeout> | undefined;
    let configSourcesPending: ReturnType<typeof setTimeout> | undefined;
    let sourceStatusPending: ReturnType<typeof setTimeout> | undefined;
    let sourceConfigPending = false;
    let configReloadPending = false;
    const reconcileActivity = () => {
      activityPending ??= setTimeout(() => {
        activityPending = undefined;
        setActivityReconcile((n) => n + 1);
      }, 250);
    };
    const stop = watch((event) => {
      const knownEvent = !!event && (GRAPH_ITEM_EVENTS.has(event.kind) || NON_GRAPH_EVENTS.has(event.kind));
      const unknownEvent = !!event && !knownEvent && !RESET_EVENTS.has(event.kind);
      const unknownGraphChange = unknownEvent && Object.values(event.changes ?? {}).some((fields) =>
        Object.hasOwn(fields, 'kind') || Object.hasOwn(fields, 'status'));
      const unknownGraphFieldChange = unknownEvent && Object.values(event.changes ?? {}).some((fields) =>
        Object.keys(fields).some((field) => field !== 'kind' && field !== 'status'));
      let unclassifiedUnknownEvent = false;
      let refreshIdentity = !knownEvent;
      let refreshFleet = !knownEvent;
      let refreshPacket = !knownEvent;
      let refreshPalette = !knownEvent;
      let refreshSavedViews = !knownEvent;
      let refreshBoards = !knownEvent;
      if (event) {
        publishLiveMessage(event);
        if (event.kind === 'search_index' && Array.isArray(event.nodes) && event.nodes.length > 0 &&
          event.nodes.every((id) => typeof id === 'string' && id.length > 0) &&
          event.nodeCount === event.nodes.length && event.truncated !== true) return;
        const singleTitleUpdate = isSingleTitleUpdate(event);
        const nodes = event.nodes ?? [];
        const unknownNodeIDs = new Set([
          ...scopeTreeIDs.current,
          ...identityNodeIDs.current,
          ...knownFleetIDs.current,
          ...knownSavedViewIDs.current,
          ...knownBoardIDs.current,
          ...(liveUi.current.selectedId ? [liveUi.current.selectedId] : []),
        ]);
        unclassifiedUnknownEvent = !!unknownEvent && (
          unknownGraphFieldChange || event.truncated === true || event.nodeCount !== nodes.length || nodes.length === 0 ||
          nodes.some((id) => !unknownNodeIDs.has(id) && !GRAPH_ENTITY_KINDS.has(String(event.changes?.[id]?.kind?.new)))
        );
        if (event.kind === 'progress') {
          if (liveUi.current.selectedId && (nodes.includes(liveUi.current.selectedId) || event.truncated === true)) {
            packetPending ??= setTimeout(() => {
              packetPending = undefined;
              setPacketLive((n) => n + 1);
            }, 250);
          }
          return;
        }
        setTree((current) => applyPushedChanges(current, event));
        setViews((current) => applyPushedChanges(current, event));
        setBoards((current) => applyPushedChanges(current, event));
        setSelected((current) => (current ? applyPushedChanges(current, event) : current));
        if (event.kind === 'bootstrap' || event.kind === 'reset' || (singleTitleUpdate && liveUi.current.view === 'activity')) reconcileActivity();
        if (event.kind === 'stats_snapshot' || event.kind === 'drill') return;
        if (isConfigSourcesEvent(event)) {
          if (event.kind === 'source_config' || liveUi.current.view === 'config' || liveUi.current.selectedKind === 'Source') {
            if (event.kind === 'source_config') sourceConfigPending = true;
            configSourcesPending ??= setTimeout(() => {
              configSourcesPending = undefined;
              setConfigSourcesRevision((n) => n + 1);
              if (sourceConfigPending) {
                sourceConfigPending = false;
                setSourceConfigRevision((n) => n + 1);
              }
            }, 250);
          }
          if (event.kind === 'source_status') {
            sourceStatusPending ??= setTimeout(() => {
              sourceStatusPending = undefined;
              setSourceStatusRevision((n) => n + 1);
            }, 250);
            if (liveUi.current.paletteOpen) {
              palettePending ??= setTimeout(() => {
                palettePending = undefined;
                setPaletteLive((n) => n + 1);
              }, 250);
            }
          }
          return;
        }
        if (event.kind === 'view') {
          savedViewsPending ??= setTimeout(() => {
            savedViewsPending = undefined;
            setSavedViewsLive((n) => n + 1);
          }, 250);
          return;
        }
        const budgetTarget = sloBudgetTarget(event);
        if (event.kind === 'slo_error_budget' && !budgetTarget) {
          sloStatsPending ??= setTimeout(() => {
            sloStatsPending = undefined;
            setSloStatsLive((n) => n + 1);
          }, 250);
          return;
        }
        if (budgetTarget) {
          const budgetWasLoaded = knownSloBudgetTargets.current.ids.has(budgetTarget);
          if (event.changes?.[budgetTarget]?.['health.errorBudget'].new == null) {
            knownSloBudgetTargets.current.ids.delete(budgetTarget);
          }
          if (liveUi.current.selectedId === budgetTarget) {
            packetPending ??= setTimeout(() => {
              packetPending = undefined;
              setPacketLive((n) => n + 1);
            }, 250);
          }
          if (!budgetWasLoaded) {
            sloStatsPending ??= setTimeout(() => {
              sloStatsPending = undefined;
              setSloStatsLive((n) => n + 1);
            }, 250);
          }
          return;
        }
        const titleChangedNode = singleTitleUpdate ? event.nodes?.[0] : undefined;
        const addsScopeResource = nodes.some((id) =>
          event.changes?.[id]?.kind?.new === 'Workspace' || event.changes?.[id]?.kind?.new === 'Repository');
        const scopeTreeNeedsRefresh = unknownEvent
          ? unclassifiedUnknownEvent || event.truncated === true || addsScopeResource || nodes.some((id) => scopeTreeIDs.current.has(id))
          : titleChangedNode
            ? scopeTreeIDs.current.has(titleChangedNode)
            : mayChangeScopeTree(event, scopeTreeIDs.current);
        if (scopeTreeNeedsRefresh) {
          scopeTreePending ??= setTimeout(() => {
            scopeTreePending = undefined;
            setScopeTreeLive((n) => n + 1);
          }, 250);
        }
        const assignmentIdentityChanged = (event.kind === 'claim' || event.kind === 'release-claim') &&
          (!identityLoaded.current || nodes.some((id) => identityNodeIDs.current.has(id)));
        if (assignmentIdentityChanged || IDENTITY_GRAPH_EVENTS.has(event.kind) &&
          (!identityLoaded.current || event.truncated || event.nodeCount !== nodes.length || nodes.some((id) => identityNodeIDs.current.has(id)))) {
          identityPending ??= setTimeout(() => {
            identityPending = undefined;
            setIdentityLive((n) => n + 1);
          }, 250);
        }
        if (unknownEvent) {
          refreshIdentity = unclassifiedUnknownEvent;
          const addsFleetResource = nodes.some((id) =>
            ['Machine', 'Runner', 'Pipeline', 'Job', 'Deployment', 'Incident'].includes(String(event.changes?.[id]?.kind?.new)));
          refreshFleet = unclassifiedUnknownEvent || event.truncated === true || addsFleetResource || nodes.some((id) => knownFleetIDs.current.has(id));
          refreshPacket = !!liveUi.current.selectedId &&
            (nodes.includes(liveUi.current.selectedId) || event.truncated === true || unclassifiedUnknownEvent && liveUi.current.drawerOpen);
          refreshPalette = liveUi.current.paletteOpen;
          refreshSavedViews = unclassifiedUnknownEvent || nodes.some((id) => knownSavedViewIDs.current.has(id));
          refreshBoards = unclassifiedUnknownEvent || nodes.some((id) => knownBoardIDs.current.has(id));
          if (unclassifiedUnknownEvent || event.truncated === true || nodes.some((id) => identityNodeIDs.current.has(id))) {
            identityPending ??= setTimeout(() => {
              identityPending = undefined;
              setIdentityLive((n) => n + 1);
            }, 250);
          }
        }
        if (canSkipEventReload(event, liveUi.current)) return;
        if (NON_GRAPH_EVENTS.has(event.kind)) {
          refreshFleet = FLEET_EVENTS.has(event.kind);
          refreshPacket = event.kind !== 'machine_health' && event.kind !== 'knowledge' && event.kind !== 'knowledge_sync' && !!liveUi.current.selectedId &&
            (liveUi.current.drawerOpen || nodes.includes(liveUi.current.selectedId));
          refreshPalette = event.kind !== 'machine_health' && liveUi.current.paletteOpen;
        }
        if (GRAPH_ITEM_EVENTS.has(event.kind)) {
          refreshIdentity = false;
          const changedNode = nodes[0] ?? '';
          refreshFleet = event.pipelineSeriesChanged === true || !explicitlyNonFleetKinds(event) && (!singleTitleUpdate || ['dashboards', 'Machine', 'Runner', 'Pipeline'].includes(liveUi.current.view) ||
            singleTitleUpdate && knownFleetIDs.current.has(changedNode) ||
            nodes.includes(liveUi.current.selectedId ?? '') && ['Machine', 'Runner', 'Pipeline'].includes(liveUi.current.selectedKind ?? ''));
          const adrChainChanged = liveUi.current.selectedKind === 'ADR' && (event.kind === 'add-edge' || event.kind === 'remove-edge');
          refreshPacket = !!liveUi.current.selectedId && (liveUi.current.drawerOpen || (event.nodes?.includes(liveUi.current.selectedId) ?? false) || adrChainChanged);
          refreshPalette = liveUi.current.paletteOpen;
          refreshSavedViews = false;
          refreshBoards = singleTitleUpdate
            ? boardLoadsPending.current > 0 || knownBoardIDs.current.has(changedNode)
            : !hasCompleteGraphFieldChanges(event) || !changedNode || event.changes?.[changedNode]?.kind?.new === 'View' ||
              !boardsReady.current || boardLoadsPending.current > 0;
        }
      } else {
        reconcileActivity();
      }
      if (!event || event.kind !== 'machine_health') {
        // Graph titles and knowledge file edits are not configuration or source-health fields.
        // Retain a relevant publication when it shares the timer with a title burst.
        if (!event || event.kind !== 'title_update' && event.kind !== 'knowledge' && event.kind !== 'knowledge_sync') configReloadPending = true;
        pending ??= setTimeout(() => {
          pending = undefined;
          setLive((n) => n + 1);
          if (configReloadPending) {
            configReloadPending = false;
            setConfigLive((n) => n + 1);
          }
        }, 250);
      }
      if (event?.kind !== 'machine_health' && (!unknownEvent || unknownGraphChange || unclassifiedUnknownEvent) && (!event || event.kind !== 'title_update')) {
        aggregatePending ??= setTimeout(() => {
          aggregatePending = undefined;
          setAggregateLive((n) => n + 1);
        }, 250);
      }
      if (refreshIdentity) {
        identityPending ??= setTimeout(() => {
          identityPending = undefined;
          setIdentityLive((n) => n + 1);
        }, 250);
      }
      if (refreshFleet) {
        fleetPending ??= setTimeout(() => {
          fleetPending = undefined;
          setFleetLive((n) => n + 1);
        }, 250);
      }
      if (refreshPacket) {
        packetPending ??= setTimeout(() => {
          packetPending = undefined;
          setPacketLive((n) => n + 1);
        }, 250);
      }
      if (refreshPalette) {
        palettePending ??= setTimeout(() => {
          palettePending = undefined;
          setPaletteLive((n) => n + 1);
        }, 250);
      }
      if (refreshSavedViews) {
        savedViewsPending ??= setTimeout(() => {
          savedViewsPending = undefined;
          setSavedViewsLive((n) => n + 1);
        }, 250);
      }
      if (refreshBoards) {
        boardsPending ??= setTimeout(() => {
          boardsPending = undefined;
          setBoardsLive((n) => n + 1);
        }, 250);
      }
    });
    return () => {
      stop();
      clearTimeout(pending);
      clearTimeout(scopeTreePending);
      clearTimeout(aggregatePending);
      clearTimeout(identityPending);
      clearTimeout(fleetPending);
      clearTimeout(packetPending);
      clearTimeout(palettePending);
      clearTimeout(savedViewsPending);
      clearTimeout(boardsPending);
      clearTimeout(sloStatsPending);
      clearTimeout(activityPending);
      clearTimeout(configSourcesPending);
      clearTimeout(sourceStatusPending);
    };
  }, []);

  // The view is in the URL (#/<view>), so every view is linkable and Back returns to the last one.
  useEffect(() => {
    const onHash = () => {
      const r = routeFromHash();
      setView(r.view);
      setQuery(r.query);
    };
    window.addEventListener('popstate', onHash);
    window.addEventListener('hashchange', onHash);
    return () => {
      window.removeEventListener('popstate', onHash);
      window.removeEventListener('hashchange', onHash);
    };
  }, []);

  usePaletteHotkey(setPaletteOpen);

  // show=false updates the standing selection without changing overlay visibility.
  const open = useCallback((it: Item | null, show = true) => {
    setSelected(it);
    if (show) setDrawerOpen(!!it);
    if (it?.kind === 'Machine') {
      if (lastSelectedMachine.current !== it.id) setFleetSelectionRevision((revision) => revision + 1);
      lastSelectedMachine.current = it.id;
    } else {
      lastSelectedMachine.current = null;
    }
  }, []);
  const changeScope = (sc: string) => {
    setScope(sc);
    saveScope(sc);
    open(null);
    setRailOpen(false);
  };
  const go = useCallback(
    (id: string, params: Record<string, string> = {}) => {
      const q = new URLSearchParams(params).toString();
      const r = routeFromHash();
      if (r.view !== id || r.query !== q) history.pushState(null, '', `#/${encodeURIComponent(id)}${q ? `?${q}` : ''}`);
      setView(id);
      setQuery(q);
      setRailOpen(false);
      // The graph centers on the open item, so going there keeps the selection.
      if (id !== 'graph') open(null);
    },
    [open],
  );
  const toggle = (id: string, to?: boolean) =>
    setExpanded((cur) => {
      const next = new Set(cur ?? tree.filter((r) => r.kind === 'Workspace').map((r) => r.id));
      if (to ?? !next.has(id)) next.add(id);
      else next.delete(id);
      localStorage.setItem('rice.open', JSON.stringify([...next]));
      return next;
    });

  // Esc closes the drawer and rail overlays; '/' opens the palette (as Cmd/Ctrl+K does).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (/INPUT|SELECT|TEXTAREA/.test((e.target as HTMLElement).tagName) || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === '/') {
        e.preventDefault();
        setPaletteOpen(true);
      } else if (e.key === 'Escape') {
        setDrawerOpen(false);
        setRailOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // The scope tree: every Workspace with the Repositories part-of it (one scoped lookup each), then
  // any Repository under no Workspace.
  const treeRead = useLoad(() => Promise.all([getKind('Workspace'), getKind('Repository')])
    .then(async ([ws, repos]) => scopeTree(ws, repos, await Promise.all(ws.map((w) => getKind('Repository', w.id))))),
  [scopeTreeLive], true, []).data;
  useEffect(() => {
    if (!treeRead) return;
    setTree(treeRead);
    // A first visit (no scope chosen yet) opens on the first Workspace, as the design does; choosing
    // All workspaces is remembered like any other scope.
    const first = treeRead.find((r) => r.kind === 'Workspace');
    if (first && localStorage.getItem('rice.scope') === null) setScope(first.id);
  }, [treeRead]);

  const savedViewRead = useLoad(() => {
    const requestedAt = viewWriteRevision.current;
    return loadViews().then((vs) => ({ vs, requestedAt }));
  }, [savedViewsLive], true, []).data;
  useEffect(() => {
    if (!savedViewRead) return;
    const { vs, requestedAt } = savedViewRead;
    const writes = [...viewWrites.current.values()].filter((write) => write.revision > requestedAt);
    setViews(writes.length ? [...new Map([...vs, ...writes.map((write) => write.view)].map((view) => [view.id, view])).values()] : vs);
  }, [savedViewRead]);

  const boardRead = useLoad(() => {
    boardLoadsPending.current++;
    return loadBoards().finally(() => { boardLoadsPending.current--; });
  }, [boardsLive], true, []).data;
  useEffect(() => {
    if (!boardRead) return;
    knownBoardIDs.current = new Set(boardRead.map((board) => board.id));
    boardsReady.current = true;
    setBoards(boardRead);
  }, [boardRead]);

  // Each tree row's open-work count, all from one unscoped rollup (byScope), refreshed on live changes.
  // A request per row flooded the browser's connections at hundreds of repos and starved the drawer.
  const countRead = useLoad(getStats, [aggregateLive], true, []).data;
  const counts = useMemo<Record<string, number>>(() => {
    if (!countRead) return {};
    const by = new Map(countRead.byScope.map((c) => [c.label, c.n]));
    return Object.fromEntries(tree.map((r) => [r.id, r.id ? (by.get(r.id) ?? 0) : openWorkOf(countRead)]));
  }, [tree, countRead]);

  const fleet = useLoad(getFleetHealth, [fleetLive, fleetSelectionRevision], true, []);
  knownFleetIDs.current = new Set((fleet.data?.machines ?? []).flatMap(({ machine, runners, runnerState }) => [
    machine.id,
    ...(runners ?? []).map((runner) => runner.id),
    ...Object.keys(runnerState),
  ]));
  // Who the server attributes this session's writes to (GET /api/whoami).
  const me = useLoad(whoami, [identityLive], true, []).data;
  identityNodeIDs.current = new Set([me?.person, ...(me?.memberships ?? []).map((membership) => membership.scope)].filter((id): id is string => !!id));
  identityLoaded.current = me !== null;
  // Graph counts for the scope: the rail's counts and the Dashboards tiles. A live refresh keeps the
  // counts on screen; a scope change drops them, since each answer is tagged with its scope.
  const stats = useLoad(() => getStats(scope).then((d) => ({ scope, d })), [scope, aggregateLive, sourceConfigRevision, sourceStatusRevision, sloStatsLive], true, [scope]);
  const st = stats.data?.scope === scope ? stats.data.d : null;
  const sourceExpiries = st?.sourceExpiries ?? [];
  const sourceNow = useTimeLabelClock([], undefined, [], [], sourceExpiries.map((source) => Date.parse(source.freshUntil)));
  const staleSources = [...new Set([
    ...(st?.staleSources ?? []),
    ...sourceExpiries.filter((source) => !Number.isFinite(Date.parse(source.freshUntil)) || sourceNow > Date.parse(source.freshUntil)).map((source) => source.name),
  ])];
  if (knownSloBudgetTargets.current.scope !== scope) {
    knownSloBudgetTargets.current = { scope, ids: new Set() };
  }
  for (const budget of st?.errorBudgets ?? []) knownSloBudgetTargets.current.ids.add(budget.target);
  const countFor = (n: Nav) => (n.id === 'frontier' ? st?.frontierSize : n.kind && st ? countOf(st.byKind, n.kind) : undefined);

  const nav = allNav.find((n) => n.id === view) ?? NAV[0];
  const sourceListRevision = nav.kind === 'Source' || (nav.view?.op === 'order' && nav.view.kind === 'Source') ? sourceStatusRevision : 0;
  // A saved-view index refresh replaces rail objects, but only query fields change its loader.
  // Keep viewNav as the query owner; titles and newly saved neighbors do not reread the open list.
  const queryLoad = useMemo(() => nav.view ? viewNav(nav.view).load : nav.load,
    [nav.view?.op, nav.view?.kind, nav.view?.scope, nav.view ? undefined : nav.load]);
  // Scope and live revisions still reconcile the active query in place.
  const load = useMemo(() => queryLoad ? () => queryLoad(scope) : undefined,
    [queryLoad, scope, live, sourceListRevision]);

  const search = useCallback((q: string) => searchItems(q, scope), [scope]);
  // The palette opens on the scope's ready work, as the design does.
  const suggest = useCallback(() => getFrontier(scope), [scope]);
  const commands: PaletteCommand[] = allNav.map((n) => ({ id: n.id, label: `Go to ${n.label}`, run: () => go(n.id) }));
  const scopeRow = tree.find((r) => r.id === scope);
  const scopeTitle = scopeRow?.title ?? (scope || 'All workspaces');
  const expandedSet = expanded ?? new Set(tree.filter((r) => r.kind === 'Workspace').map((r) => r.id));

  // The lists that can make a new node: Releases, the authored work kinds, and Incidents (declared).
  const created = () => setLive((n) => n + 1);
  const createFor = (v: string) =>
    v === 'releases' ? (
      <NewItem kind="Release" scope={scope} reload={live} onCreated={created} />
    ) : v === 'Issue' || v === 'Plan' || v === 'ADR' ? (
      <NewItem kind={v} scope={scope} reload={live} onCreated={created} />
    ) : v === 'incidents' ? (
      <DeclareIncident scope={scope} onDeclared={created} />
    ) : undefined;

  let body;
  // The graph opens centred on the selection, else on the scope (the design's graph.html), else, at All
  // workspaces, on the most connected nodes (never one arbitrary first Workspace or Repository, which on a
  // live graph was often isolated); a scope change starts it afresh (keyed), while opening a node's
  // packet from it leaves the centre where it is.
  if (view === 'graph') body = <GraphExplorer key={scope} rootId={selected?.id ?? scope} scope={scope} reload={live + sourceStatusRevision} onOpen={(it) => open(it)} />;
  else if (view === 'dashboards')
    body = (
      <Dashboards
        stats={st}
        error={stats.error}
        fleet={fleet.data}
        scopeTitle={scopeTitle}
        scope={scope}
        reload={live}
        onOpen={(it) => open(it)}
        onDrill={(v, f) => {
          setDrill(f ? { view: v, filter: f } : null);
          go(v);
        }}
      />
    );
  else if (view === 'Machine' || view === 'Runner' || view === 'Pipeline')
    body = <FleetView kind={view} fleet={fleet.data} error={fleet.error} scope={scope} reload={live} onOpen={(it) => open(it)} selectedId={selected?.id} me={me} />;
  else if (view === 'config') body = <Config reload={configLive} sourcesReload={configSourcesRevision} sourcesConfigReload={sourceConfigRevision} />;
  else if (view === 'access') body = <Access scope={scope} scopeTitle={scopeTitle} me={me} reload={live} />;
  else if (view === 'activity') body = <Activity key={param('actor')} reconcile={activityReconcile} onOpen={(it) => open(it)} actor={param('actor')} />;
  else if (view === 'search')
    body = <SearchView key={param('q')} q={param('q')} reload={live + sourceStatusRevision} onQuery={(q) => go('search', { q })} search={search} scopeTitle={scopeTitle} selectedId={selected?.id} onSelect={open} />;
  else if (view === 'order') body = <Order scope={scope} reload={live} onSelect={(it) => open(it)} />;
  else if (load)
    body = (
      // Keyed by view and scope: moving there starts fresh (filter, keyboard row); a live refresh
      // (a new load, same key) refetches in place.
      <>
        <ItemView
          key={`${view}|${scope}`}
          title={nav.label}
          scopeTitle={scopeTitle}
          load={load}
          queryDeps={[nav.id, scope, nav.view?.op, nav.view?.scope, nav.view?.kind]}
          empty={nav.empty ?? `No ${nav.label.toLowerCase()}`}
          selectedId={selected?.id}
          onSelect={open}
          initialFilter={nav.filter ?? (drill?.view === view ? drill.filter : null)}
          onFilterChange={setFilter}
          groupByRepository={scopeRow?.kind !== 'Repository'}
          frontier={view === 'frontier'}
          autoSelect
          scope={scope}
          me={me?.person ?? ''}
          actions={createFor(view)}
        />
        {!nav.board && (
          <SaveView
            base={baseOf(nav.id, nav.view)}
            scope={nav.view?.scope ?? scope}
            filter={filter}
            onSaved={(v) => {
              const revision = ++viewWriteRevision.current;
              viewWrites.current.set(v.id, { revision, view: v });
              setViews((vs) => [...vs.filter((x) => x.id !== v.id), v]);
            }}
          />
        )}
      </>
    );

  const railNav: NavEntry[] = allNav.map((n) => ({ id: n.id, label: n.label, group: n.group, icon: n.icon, count: countFor(n), kind: n.kind }));
  // A machine's packet also lists its measured facts (platform, disks, live IO) from the fleet op.
  const selectedMachine = selected?.kind === 'Machine' ? fleet.data?.machines?.find((m) => m.machine.id === selected.id) : undefined;
  // A runner's packet says why it is offline or stopped (the fleet op's runnerState).
  const runnerWhy = selected && fleet.data?.machines?.find((m) => m.runnerState?.[selected.id])?.runnerState?.[selected.id]?.offlineReason;
  const packet = selected ? (
    // Keyed by id: another item starts the drawer clean, with no draft carried over.
    selected.kind === 'Release' ? (
      <ReleaseView key={selected.id} id={selected.id} reload={packetLive} onOpen={(it) => open(it)} />
    ) : selected.id.startsWith('adapter-kind:') ? (
      <section aria-label="Adapter manifest" key={selected.id}>
        <h2>{selected.title}</h2>
        {selected.manifest ? (
          <>
            <dl>
              <dt>Kind</dt>
              <dd>{selected.manifest.kind}</dd>
              <dt>Version</dt>
              <dd>{selected.manifest.version}</dd>
              <dt>Capabilities</dt>
              <dd>{selected.manifest.capabilities?.join(', ') || 'None'}</dd>
            </dl>
            <h3>Configuration schema</h3>
            <pre>{JSON.stringify(selected.manifest.configSchema, null, 2)}</pre>
          </>
        ) : (
          <p role="status">Adapter manifest is unavailable.</p>
        )}
      </section>
    ) : (
      <>
        <ContextPanel
          key={selected.id}
          id={selected.id}
          onOpen={(it) => open(it)}
          me={me?.person ?? ''}
          why={runnerWhy}
          fleet={fleet.data}
          reload={packetLive}
          sourcesReload={configSourcesRevision}
          sourceStatusReload={sourceStatusRevision}
          // A node page action: scope to the node, or go to a view (the graph keeps the selection).
          onGo={(v, params) => (v === 'scope' ? changeScope(params?.id ?? '') : go(v, params))}
        />
        {selectedMachine && <MachineFacts m={selectedMachine} />}
      </>
    )
  ) : (
    <Empty title="No item selected">Select a row to see what to do, how, and what to gather.</Empty>
  );

  return (
    <div {...stylex.props(s.app, pref.theme === 'terminal' && s.withStatus)}>
      <IconSprite />
      <Palette open={paletteOpen} onOpenChange={setPaletteOpen} commands={commands} search={search} onPick={(it) => open(it)} scopes={tree} onScope={changeScope} suggest={suggest} reload={paletteLive} onSeeAll={(q) => go('search', { q })} />
      <TopBar
        crumbs={crumbsOf(tree, scope)}
        onScope={changeScope}
        onSearch={() => setPaletteOpen(true)}
        pref={pref}
        onPref={setPref}
        railOpen={railOpen}
        onRail={() => setRailOpen((o) => !o)}
        onHome={() => go('frontier')}
        me={me}
        onMe={() => go('access')}
      />
      <Rail
        open={railOpen}
        tree={tree}
        scope={scope}
        counts={counts}
        expanded={expandedSet}
        onToggle={toggle}
        onScope={changeScope}
        nav={railNav}
        groups={GROUPS}
        view={view === 'search' ? '' : nav.id}
        onGo={go}
      />
      {railOpen && <button type="button" aria-label="Close navigation" tabIndex={-1} onClick={() => setRailOpen(false)} {...stylex.props(s.scrim, s.scrimNarrow)} />}

      <main {...stylex.props(s.main)}>
        {/* A source whose last sync failed or aged out: its items may be out of date, so every view says so. */}
        {!!staleSources.length && (
          <p role="status" {...stylex.props(s.stale)}>
            <Icon name="i-alert" />
            <span>
              Sync is stale for {staleSources.slice(0, 3).join(', ')}
              {staleSources.length > 3 && ` and ${staleSources.length - 3} more`}: what it mirrors may be out of date.{' '}
              <a href="#/config" {...stylex.props(s.staleLink)}>
                See its sync health in Config
              </a>
              .
            </span>
          </p>
        )}
        {body}
      </main>

      {drawerOpen && <button type="button" aria-label="Close packet overlay" tabIndex={-1} onClick={() => setDrawerOpen(false)} {...stylex.props(s.scrim, s.scrimWide)} />}
      <aside aria-label="Context packet" inert={!wide && !drawerOpen} {...stylex.props(s.drawer, drawerOpen && s.drawerOpen)}>
        <IconButton icon="i-x" label="Close packet" onClick={() => setDrawerOpen(false)} xstyle={s.close} />
        {packet}
      </aside>

      <footer aria-label="Fleet" {...stylex.props(s.fleet)}>
        <FleetStrip cards={fleet.data && fleetToCards(fleet.data)} error={fleet.error} links={fleet.data?.links} />
      </footer>
      {pref.theme === 'terminal' && <StatusLine mode={paletteOpen ? 'SEARCH' : 'NORMAL'} ready={st?.frontierSize} blocked={st?.blocked} selected={selected?.id} />}
    </div>
  );
}

export default function App() {
  if (window.location.pathname.replace(/\/+$/, '') === '/status') return <PublicStatusPage />;
  return <ConsoleApp />;
}
