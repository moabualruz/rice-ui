import * as stylex from '@stylexjs/stylex';
import { useCallback, useEffect, useMemo, useState } from 'react';

import { color, space, text, font, radius } from './tokens/tokens.stylex';
import {
  getFrontier,
  getFailures,
  getIncidents,
  getAdapters,
  getReleases,
  getKind,
  getFleetHealth,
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
import { Fleet } from './views/Fleet';
import { ReleaseView } from './views/ReleaseView';
import { FleetStrip, type FleetCard } from './views/FleetStrip';
import { SaveView, baseOf, loadViews, viewNav } from './views/SavedViews';

// The unified information architecture (docs/design/od/unified/DESIGN.md section 1): top bar, left rail
// (scope + nav groups), center view, right context drawer, bottom fleet strip. Regions are separated
// by 1px seams over the line colour, not nested cards.
const s = stylex.create({
  app: {
    display: 'grid',
    gridTemplateAreas: '"top top top" "rail main drawer" "fleet fleet fleet"',
    gridTemplateColumns: '236px minmax(0, 1fr) auto',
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
  rail: { gridArea: 'rail', backgroundColor: color.surface, padding: space.s3, overflowY: 'auto' },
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
  drawer: { gridArea: 'drawer', width: '368px', backgroundColor: color.surface, padding: space.s4, overflowY: 'auto' },
  fleet: { gridArea: 'fleet', backgroundColor: color.surface, paddingInline: space.s4 },
});

type Nav = {
  id: string;
  label: string;
  group: string;
  load?: (scope: string) => Promise<Item[]>;
  empty?: string;
  filter?: string; // a saved view's preset status filter
  view?: SavedView; // set on saved-view entries (config views:)
};

// Nav groups per the design (Views, Entities, Fleet) plus Signals (off-frontier symptoms) and System.
// Entity and Fleet entries list a CONTEXT.md kind verbatim through one loader.
const byKind = (k: string) => (scope: string) => getKind(k, scope);
export const NAV: Nav[] = [
  { id: 'frontier', label: 'Ready frontier', group: 'Views', load: getFrontier, empty: 'No ready work.' },
  { id: 'order', label: 'Order', group: 'Views' },
  { id: 'graph', label: 'Graph', group: 'Views' },
  { id: 'dashboards', label: 'Dashboards', group: 'Views' },
  { id: 'Issue', label: 'Issues', group: 'Entities', load: byKind('Issue') },
  { id: 'PullRequest', label: 'PullRequests', group: 'Entities', load: byKind('PullRequest') },
  { id: 'ADR', label: 'ADRs', group: 'Entities', load: byKind('ADR') },
  { id: 'Plan', label: 'Plans', group: 'Entities', load: byKind('Plan') },
  { id: 'Research', label: 'Research', group: 'Entities', load: byKind('Research') },
  { id: 'Dependency', label: 'Dependencies', group: 'Entities', load: byKind('Dependency') },
  { id: 'releases', label: 'Releases', group: 'Entities', load: getReleases, empty: 'No releases.' },
  { id: 'failures', label: 'Failures', group: 'Signals', load: getFailures, empty: 'No failures.' },
  { id: 'incidents', label: 'Incidents', group: 'Signals', load: getIncidents, empty: 'No incidents.' },
  { id: 'Runner', label: 'Runners', group: 'Fleet', load: byKind('Runner') },
  { id: 'Machine', label: 'Machines', group: 'Fleet', load: byKind('Machine') },
  { id: 'Pipeline', label: 'Pipelines', group: 'Fleet', load: byKind('Pipeline') },
  { id: 'adapters', label: 'Adapters', group: 'System', load: getAdapters, empty: 'No adapters registered.' },
  { id: 'activity', label: 'Activity', group: 'System' },
  { id: 'config', label: 'Config', group: 'System' },
];
const GROUPS = ['Views', 'Entities', 'Signals', 'Fleet', 'System'];

export default function App() {
  const [pref, setPref] = useState<ThemePref>(loadThemePref);
  const [scope, setScope] = useState(loadScope);
  const [scopes, setScopes] = useState<Item[]>([]);
  const [view, setView] = useState('frontier');
  const [selected, setSelected] = useState<string | null>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [fleetCards, setFleetCards] = useState<FleetCard[]>([]);
  // live bumps on every /api/watch change event so the open list refetches.
  const [live, setLive] = useState(0);
  // Saved views (config views:) join the rail's Views group; filter is the open list's status filter.
  const [views, setViews] = useState<SavedView[]>([]);
  const [filter, setFilter] = useState<string | null>(null);
  const allNav = useMemo<Nav[]>(() => [...NAV, ...views.map(viewNav)], [views]);

  useEffect(() => watch(() => setLive((n) => n + 1)), []);

  usePaletteHotkey(setPaletteOpen);

  const changePref = (p: ThemePref) => {
    setPref(p);
    saveThemePref(p);
  };
  const changeScope = (sc: string) => {
    setScope(sc);
    saveScope(sc);
    setSelected(null);
  };
  const go = useCallback((id: string) => {
    setView(id);
    // The graph centers on the open item, so going there keeps the selection.
    if (id !== 'graph') setSelected(null);
  }, []);

  // The scope picker lists Workspaces then Repositories. ponytail: a flat list, not a nested tree;
  // nest Repositories under their Workspace once a scope has enough repos to need it.
  useEffect(() => {
    Promise.all([getKind('Workspace'), getKind('Repository')])
      .then(([ws, repos]) => setScopes([...ws, ...repos]))
      .catch(() => setScopes([]));
    getFleetHealth()
      .then((f) => setFleetCards(fleetToCards(f)))
      .catch(() => setFleetCards([]));
    loadViews()
      .then(setViews)
      .catch(() => setViews([]));
  }, []);

  const nav = allNav.find((n) => n.id === view) ?? NAV[0];
  // Stable per (view, scope, live) so a list refetches on nav or scope change and on each change event.
  const load = useMemo(() => {
    const l = nav.load;
    return l ? () => l(scope) : undefined;
  }, [nav, scope, live]);

  const search = useCallback((q: string) => searchItems(q, scope), [scope]);
  const commands: PaletteCommand[] = allNav.map((n) => ({ id: n.id, label: `Go to ${n.label}`, run: () => go(n.id) }));
  const scopeTitle = scope ? (scopes.find((x) => x.id === scope)?.title ?? scope) : 'All workspaces';

  let body;
  if (view === 'graph') body = <GraphExplorer rootId={selected ?? scope} />;
  else if (view === 'dashboards') body = <Fleet />;
  else if (view === 'config') body = <Config />;
  else if (view === 'activity') body = <Activity reload={live} />;
  else if (view === 'order') body = <Order scope={scope} />;
  else if (load)
    body = (
      <>
        <ItemView
          key={nav.id}
          load={load}
          empty={nav.empty ?? `No ${nav.label.toLowerCase()} in scope.`}
          onSelect={setSelected}
          initialFilter={nav.filter ?? null}
          onFilterChange={setFilter}
        />
        <SaveView
          base={baseOf(nav.id, nav.view)}
          scope={nav.view?.scope ?? scope}
          filter={filter}
          onSaved={(v) => setViews((vs) => [...vs.filter((x) => x.id !== v.id), v])}
        />
      </>
    );

  return (
    <div {...stylex.props(s.app, ...themeStyles(pref.theme, pref.mode))} data-theme={pref.theme} data-mode={pref.mode}>
      <Palette open={paletteOpen} onOpenChange={setPaletteOpen} commands={commands} search={search} onPick={setSelected} />
      <header {...stylex.props(s.top)}>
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

      <aside {...stylex.props(s.rail)} aria-label="Navigation">
        <label htmlFor="scope" {...stylex.props(s.group)}>
          Scope
        </label>
        <select id="scope" {...stylex.props(s.control)} value={scope} onChange={(e) => changeScope(e.target.value)}>
          <option value="">All workspaces</option>
          {scopes.map((sc) => (
            <option key={sc.id} value={sc.id}>
              {sc.kind}: {sc.title}
            </option>
          ))}
        </select>
        {GROUPS.map((g) => (
          <div key={g} role="group" aria-label={g}>
            <div {...stylex.props(s.group)}>{g}</div>
            {allNav.filter((n) => n.group === g).map((n) => (
              <button
                key={n.id}
                aria-current={view === n.id ? 'page' : undefined}
                {...stylex.props(s.navItem, view === n.id && s.navActive)}
                onClick={() => go(n.id)}
              >
                {n.label}
              </button>
            ))}
          </div>
        ))}
      </aside>

      <main {...stylex.props(s.main)}>
        <h2 {...stylex.props(s.h2)}>{nav.label}</h2>
        {body}
      </main>

      {selected && (
        <aside {...stylex.props(s.drawer)} aria-label="Context packet">
          {view === 'releases' ? (
            <ReleaseView id={selected} onBack={() => setSelected(null)} />
          ) : (
            <ContextPanel id={selected} onBack={() => setSelected(null)} />
          )}
        </aside>
      )}

      <footer {...stylex.props(s.fleet)}>
        <FleetStrip cards={fleetCards} />
      </footer>
    </div>
  );
}

// fleetToCards maps FleetHealth onto strip cards: machines first, then the queue and pipelines cards.
export function fleetToCards(f: FleetHealth): FleetCard[] {
  const machines = (f.machines ?? []).map((m) => ({
    id: m.machine.id,
    label: m.machine.title,
    detail:
      `${m.healthy ? 'up' : 'down'} · ${(m.runners ?? []).length} runners` +
      (m.health?.cpu !== undefined ? ` · cpu ${Math.round(m.health.cpu * 100)}%` : ''),
  }));
  return [
    ...machines,
    { id: 'runner-queues', label: 'runner-queues', detail: `${f.queueDepth} queued or running` },
    { id: 'pipelines', label: 'pipelines', detail: `${(f.unhealthy ?? []).length} need attention` },
  ];
}
