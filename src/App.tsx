import * as stylex from '@stylexjs/stylex';
import { useEffect, useState } from 'react';

import { color, space, text, font, radius } from './tokens/tokens.stylex';
import { getFrontier, getFailures, getIncidents, getAdapters, getReleases } from './lib/api';
import { ItemView } from './views/ItemView';
import { ContextPanel } from './views/ContextPanel';
import { Config } from './views/Config';
import { Palette, usePaletteHotkey, type PaletteCommand } from './views/Palette';
import { GraphExplorer } from './views/GraphExplorer';
import { Fleet } from './views/Fleet';
import { ReleaseView } from './views/ReleaseView';
import { FleetStrip, type FleetCard } from './views/FleetStrip';
import { getFleetHealth, type FleetHealth } from './lib/api';

const s = stylex.create({
  app: {
    minHeight: '100vh',
    backgroundColor: color.bg,
    color: color.fg,
    fontFamily: font.sans,
    padding: space.s8,
  },
  h1: { fontSize: text.h2Size, fontWeight: text.weightSemibold, margin: 0, marginBottom: space.s2 },
  sub: { fontSize: text.bodySize, color: color.muted, marginBottom: space.s6 },
  nav: { display: 'flex', gap: space.s2, marginBottom: space.s6, flexWrap: 'wrap' },
  tab: {
    fontFamily: font.sans,
    fontSize: text.bodySmSize,
    paddingBlock: space.s2,
    paddingInline: space.s3,
    borderRadius: radius.md,
    borderWidth: '1px',
    borderStyle: 'solid',
    borderColor: color.line,
    backgroundColor: { default: color.surface, ':hover': color.bg },
    color: color.fg,
    cursor: 'pointer',
  },
  active: { backgroundColor: color.accent, color: color.surface, borderColor: color.accent },
});

// Screens over the live control-plane API. cmdk palette, graph explorer, and uPlot fleet charts are
// follow-up screens; this shell wires the Item[] list ops + config into the unified-design token layer.
const SCREENS = [
  { id: 'frontier', label: 'Frontier', load: () => getFrontier(), empty: 'No ready work.' },
  { id: 'releases', label: 'Releases', load: () => getReleases(), empty: 'No releases.' },
  { id: 'failures', label: 'Failures', load: () => getFailures(), empty: 'No failures.' },
  { id: 'incidents', label: 'Incidents', load: () => getIncidents(), empty: 'No incidents.' },
  { id: 'adapters', label: 'Adapters', load: () => getAdapters(), empty: 'No adapters registered.' },
] as const;

export default function App() {
  const [tab, setTab] = useState<string>('frontier');
  const [selected, setSelected] = useState<string | null>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const screen = SCREENS.find((sc) => sc.id === tab);

  usePaletteHotkey(setPaletteOpen);

  // Bottom fleet strip: one card per machine from the graph-backed fleet op (works with no metrics
  // backend), plus the runner-queues and pipelines cards (docs/design/requirements.md).
  const [fleetCards, setFleetCards] = useState<FleetCard[]>([]);
  useEffect(() => {
    getFleetHealth()
      .then((f) => setFleetCards(fleetToCards(f)))
      .catch(() => setFleetCards([]));
  }, []);

  // One palette command per navigable screen; selecting it navigates and clears any drill-in.
  const go = (id: string) => {
    setTab(id);
    setSelected(null);
  };
  const commands: PaletteCommand[] = [
    ...SCREENS.map((sc) => ({ id: sc.id, label: `Go to ${sc.label}`, run: () => go(sc.id) })),
    { id: 'graph', label: 'Go to Graph', run: () => go('graph') },
    { id: 'fleet', label: 'Go to Fleet', run: () => go('fleet') },
    { id: 'config', label: 'Go to Config', run: () => go('config') },
  ];

  return (
    <div {...stylex.props(s.app)}>
      <Palette open={paletteOpen} onOpenChange={setPaletteOpen} commands={commands} />
      <h1 {...stylex.props(s.h1)}>rice-observe</h1>
      <p {...stylex.props(s.sub)}>Control plane and observability for humans and agents.</p>
      <nav {...stylex.props(s.nav)}>
        {SCREENS.map((sc) => (
          <button
            key={sc.id}
            {...stylex.props(s.tab, tab === sc.id && s.active)}
            onClick={() => {
              setTab(sc.id);
              setSelected(null);
            }}
          >
            {sc.label}
          </button>
        ))}
        <button
          {...stylex.props(s.tab, tab === 'graph' && s.active)}
          onClick={() => go('graph')}
        >
          Graph
        </button>
        <button
          {...stylex.props(s.tab, tab === 'fleet' && s.active)}
          onClick={() => go('fleet')}
        >
          Fleet
        </button>
        <button
          {...stylex.props(s.tab, tab === 'config' && s.active)}
          onClick={() => go('config')}
        >
          Config
        </button>
      </nav>
      {selected && tab === 'releases' ? (
        <ReleaseView id={selected} onBack={() => setSelected(null)} />
      ) : selected ? (
        <ContextPanel id={selected} onBack={() => setSelected(null)} />
      ) : screen ? (
        <ItemView load={screen.load} empty={screen.empty} onSelect={setSelected} />
      ) : tab === 'graph' ? (
        <GraphExplorer />
      ) : tab === 'fleet' ? (
        <Fleet />
      ) : (
        <Config />
      )}
      <FleetStrip cards={fleetCards} />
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
