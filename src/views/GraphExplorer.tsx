import * as stylex from '@stylexjs/stylex';
import { Background, Controls, Handle, MarkerType, Position, ReactFlow, type Connection, type Edge, type Node, type NodeProps } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { useEffect, useMemo, useRef, useState } from 'react';

import { t } from '../tokens/tokens.stylex';
import { getGraph, getScopeGraph, mutate, searchItems, type Graph, type Item, type Mutation, type Relation } from '../lib/api';
import { shortId, statusOf } from '../lib/status';
import { useLoad } from '../lib/useLoad';
import { Icon, kindIcon } from '../ui/Icon';
import { Button, Empty, Failed, Legend, LegendItem, LegendTitle, Seg, Skeleton, ViewHead, x } from '../ui/kit';

// GraphExplorer draws the neighbourhood of one node with React Flow, themed from the design tokens: the
// design's graph marks (tokens.css .gnode, .gedge, .e-*) as a custom node (kind icon, short id, title;
// the stroke says ready, blocked or centre) and edges coloured and dashed per relation, with a legend.
// Depth and relation filters narrow it; a fan-out of more leaf neighbours than FANOUT by one relation
// collapses into a cluster node that expands on click. Clicking a node opens its packet, double-click
// re-centres, and dragging from one node's handle to another draws a new edge through mutate.
const s = stylex.create({
  bar: { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: t.sp5, marginBottom: t.sp5 },
  field: { display: 'flex', alignItems: 'center', gap: t.sp3, fontSize: t.fs1, color: t.fg2 },
  input: { width: '260px' },
  frame: {
    height: 'min(620px, calc(100vh - 360px))',
    minHeight: '360px',
    borderRadius: t.rLg,
    overflow: 'hidden',
    backgroundColor: t.surface,
    boxShadow: `${t.shadow1}, inset 0 0 0 1px ${t.border}`,
    // React Flow's own colours, from the theme (its stylesheet reads these variables).
    '--xy-background-color': t.surface,
    '--xy-background-pattern-color': t.border,
    '--xy-edge-stroke': t.fg3,
    '--xy-edge-label-color': t.fg2,
    '--xy-edge-label-background-color': t.surface,
    '--xy-connectionline-stroke': t.accent,
    '--xy-handle-background-color': t.accent,
    '--xy-handle-border-color': t.surface,
    '--xy-controls-button-background-color': t.surface2,
    '--xy-controls-button-background-color-hover': t.border,
    '--xy-controls-button-color': t.fg,
    '--xy-controls-button-color-hover': t.fg,
    '--xy-controls-button-border-color': t.border,
    '--xy-controls-box-shadow': t.shadow1,
    '--xy-attribution-background-color': 'transparent',
  },
  node: {
    width: '188px',
    paddingBlock: t.sp4,
    paddingInline: t.sp5,
    borderRadius: t.rMd,
    backgroundColor: t.surface2,
    boxShadow: `inset 0 0 0 1.5px ${t.fg2}`,
    color: t.fg,
    fontSize: '11px',
    fontWeight: t.fwEmph,
    lineHeight: t.lhSnug,
    cursor: 'pointer',
  },
  ready: { boxShadow: `inset 0 0 0 1.5px ${t.success}` },
  blocked: { boxShadow: `inset 0 0 0 1.5px ${t.danger}` },
  center: { backgroundColor: t.accentSoft, boxShadow: `inset 0 0 0 2px ${t.accent}` },
  cluster: { borderStyle: 'dashed', borderWidth: '1px', borderColor: t.borderStrong, boxShadow: 'none', backgroundColor: t.surface },
  sub: { display: 'flex', alignItems: 'center', gap: t.sp3, fontWeight: t.fwRead, color: t.fg2, fontSize: '10.5px', marginBottom: t.sp1 },
  title: { display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' },
  swatch: { width: '24px', height: '12px', overflow: 'visible', flexShrink: 0 },
  stroke: { width: '14px', height: '10px', borderRadius: t.rXs, backgroundColor: t.surface2 },
  hint: { color: t.fg3, fontSize: t.fs1, marginTop: t.sp4, marginBottom: 0 },
  err: { color: t.danger, fontSize: t.fs1, margin: 0 },
  canvas: { marginTop: t.sp5 },
});

// Relation styles: colour token, dash pattern (tokens.css .e-*). Every other relation is e-other.
const REL_STYLE: Record<string, [string, string | undefined]> = {
  blocks: ['var(--danger)', undefined],
  'depends-on': ['var(--fg-2)', '5 4'],
  implements: ['var(--info)', '1.5 3.5'],
  decides: ['var(--cat-2)', undefined],
  documents: ['var(--cat-3)', '8 3 2 3'],
};
const relStyle = (rel: string) => REL_STYLE[rel] ?? ['var(--fg-3)', undefined];
// A fan-out of more leaf neighbours than this by one relation collapses into a cluster node.
export const FANOUT = 8;
// Past this many edges the edge labels go.
const BUSY = 24;
const W = 188;
const CENTER = { x: 360, y: 240 };
const RING = 250;
const SLOT = 220;

type GNodeData = { item?: Item; center?: boolean; cluster?: { key: string; count: number; rel: string; kind: string } };

function GNode({ data }: NodeProps<Node<GNodeData>>) {
  if (data.cluster)
    return (
      <div {...stylex.props(s.node, s.cluster)} title="Expand">
        <Handle type="target" position={Position.Top} />
        <div {...stylex.props(s.sub)}>
          <Icon name={kindIcon(data.cluster.kind)} size={12} />
          {data.cluster.rel}
        </div>
        <div {...stylex.props(s.title)}>+{data.cluster.count} more, click to expand</div>
        <Handle type="source" position={Position.Bottom} />
      </div>
    );
  const it = data.item!;
  const tone = statusOf(it).tone;
  return (
    <div {...stylex.props(s.node, tone === 'ready' && s.ready, tone === 'blocked' && s.blocked, data.center && s.center)} title={`${it.kind} ${it.id}`}>
      <Handle type="target" position={Position.Top} />
      <div {...stylex.props(s.sub)}>
        <Icon name={kindIcon(it.kind)} size={12} />
        <span {...stylex.props(x.mono)}>{shortId(it.id)}</span>
        <span>{it.kind}</span>
      </div>
      <div {...stylex.props(s.title)}>{it.title}</div>
      <Handle type="source" position={Position.Bottom} />
    </div>
  );
}
const nodeTypes = { gnode: GNode };

// toFlow maps a service Graph onto React Flow nodes and edges: relations filtered to `rels` (all when
// empty), fan-outs clustered unless their key is in `expanded`, then laid out on rings by hop distance
// from the root, each ring wide enough that node boxes never overlap.
export function toFlow(g: Graph, rels: string[] = [], expanded: Set<string> = new Set()): { nodes: Node<GNodeData>[]; edges: Edge[] } {
  let edges = g.edges.filter((e) => !rels.length || rels.includes(e.rel));
  const byId = new Map(g.nodes.map((n) => [n.id, n]));
  // Cluster the neighbours of one hub by (hub, relation, direction) past FANOUT: a collapsed neighbour
  // hides with its other edges until the cluster is expanded. The root never collapses.
  const groups = new Map<string, { hub: string; rel: string; out: boolean; leaves: string[] }>();
  for (const e of edges)
    for (const [hub, leaf, out] of [
      [e.src, e.dst, true],
      [e.dst, e.src, false],
    ] as const) {
      if (leaf === g.root) continue;
      const key = `${hub}|${e.rel}|${out ? 'out' : 'in'}`;
      const grp = groups.get(key) ?? { hub, rel: e.rel, out, leaves: [] };
      grp.leaves.push(leaf);
      groups.set(key, grp);
    }
  const hidden = new Set<string>();
  const clusters: { key: string; hub: string; rel: string; out: boolean; count: number; kind: string }[] = [];
  for (const [key, grp] of groups)
    if (grp.leaves.length > FANOUT && !expanded.has(key) && !hidden.has(grp.hub)) {
      grp.leaves.forEach((l) => hidden.add(l));
      clusters.push({ key, hub: grp.hub, rel: grp.rel, out: grp.out, count: grp.leaves.length, kind: byId.get(grp.leaves[0])?.kind ?? 'Issue' });
    }
  edges = edges.filter((e) => !hidden.has(e.src) && !hidden.has(e.dst));
  // Keep only what the visible edges still connect to the root. An overview's root is its scope, not one
  // of its nodes: it keeps every node.
  const reach = new Set(byId.has(g.root) ? [g.root] : g.nodes.map((n) => n.id));
  for (let grew = true; grew; ) {
    grew = false;
    for (const e of edges)
      for (const [a, b] of [
        [e.src, e.dst],
        [e.dst, e.src],
      ])
        if (reach.has(a) && !reach.has(b)) {
          reach.add(b);
          grew = true;
        }
  }
  const shown = g.nodes.filter((n) => reach.has(n.id));
  const all: { id: string; data: GNodeData }[] = [
    ...shown.map((n) => ({ id: n.id, data: { item: n, center: n.id === g.root } })),
    ...clusters.filter((c) => reach.has(c.hub)).map((c) => ({ id: `cluster:${c.key}`, data: { cluster: { key: c.key, count: c.count, rel: c.rel, kind: c.kind } } })),
  ];
  const links = [
    ...edges.map((e) => ({ src: e.src, dst: e.dst, rel: e.rel })),
    ...clusters.filter((c) => reach.has(c.hub)).map((c) => (c.out ? { src: c.hub, dst: `cluster:${c.key}`, rel: c.rel } : { src: `cluster:${c.key}`, dst: c.hub, rel: c.rel })),
  ];

  // Hop distance from the root over links in either direction (breadth first), then rings.
  const hops = new Map<string, number>([[g.root, 0]]);
  for (let frontier = [g.root], d = 1; frontier.length; d++) {
    const next: string[] = [];
    for (const e of links)
      for (const [a, b] of [
        [e.src, e.dst],
        [e.dst, e.src],
      ])
        if (frontier.includes(a) && !hops.has(b)) {
          hops.set(b, d);
          next.push(b);
        }
    frontier = next;
  }
  const rings = new Map<number, string[]>();
  for (const n of all) {
    const d = hops.get(n.id) ?? 1;
    rings.set(d, [...(rings.get(d) ?? []), n.id]);
  }
  const position = new Map<string, { x: number; y: number }>();
  let radius = 0;
  for (const d of [...rings.keys()].sort((a, b) => a - b)) {
    const ids = rings.get(d)!;
    if (d === 0) {
      ids.forEach((id) => position.set(id, { x: CENTER.x - W / 2, y: CENTER.y }));
      continue;
    }
    radius = Math.max(radius + RING, (ids.length * SLOT) / (2 * Math.PI));
    ids.forEach((id, i) => {
      const angle = (2 * Math.PI * i) / ids.length + d * 0.35 - Math.PI / 2; // first node above, rings offset
      position.set(id, { x: CENTER.x + radius * Math.cos(angle) - W / 2, y: CENTER.y + radius * Math.sin(angle) });
    });
  }
  return {
    nodes: all.map((n) => ({ id: n.id, type: 'gnode', position: position.get(n.id)!, data: n.data })),
    edges: links.map((e, i) => {
      const [color, dash] = relStyle(e.rel);
      return {
        id: `e${i}`,
        // Straight, as the terminal and atelier mocks draw them.
        type: 'straight',
        source: e.src,
        target: e.dst,
        // A busy graph drops the text labels; colour and dash (see the legend) still name the relation.
        label: links.length <= BUSY ? e.rel : undefined,
        data: { rel: e.rel },
        style: { stroke: color, strokeWidth: 1.5, strokeDasharray: dash },
        labelStyle: { fill: 'var(--fg-2)', fontFamily: 'var(--font-mono)', fontSize: 10, fontWeight: 520 },
        labelBgStyle: { fill: 'var(--surface)' },
        markerEnd: { type: MarkerType.ArrowClosed, color, width: 16, height: 16 },
      };
    }),
  };
}

// The relations a drawn edge can take (the contract's Relation type keeps them valid).
const DRAW: Relation[] = ['blocks', 'depends-on', 'implements', 'references', 'documents', 'part-of'];

// OVERVIEW caps the most connected nodes the view draws before an id is typed.
export const OVERVIEW = 50;
const scopeOverview = (scope: string) => getScopeGraph(scope, [], OVERVIEW);

export function GraphExplorer({
  rootId = '',
  scope = '',
  reload = 0,
  load = getGraph,
  overview = scopeOverview,
  onOpen,
  write = mutate,
  search = searchItems,
}: {
  rootId?: string;
  reload?: number;
  // scope is drawn as its most connected nodes (overview) until an id is centred.
  scope?: string;
  load?: (id: string, depth?: number) => Promise<Graph>;
  overview?: (scope: string) => Promise<Graph>;
  onOpen?: (it: Item) => void;
  write?: (m: Mutation[]) => Promise<unknown>;
  search?: (q: string) => Promise<Item[]>;
}) {
  const [id, setId] = useState(rootId);
  const [query, setQuery] = useState(rootId);
  const [depth, setDepth] = useState<'1' | '2' | '3'>('2');
  const [rels, setRels] = useState<string[]>([]);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [draw, setDraw] = useState<Relation>('blocks');
  const [rev, setRev] = useState(0);
  const [writeErr, setWriteErr] = useState<string | null>(null);
  const [found, setFound] = useState<Item[]>([]);
  const [linking, setLinking] = useState(false);
  const [linkFrom, setLinkFrom] = useState('');
  const [linkTo, setLinkTo] = useState('');
  const [linkFound, setLinkFound] = useState<Item[]>([]);

  // The link target is searched too.
  useEffect(() => {
    const q = linkTo.trim();
    if (q.length < 2) return setLinkFound([]);
    let live = true;
    search(q)
      .then((r) => live && setLinkFound(r.slice(0, 8)))
      .catch(() => live && setLinkFound([]));
    return () => {
      live = false;
    };
  }, [linkTo, search, reload]);

  // The centre is picked by searching titles and ids.
  useEffect(() => {
    const q = query.trim();
    if (q.length < 2 || q === id) return setFound([]);
    let live = true;
    search(q)
      .then((r) => live && setFound(r.slice(0, 8)))
      .catch(() => live && setFound([]));
    return () => {
      live = false;
    };
  }, [query, search, id, reload]);

  // keep: a live reload redraws in place instead of blanking the canvas while the fresh graph loads.
  const { data: graph, error } = useLoad(() => (id ? load(id, Number(depth)) : overview(scope)), [id, depth, load, overview, scope, rev, reload], true, [id, depth, load, overview, scope]);
  const present = graph ? [...new Set(graph.edges.map((e) => e.rel))].sort() : [];
  // React Flow v12 forgets a node's measured size when handed a new node object and only a fresh mount
  // measures it again: a live reload (or any render) with new objects left the canvas visibility:hidden
  // with no edges. So the flow is memoised on its inputs and the canvas remounts (key) when it changes.
  // A live reload hands back a new graph object even when nothing changed, and a remount resets the
  // viewer's pan and zoom, so the canvas follows the graph's content, not its identity.
  const sig = useMemo(() => (graph ? JSON.stringify(graph) : ''), [graph]);
  const stable = useMemo(() => (sig ? (JSON.parse(sig) as Graph) : undefined), [sig]);
  const gen = useRef(0);
  const flow = useMemo(() => ({ ...(stable ? toFlow(stable, rels, expanded) : { nodes: [], edges: [] }), key: ++gen.current }), [stable, rels, expanded]);
  const connect = (c: Connection) => {
    setWriteErr(null);
    write([{ op: 'add-edge', src: c.source, dst: c.target, rel: draw }])
      .then(() => setRev((r) => r + 1))
      .catch((e) => setWriteErr(String(e).replace(/^Error: /, '')));
  };

  return (
    <>
      <ViewHead
        title="Graph"
        sub={
          !graph
            ? 'The dependency graph around one item.'
            : `${
                id
                  ? `${graph.nodes.length} nodes and ${graph.edges.length} edges within ${depth} hop${depth === '1' ? '' : 's'} of ${shortId(graph.root)}.`
                  : `The ${graph.nodes.length} most connected nodes and ${graph.edges.length} edges in ${scope ? shortId(scope) : 'all workspaces'}; centre an item to explore around it.`
              } Click a node to open it, double-click to centre on it, drag between nodes to link them.`
        }
      />
      <form
        {...stylex.props(s.bar)}
        onSubmit={(e) => {
          e.preventDefault();
          setExpanded(new Set());
          setId(query.trim());
        }}
      >
        <label {...stylex.props(s.field)}>
          Centre
          <input id="graph-root" aria-label="Center node" list="graph-roots" placeholder="Search a title or id" value={query} onChange={(e) => setQuery(e.target.value)} {...stylex.props(x.input, s.input)} />
        </label>
        <datalist id="graph-roots">
          {found.map((f) => (
            <option key={f.id} value={f.id}>
              {f.kind}: {f.title}
            </option>
          ))}
        </datalist>
        <Button type="submit">Explore</Button>
        <Seg label="Depth" value={depth} onChange={setDepth} options={(['1', '2', '3'] as const).map((d) => ({ value: d, label: `${d} hop${d === '1' ? '' : 's'}` }))} />
        <label {...stylex.props(s.field)}>
          Draw edges as
          <select aria-label="Draw edges as" value={draw} onChange={(e) => setDraw(e.target.value as Relation)} {...stylex.props(x.select)}>
            {DRAW.map((r) => (
              <option key={r}>{r}</option>
            ))}
          </select>
        </label>
        <Button onClick={() => setLinking((o) => !o)} aria-expanded={linking}>
          <Icon name="i-link" />
          Link items
        </Button>
      </form>
      {linking && (
        // The keyboard way to draw an edge: the centre (or any id) to a searched item, by the relation above.
        <form
          aria-label="Link two items"
          {...stylex.props(s.bar)}
          onSubmit={(e) => {
            e.preventDefault();
            connect({ source: linkFrom.trim() || id, target: linkTo.trim(), sourceHandle: null, targetHandle: null });
            setLinkTo('');
          }}
        >
          <label {...stylex.props(s.field)}>
            From
            <input value={linkFrom} placeholder={id || 'an id'} onChange={(e) => setLinkFrom(e.target.value)} list="graph-roots" {...stylex.props(x.input)} />
          </label>
          <label {...stylex.props(s.field)}>
            {draw} to
            <input value={linkTo} placeholder="Search a title or id" onChange={(e) => setLinkTo(e.target.value)} list="graph-link-targets" {...stylex.props(x.input, s.input)} />
          </label>
          <datalist id="graph-link-targets">
            {linkFound.map((f) => (
              <option key={f.id} value={f.id}>
                {f.kind}: {f.title}
              </option>
            ))}
          </datalist>
          <Button type="submit" variant="primary" disabled={!linkTo.trim() || !(linkFrom.trim() || id)}>
            Link
          </Button>
        </form>
      )}
      {/* Whenever a graph is drawn, over the relations its edges carry (one relation included: the live
          overview is often all documents). */}
      {present.length > 0 && (
        <Seg
          label="Relations"
          value={rels.length === 1 ? rels[0] : 'all'}
          onChange={(v) => setRels(v === 'all' ? [] : [v])}
          options={[{ value: 'all', label: 'All relations' }, ...present.map((r) => ({ value: r, label: r, count: graph!.edges.filter((e) => e.rel === r).length }))]}
        />
      )}
      {writeErr && (
        <p role="alert" {...stylex.props(s.err)}>
          {writeErr}
        </p>
      )}
      <div {...stylex.props(s.canvas)}>
        {error ? (
          <Failed what="the graph" error={error} retry={() => setRev((r) => r + 1)} />
        ) : graph === null ? (
          <Skeleton rows={4} label="Loading graph" />
        ) : !id && graph.nodes.length === 0 ? (
          <Empty title="Pick an item to explore">Nothing in this scope is linked yet. Search a title or id above, or select an item in any list, to see what it depends on and what depends on it.</Empty>
        ) : (
          <div {...stylex.props(s.frame)} data-testid="graph-canvas">
            <ReactFlow
              key={flow.key}
              nodes={flow.nodes}
              edges={flow.edges}
              nodeTypes={nodeTypes}
              fitView
              minZoom={0.2}
              onConnect={connect}
              onNodeClick={(_, n) => {
                const d = n.data as GNodeData;
                if (d.cluster) setExpanded((e) => new Set([...e, d.cluster!.key]));
                else if (d.item) onOpen?.(d.item);
              }}
              onNodeDoubleClick={(_, n) => {
                const d = n.data as GNodeData;
                if (d.item) {
                  setQuery(d.item.id);
                  setId(d.item.id);
                }
              }}
              proOptions={{ hideAttribution: true }}
            >
              <Background gap={20} size={1} />
              <Controls showInteractive={false} />
            </ReactFlow>
          </div>
        )}
      </div>
      <Legend label="Graph legend">
        <LegendTitle>Edges</LegendTitle>
        {[...Object.keys(REL_STYLE), 'other'].map((r) => {
          const [color, dash] = relStyle(r);
          return (
            <LegendItem key={r}>
              <svg {...stylex.props(s.swatch)} aria-hidden="true">
                <line x1="0" x2="24" y1="6" y2="6" style={{ stroke: color, strokeWidth: 2, strokeDasharray: dash }} />
              </svg>
              {r}
            </LegendItem>
          );
        })}
        <LegendTitle>Nodes</LegendTitle>
        <LegendItem>
          <span {...stylex.props(s.stroke, s.center)} />
          centre
        </LegendItem>
        <LegendItem>
          <span {...stylex.props(s.stroke, s.ready)} />
          ready
        </LegendItem>
        <LegendItem>
          <span {...stylex.props(s.stroke, s.blocked)} />
          blocked
        </LegendItem>
        <LegendItem>
          <span {...stylex.props(s.stroke, s.cluster)} />
          {FANOUT}+ collapsed
        </LegendItem>
      </Legend>
    </>
  );
}
