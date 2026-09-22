import * as stylex from '@stylexjs/stylex';
import { ReactFlow, Background, Controls, type Node, type Edge } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { useEffect, useState } from 'react';

import { color, space, font, text } from '../tokens/tokens.stylex';
import { getGraph, type Graph } from '../lib/api';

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
export function toFlow(g: Graph): { nodes: Node[]; edges: Edge[] } {
  const others = g.nodes.filter((n) => n.id !== g.root);
  const nodes: Node[] = g.nodes.map((n) => {
    if (n.id === g.root) {
      return { id: n.id, position: { x: 300, y: 220 }, data: { label: `${n.kind}: ${n.title}` } };
    }
    const i = others.findIndex((o) => o.id === n.id);
    const angle = (2 * Math.PI * i) / Math.max(others.length, 1);
    return {
      id: n.id,
      position: { x: 300 + 220 * Math.cos(angle), y: 220 + 180 * Math.sin(angle) },
      data: { label: `${n.kind}: ${n.title}` },
    };
  });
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
  const [graph, setGraph] = useState<Graph | null>(null);
  const [error, setError] = useState<string | null>(null);

  // A new selection re-centers the explorer; the state seed alone would ignore it.
  useEffect(() => {
    setId(rootId);
    setQuery(rootId);
  }, [rootId]);

  useEffect(() => {
    setGraph(null);
    setError(null);
    if (!id) return;
    load(id, 2)
      .then(setGraph)
      .catch((e) => setError(String(e)));
  }, [id, load]);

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
