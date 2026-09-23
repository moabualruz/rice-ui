import * as stylex from '@stylexjs/stylex';
import { ReactFlow, Background, Controls, type Node, type Edge } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { useEffect, useState } from 'react';

import { color, space, font, text } from '../tokens/tokens.stylex';
import { getGraph, type Graph } from '../lib/api';
import { useLoad } from '../lib/useLoad';

// GraphExplorer renders the connected subgraph around a node with React Flow (reuse, not hand-rolled
// SVG). The loader is injectable so it is tested with no live API. Nodes are laid out radially: the
// root centered, its neighbours on a ring, labelled with the CONTRACT kind + title.
const s = stylex.create({
  wrap: { height: '32rem', borderWidth: '1px', borderStyle: 'solid', borderColor: color.line },
  bar: { display: 'flex', gap: space.s2, alignItems: 'center', marginBottom: space.s3, fontFamily: font.sans, fontSize: text.bodySmSize },
  input: {
    fontFamily: font.sans,
    fontSize: text.bodySmSize,
    padding: space.s2,
    backgroundColor: color.surface,
    color: color.fg,
    borderWidth: '1px',
    borderStyle: 'solid',
    borderColor: color.line,
  },
  msg: { color: color.muted, fontFamily: font.sans, fontSize: text.bodySmSize, paddingBlock: space.s3 },
});

// toFlow maps a service Graph onto React Flow nodes/edges with a radial layout.
// Ring geometry: hop d sits on ring d around the root. RING is the gap between rings; SLOT is the arc
// each node needs (a ~150px label box plus air), so a crowded ring grows its radius instead of
// overlapping labels.
const CENTER = { x: 300, y: 220 };
const RING = 230;
const SLOT = 200;

export function toFlow(g: Graph): { nodes: Node[]; edges: Edge[] } {
  // Hop distance from the root over edges in either direction (breadth first).
  const hops = new Map<string, number>([[g.root, 0]]);
  for (let frontier = [g.root], d = 1; frontier.length; d++) {
    const next: string[] = [];
    for (const e of g.edges)
      for (const [a, b] of [[e.src, e.dst], [e.dst, e.src]])
        if (frontier.includes(a) && !hops.has(b)) {
          hops.set(b, d);
          next.push(b);
        }
    frontier = next;
  }
  const outer = Math.max(0, ...hops.values()) + 1; // a node no edge reaches still gets a ring
  const rings = new Map<number, string[]>();
  for (const n of g.nodes) {
    const d = hops.get(n.id) ?? outer;
    rings.set(d, [...(rings.get(d) ?? []), n.id]);
  }
  const position = new Map<string, { x: number; y: number }>();
  let radius = 0;
  for (const d of [...rings.keys()].sort((a, b) => a - b)) {
    const ids = rings.get(d)!;
    if (d === 0) {
      ids.forEach((id) => position.set(id, CENTER));
      continue;
    }
    radius = Math.max(radius + RING, (ids.length * SLOT) / (2 * Math.PI));
    ids.forEach((id, i) => {
      const angle = (2 * Math.PI * i) / ids.length + d * 0.35; // offset rings so spokes do not align
      position.set(id, { x: CENTER.x + radius * Math.cos(angle), y: CENTER.y + radius * Math.sin(angle) });
    });
  }
  const nodes: Node[] = g.nodes.map((n) => ({
    id: n.id,
    position: position.get(n.id)!,
    data: { label: `${n.kind}: ${n.title}` },
  }));
  const edges: Edge[] = g.edges.map((e, i) => ({
    id: `e${i}`,
    source: e.src,
    target: e.dst,
    label: e.rel,
  }));
  return { nodes, edges };
}

export function GraphExplorer({
  rootId = '',
  load = getGraph,
}: {
  rootId?: string;
  load?: (id: string, depth?: number) => Promise<Graph>;
}) {
  const [id, setId] = useState(rootId);
  const [query, setQuery] = useState(rootId);

  // A new selection re-centers the explorer; the state seed alone would ignore it.
  useEffect(() => {
    setId(rootId);
    setQuery(rootId);
  }, [rootId]);

  const { data: graph, error } = useLoad(() => (id ? load(id, 2) : undefined), [id, load]);

  const flow = graph ? toFlow(graph) : { nodes: [], edges: [] };

  return (
    <div>
      <form
        {...stylex.props(s.bar)}
        onSubmit={(e) => {
          e.preventDefault();
          setId(query);
        }}
      >
        <label htmlFor="graph-root">Center node</label>
        <input
          id="graph-root"
          {...stylex.props(s.input)}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <button type="submit">Explore</button>
      </form>
      {!id ? (
        <p {...stylex.props(s.msg)}>Enter a node id, or select an item in any list, to explore its neighbourhood.</p>
      ) : error ? (
        <p role="alert">{error}</p>
      ) : graph === null ? (
        <p {...stylex.props(s.msg)}>Loading...</p>
      ) : (
        <div {...stylex.props(s.wrap)} data-testid="graph-canvas">
          <ReactFlow nodes={flow.nodes} edges={flow.edges} fitView>
            <Background />
            <Controls />
          </ReactFlow>
        </div>
      )}
    </div>
  );
}
