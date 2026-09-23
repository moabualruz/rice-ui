import * as stylex from '@stylexjs/stylex';
import { useCallback, useEffect, useMemo, useState } from 'react';

import { color, space, text, font, radius, elevation, z } from './tokens/tokens.stylex';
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
  type FleetHealth,
  type Item,
  type SavedView,
} from './lib/api';
import { THEMES, loadThemePref, saveThemePref, themeStyles, type Theme, type ThemePref } from './lib/theme';
import { ItemView } from './views/ItemView';
import { ContextPanel } from './views/ContextPanel';
import { Config } from './views/Config';
import { Activity } from './views/Activity';
import { Order } from './views/Order';
import { Palette, usePaletteHotkey, type PaletteCommand } from './views/Palette';
import { GraphExplorer } from './views/GraphExplorer';
import { Dashboards } from './views/Dashboards';
import { ReleaseView } from './views/ReleaseView';
import { FleetStrip, type FleetCard } from './views/FleetStrip';
import { MachineFacts, MachinesTable, RunnersTable } from './views/FleetTables';
import { SaveView, baseOf, boardNav, loadBoards, loadViews, viewNav } from './views/SavedViews';
import { useLoad } from './lib/useLoad';

// The unified information architecture (docs/design/od/unified/DESIGN.md section 1): top bar, left rail
// (scope tree + nav groups with counts), center view, right context drawer, bottom fleet strip.
// Regions are separated by 1px seams over the line colour, not nested cards. Drawer rule: at 1440px
// and wider the drawer is a grid column; below it overlays the view from the right. Below 900px the
// rail is an overlay too, opened from the top bar's Menu button.
const NARROW = '@media (max-width: 899px)';
const WIDE = '@media (min-width: 1440px)';
const s = stylex.create({
  app: {
    display: 'grid',
    gridTemplateAreas: { default: '"top top top" "rail main drawer" "fleet fleet fleet"', [NARROW]: '"top top" "main drawer" "fleet fleet"' },
    gridTemplateColumns: { default: '236px minmax(0, 1fr) auto', [NARROW]: 'minmax(0, 1fr) auto' },
    gridTemplateRows: '52px minmax(0, 1fr) auto',
    gap: '1px',
    minHeight: '100vh',
    backgroundColor: color.line,
    color: color.fg,
    fontFamily: font.sans,
  },
  top: {
    gridArea: 'top',
    display: 'flex',
    alignItems: 'center',
    gap: space.s4,
    paddingInline: space.s4,
    backgroundColor: color.surface,
  },
  wordmark: { fontFamily: font.display, fontSize: text.bodySize, fontWeight: text.weightSemibold, margin: 0 },
  crumbs: { color: color.muted, fontSize: text.bodySmSize, flex: 1 },
  control: {
    fontFamily: font.sans,
    fontSize: text.bodySmSize,
    paddingBlock: space.s1,
    paddingInline: space.s3,
    borderRadius: radius.md,
    borderWidth: '1px',
    borderStyle: 'solid',
    borderColor: color.line,
    backgroundColor: color.bg,
    color: color.fg,
    cursor: 'pointer',
  },
  menu: { display: { default: 'none', [NARROW]: 'inline-block' } },
  rail: {
    gridArea: 'rail',
    backgroundColor: color.surface,
    padding: space.s3,
    overflowY: 'auto',
    display: { default: 'block', [NARROW]: 'none' },
    position: { default: 'static', [NARROW]: 'fixed' },
    top: '53px',
    bottom: 0,
    left: 0,
    width: { default: 'auto', [NARROW]: '236px' },
    zIndex: z.drawer,
  },
  railOpen: { display: 'block' },
  tree: { marginBottom: space.s2 },
  treeItem: {
    fontSize: text.bodySmSize,
    paddingBlock: space.s1,
    paddingInline: space.s2,
    borderRadius: radius.sm,
    cursor: 'pointer',
    backgroundColor: { default: 'transparent', ':hover': color.bgSubtle },
  },
  level2: { paddingInlineStart: space.s4 },
  level3: { paddingInlineStart: space.s6 },
  count: { float: 'right', color: 'inherit', opacity: 0.7, fontVariantNumeric: 'tabular-nums' },
  group: {
    display: 'block',
    fontSize: text.bodySmSize,
    color: color.muted,
    textTransform: 'uppercase',
    letterSpacing: '0.08em',
    marginTop: space.s4,
    marginBottom: space.s1,
  },
  navItem: {
    display: 'block',
    width: '100%',
    textAlign: 'left',
    fontFamily: font.sans,
    fontSize: text.bodySmSize,
    paddingBlock: space.s1,
    paddingInline: space.s2,
    borderRadius: radius.sm,
    borderWidth: 0,
    backgroundColor: { default: 'transparent', ':hover': color.bgSubtle },
    color: color.fg,
    cursor: 'pointer',
  },
  navActive: { backgroundColor: color.accent, color: color.onAccent },
  main: { gridArea: 'main', backgroundColor: color.bg, padding: space.s6, overflowY: 'auto' },
  h2: { fontFamily: font.display, fontSize: text.h3Size, fontWeight: text.weightSemibold, margin: 0, marginBottom: space.s4 },
  drawer: {
    gridArea: 'drawer',
    width: '368px',
    maxWidth: '100vw',
    backgroundColor: color.surface,
    padding: space.s4,
    overflowY: 'auto',
    position: { default: 'fixed', [WIDE]: 'static' },
    top: '53px',
    right: 0,
    bottom: 0,
    zIndex: z.drawer,
    boxShadow: { default: elevation.e4, [WIDE]: elevation.e0 },
  },
  fleet: { gridArea: 'fleet', backgroundColor: color.surface, paddingInline: space.s4 },
});

// A rail entry. kind names the node kind the entry lists, which is also what its count tallies.
type Nav = {
  id: string;
  label: string;
  group: string;
  load?: (scope: string) => Promise<Item[]>;
  empty?: string;
  kind?: string;
  filter?: string; // a saved view's preset status filter
  view?: SavedView; // set on saved-view entries (config views:)
  board?: boolean; // a mirrored tracker board (a View node): its project's list, nothing to save
};

// Nav groups per the design (Views, Entities, Fleet) plus Signals (off-frontier symptoms) and System.
// Entity and Fleet entries list a CONTEXT.md kind verbatim through one loader.
const entity = (kind: string, label: string, group: string): Nav => ({ id: kind, label, group, kind, load: (sc) => getKind(kind, sc) });
export const NAV: Nav[] = [
  { id: 'frontier', label: 'Ready frontier', group: 'Views', load: getFrontier, empty: 'No ready work.' },
  { id: 'order', label: 'Order', group: 'Views' },
  { id: 'graph', label: 'Graph', group: 'Views' },
  { id: 'dashboards', label: 'Dashboards', group: 'Views' },
  entity('Issue', 'Issues', 'Entities'),
  entity('PullRequest', 'PullRequests', 'Entities'),
  entity('ADR', 'ADRs', 'Entities'),
  entity('Plan', 'Plans', 'Entities'),
  entity('Research', 'Research', 'Entities'),
  entity('Dependency', 'Dependencies', 'Entities'),
  { id: 'releases', label: 'Releases', group: 'Entities', load: getReleases, empty: 'No releases.', kind: 'Release' },
  { id: 'failures', label: 'Failures', group: 'Signals', load: getFailures, empty: 'No failures.', kind: 'Failure' },
  { id: 'incidents', label: 'Incidents', group: 'Signals', load: getIncidents, empty: 'No incidents.', kind: 'Incident' },
  entity('Runner', 'Runners', 'Fleet'),
  entity('Machine', 'Machines', 'Fleet'),
  entity('Pipeline', 'Pipelines', 'Fleet'),
  { id: 'adapters', label: 'Adapters', group: 'System', load: getAdapters, empty: 'No adapters registered.', kind: 'Adapter' },
  { id: 'activity', label: 'Activity', group: 'System' },
  { id: 'config', label: 'Config', group: 'System' },
];
const GROUPS = ['Views', 'Entities', 'Signals', 'Fleet', 'System'];

// A scope tree row: "All workspaces" (level 1), each Workspace (2) with its Repositories (3), then any
// Repository under no Workspace (2).
type ScopeRow = Pick<Item, 'id' | 'title' | 'kind'> & { level: number };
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
  return [
    ALL,
    ...ws.flatMap((w, i) => [{ ...w, level: 2 }, ...nested[i].filter((r) => owner.get(r.id) === i).map((r) => ({ ...r, level: 3 }))]),
    ...repos.filter((r) => !owner.has(r.id)).map((r) => ({ ...r, level: 2 })),
  ];
}

// treeKeys is the ARIA tree keyboard model over the rendered rows: arrows and Home/End move focus,
// Enter or Space chooses the focused row.
function treeKeys(e: React.KeyboardEvent<HTMLElement>) {
  const items = [...e.currentTarget.querySelectorAll<HTMLElement>('[role="treeitem"]')];
  const i = items.indexOf(document.activeElement as HTMLElement);
  const moves: Record<string, number> = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: items.length - 1 };
  if (e.key in moves) items[Math.max(0, Math.min(moves[e.key], items.length - 1))].focus();
  else if ((e.key === 'Enter' || e.key === ' ') && i >= 0) items[i].click();
  else return;
  e.preventDefault();
}

export default function App() {
  const [pref, setPref] = useState<ThemePref>(loadThemePref);
  const [scope, setScope] = useState(loadScope);
  const [tree, setTree] = useState<ScopeRow[]>([ALL]);
  const [railOpen, setRailOpen] = useState(false);
  const [view, setView] = useState('frontier');
  const [selected, setSelected] = useState<Item | null>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  // The themed shell element, where the palette portals so it takes the theme.
  const [shell, setShell] = useState<HTMLElement | null>(null);
  // live bumps on /api/watch change events so the open list, the counts and the fleet strip refetch.
  const [live, setLive] = useState(0);
  // Saved views (config views:) join the rail's Views group; filter is the open list's status filter.
  const [views, setViews] = useState<SavedView[]>([]);
  const [boards, setBoards] = useState<Item[]>([]);
  const [filter, setFilter] = useState<string | null>(null);
  const allNav = useMemo<Nav[]>(() => [...NAV, ...views.map(viewNav), ...boards.map(boardNav)], [views, boards]);

  // A burst of events (a sync, or the stream's replay on connect) coalesces into one bump.
  // ponytail: fixed 250ms window; make it adaptive if refetch cost ever dominates.
  useEffect(() => {
    let pending: ReturnType<typeof setTimeout> | undefined;
    const stop = watch(() => {
      pending ??= setTimeout(() => {
        pending = undefined;
        setLive((n) => n + 1);
      }, 250);
    });
    return () => {
      stop();
      clearTimeout(pending);
    };
  }, []);

  usePaletteHotkey(setPaletteOpen);

  const changePref = (p: ThemePref) => {
    setPref(p);
    saveThemePref(p);
  };
  const changeScope = (sc: string) => {
    setScope(sc);
    saveScope(sc);
    setSelected(null);
    setRailOpen(false);
  };
  const go = useCallback((id: string) => {
    setView(id);
    setRailOpen(false);
    // The graph centers on the open item, so going there keeps the selection.
    if (id !== 'graph') setSelected(null);
  }, []);

  // The scope tree: every Workspace with the Repositories part-of it (one scoped lookup each), then
  // any Repository under no Workspace.
  useEffect(() => {
    Promise.all([getKind('Workspace'), getKind('Repository')])
      .then(async ([ws, repos]) => setTree(scopeTree(ws, repos, await Promise.all(ws.map((w) => getKind('Repository', w.id))))))
      .catch(() => setTree([ALL]));
    // Merged, not replaced: a view saved before this answer lands stays listed.
    loadViews()
      .then((vs) => setViews((saved) => [...vs.filter((v) => !saved.some((x) => x.id === v.id)), ...saved]))
      .catch(() => setViews([]));
    loadBoards()
      .then(setBoards)
      .catch(() => setBoards([]));
  }, []);
  const fleet = useLoad(getFleetHealth, [live], true);
  // Graph counts for the scope: the rail's counts and the Dashboards tiles and bars. A live refresh
  // keeps the counts on screen; a scope change drops them, since each answer is tagged with its scope.
  const stats = useLoad(() => getStats(scope).then((d) => ({ scope, d })), [scope, live], true);
  const st = stats.data?.scope === scope ? stats.data.d : null;
  const countFor = (n: Nav) => (n.id === 'frontier' ? st?.frontierSize : n.kind && st ? countOf(st.byKind, n.kind) : undefined);

  const nav = allNav.find((n) => n.id === view) ?? NAV[0];
  // Stable per (view, scope, live) so a list refetches on nav or scope change and on each change event.
  const load = useMemo(() => {
    const l = nav.load;
    return l ? () => l(scope) : undefined;
  }, [nav, scope, live]);

  const search = useCallback((q: string) => searchItems(q, scope), [scope]);
  const commands: PaletteCommand[] = allNav.map((n) => ({ id: n.id, label: `Go to ${n.label}`, run: () => go(n.id) }));
  const scopeRow = tree.find((x) => x.id === scope);
  const scopeTitle = scopeRow?.title ?? scope;
  // The one tabbable tree row: the chosen scope, or "All workspaces" when the saved scope is not listed.
  const tabbable = scopeRow ? scope : '';

  const selectedMachine = selected?.kind === 'Machine' ? fleet.data?.machines?.find((m) => m.machine.id === selected.id) : undefined;
  let body;
  if (view === 'graph') body = <GraphExplorer rootId={selected?.id ?? scope} />;
  else if (view === 'dashboards') body = <Dashboards stats={st} error={stats.error} fleet={fleet.data} />;
  else if (view === 'config') body = <Config />;
  else if (view === 'activity') body = <Activity reload={live} />;
  else if (view === 'order') body = <Order scope={scope} onSelect={setSelected} />;
  // The fleet screens read the fleet op (fleet-wide, live), which carries runner state and machine facts.
  else if (view === 'Runner') body = <RunnersTable fleet={fleet.data} onSelect={setSelected} />;
  else if (view === 'Machine') body = <MachinesTable fleet={fleet.data} onSelect={setSelected} />;
  else if (load)
    body = (
      // Keyed by view and scope: moving there starts fresh (filter, keyboard row); a live refresh
      // (a new load, same key) refetches in place.
      <>
        <ItemView
          key={`${view}|${scope}`}
          load={load}
          empty={nav.empty ?? `No ${nav.label.toLowerCase()} in scope.`}
          onSelect={setSelected}
          initialFilter={nav.filter ?? null}
          onFilterChange={setFilter}
          groupByRepository={view === 'frontier' && scopeRow?.kind === 'Workspace'}
        />
        {!nav.board && (
          <SaveView
            base={baseOf(nav.id, nav.view)}
            scope={nav.view?.scope ?? scope}
            filter={filter}
            onSaved={(v) => setViews((vs) => [...vs.filter((x) => x.id !== v.id), v])}
          />
        )}
      </>
    );

  return (
    <div {...stylex.props(s.app, ...themeStyles(pref.theme, pref.mode))} data-theme={pref.theme} data-mode={pref.mode} ref={setShell}>
      <Palette
        open={paletteOpen}
        onOpenChange={setPaletteOpen}
        commands={commands}
        search={search}
        onPick={setSelected}
        container={shell ?? undefined}
      />
      <header {...stylex.props(s.top)}>
        <button
          {...stylex.props(s.control, s.menu)}
          aria-expanded={railOpen}
          aria-controls="rail"
          onClick={() => setRailOpen((o) => !o)}
        >
          Menu
        </button>
        <h1 {...stylex.props(s.wordmark)}>rice-observe</h1>
        <nav aria-label="Scope breadcrumb" {...stylex.props(s.crumbs)}>
          {scopeTitle} / {nav.label}
        </nav>
        <button {...stylex.props(s.control)} onClick={() => setPaletteOpen(true)}>
          Search (Cmd+K)
        </button>
        <select
          aria-label="Theme"
          {...stylex.props(s.control)}
          value={pref.theme}
          onChange={(e) => changePref({ ...pref, theme: e.target.value as Theme })}
        >
          {THEMES.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
        <button
          aria-label="Toggle light or dark mode"
          {...stylex.props(s.control)}
          onClick={() => changePref({ ...pref, mode: pref.mode === 'dark' ? 'light' : 'dark' })}
        >
          {pref.mode === 'dark' ? 'Light' : 'Dark'}
        </button>
      </header>

      <aside id="rail" {...stylex.props(s.rail, railOpen && s.railOpen)} aria-label="Navigation">
        <div {...stylex.props(s.group)}>
          Scope
        </div>
        <div role="tree" aria-label="Scope" {...stylex.props(s.tree)} onKeyDown={treeKeys}>
          {tree.map((r, i) => (
            <div
              key={r.id || '*'}
              role="treeitem"
              aria-level={r.level}
              aria-selected={scope === r.id}
              aria-expanded={(tree[i + 1]?.level ?? 0) > r.level ? true : undefined}
              tabIndex={tabbable === r.id ? 0 : -1}
              {...stylex.props(s.treeItem, r.level === 2 && s.level2, r.level === 3 && s.level3, scope === r.id && s.navActive)}
              onClick={() => changeScope(r.id)}
            >
              {r.title}
            </div>
          ))}
        </div>
        {GROUPS.map((g) => (
          <div key={g} role="group" aria-label={g}>
            <div {...stylex.props(s.group)}>{g}</div>
            {allNav.filter((n) => n.group === g).map((n) => {
              const count = countFor(n);
              return (
                <button
                  key={n.id}
                  aria-current={view === n.id ? 'page' : undefined}
                  {...stylex.props(s.navItem, view === n.id && s.navActive)}
                  onClick={() => go(n.id)}
                >
                  {n.label}
                  {typeof count === 'number' && (
                    <>
                      {' '}
                      <span {...stylex.props(s.count)}>{count}</span>
                    </>
                  )}
                </button>
              );
            })}
          </div>
        ))}
      </aside>

      <main {...stylex.props(s.main)}>
        <h2 {...stylex.props(s.h2)}>{nav.label}</h2>
        {body}
      </main>

      {selected && (
        <aside {...stylex.props(s.drawer)} aria-label="Context packet">
          {/* Keyed by id: another item starts the drawer clean, with no draft carried over. */}
          {selected.kind === 'Release' ? (
            <ReleaseView key={selected.id} id={selected.id} onBack={() => setSelected(null)} />
          ) : (
            <>
              <ContextPanel key={selected.id} id={selected.id} onBack={() => setSelected(null)} />
              {selectedMachine && <MachineFacts m={selectedMachine} />}
            </>
          )}
        </aside>
      )}

      <footer {...stylex.props(s.fleet)}>
        <FleetStrip cards={fleet.data && fleetToCards(fleet.data)} error={fleet.error} links={fleet.data?.links} />
      </footer>
    </div>
  );
}

// fleetToCards maps FleetHealth onto strip cards: machines first (with their runners' own queues),
// then the fleet-wide queue card and the pipelines card (the latest run of each CI workflow, by state).
export function fleetToCards(f: FleetHealth): FleetCard[] {
  const machines = (f.machines ?? []).map((m) => {
    const queued = Object.values(m.queued ?? {}).reduce((a, b) => a + b, 0);
    return {
      id: m.machine.id,
      label: m.machine.title,
      capabilities: m.capabilities ?? [],
      healthy: m.healthy,
      detail:
        `${m.healthy ? 'up' : 'down'} · ${(m.runners ?? []).length} runners` +
        (queued > 0 ? ` · ${queued} queued` : '') +
        (m.health?.cpu !== undefined ? ` · cpu ${Math.round(m.health.cpu * 100)}%` : ''),
    };
  });
  const p = f.pipelines;
  return [
    ...machines,
    { id: 'runner-queues', label: 'runner-queues', detail: `${f.queueDepth} queued or running` },
    { id: 'pipelines', label: 'pipelines', detail: `${p.running} running · ${p.passed} passed · ${p.failed} failed` },
  ];
}
