// The graph model (ticket rice-ui-v1/22), headless: nodes and edges from a product (Observe's frontier graph, Catalog's binding
// impact, the HYP views), the adjacency every viewer needs, a layered layout for products that have none, the keyboard
// neighborhood a screen reader and keyboard user walks, and the text outline that stands in for the picture. The web GraphCanvas
// draws it with @xyflow/react; the outline is the required fallback on the web and the only form on native.
//
// Nothing here knows a product: a node has an id, a label and optionally a kind, a status tone and a detail; an edge has two ids
// and optionally a label. An edge to an id that is not a node is kept and reported (a graph from a partial answer is common), never
// dropped and never drawn.

import type { StatusTone } from './status.js';
import { neutralize } from './viewerText.js';

export type GraphNode = {
  id: string;
  label: string;
  /** The product's word for what the node is ("task", "source", "binding"). */
  kind?: string;
  status?: StatusTone;
  /** A word for the status ("blocked", "ready"); shown with the glyph, so color is never the only carrier. */
  statusLabel?: string;
  detail?: string;
};

export type GraphEdge = {
  from: string;
  to: string;
  /** What the edge means ("blocks", "depends on", "references"). */
  label?: string;
};

export type GraphModel = {
  nodes: GraphNode[];
  /** Edges between known nodes, in input order. */
  edges: GraphEdge[];
  /** Edges that name a node the graph does not have, kept so a viewer can say so. */
  dangling: GraphEdge[];
  /** Node ids that occurred more than once; the first occurrence wins. */
  duplicates: string[];
  outgoing: ReadonlyMap<string, GraphEdge[]>;
  incoming: ReadonlyMap<string, GraphEdge[]>;
  byId: ReadonlyMap<string, GraphNode>;
};

export function buildGraph(nodes: readonly GraphNode[], edges: readonly GraphEdge[]): GraphModel {
  const byId = new Map<string, GraphNode>();
  const duplicates: string[] = [];
  const kept: GraphNode[] = [];
  for (const node of nodes) {
    if (byId.has(node.id)) {
      if (!duplicates.includes(node.id)) duplicates.push(node.id);
      continue;
    }
    byId.set(node.id, node);
    kept.push(node);
  }
  const outgoing = new Map<string, GraphEdge[]>();
  const incoming = new Map<string, GraphEdge[]>();
  for (const node of kept) {
    outgoing.set(node.id, []);
    incoming.set(node.id, []);
  }
  const good: GraphEdge[] = [];
  const dangling: GraphEdge[] = [];
  for (const edge of edges) {
    if (!byId.has(edge.from) || !byId.has(edge.to)) {
      dangling.push(edge);
      continue;
    }
    good.push(edge);
    outgoing.get(edge.from)?.push(edge);
    incoming.get(edge.to)?.push(edge);
  }
  return { nodes: kept, edges: good, dangling, duplicates, outgoing, incoming, byId };
}

export type LayoutOptions = {
  nodeWidth?: number;
  nodeHeight?: number;
  gapX?: number;
  gapY?: number;
  /** "right" lays layers left to right (default), "down" top to bottom. */
  direction?: 'right' | 'down';
};

export type Positions = Record<string, { x: number; y: number }>;

/**
 * layeredLayout places nodes in layers by longest path from the nodes nothing points at, and orders each layer by the mean
 * position of its parents. It is deterministic (input order breaks ties), terminates on cycles (an edge back to a node on the
 * current path is ignored for layering) and is meant for products that have no layout of their own; a product with a layout
 * engine passes its own positions instead.
 */
export function layeredLayout(model: GraphModel, options: LayoutOptions = {}): Positions {
  const { nodeWidth = 180, nodeHeight = 48, gapX = 60, gapY = 24, direction = 'right' } = options;
  const layerOf = new Map<string, number>();
  const state = new Map<string, 'open' | 'done'>();
  const visit = (id: string): number => {
    if (state.get(id) === 'done') return layerOf.get(id) as number;
    state.set(id, 'open');
    let layer = 0;
    for (const edge of model.incoming.get(id) ?? []) {
      if (state.get(edge.from) === 'open') continue;
      layer = Math.max(layer, visit(edge.from) + 1);
    }
    state.set(id, 'done');
    layerOf.set(id, layer);
    return layer;
  };
  for (const node of model.nodes) visit(node.id);
  const layers: string[][] = [];
  for (const node of model.nodes) {
    const l = layerOf.get(node.id) as number;
    const layer = layers[l] ?? [];
    layer.push(node.id);
    layers[l] = layer;
  }
  const order = new Map<string, number>();
  layers.forEach((ids, l) => {
    if (l > 0) {
      const mean = (id: string) => {
        const parents = (model.incoming.get(id) ?? []).map((e) => order.get(e.from)).filter((n): n is number => n !== undefined);
        return parents.length === 0 ? Number.POSITIVE_INFINITY : parents.reduce((a, b) => a + b, 0) / parents.length;
      };
      const rank = new Map(ids.map((id, i) => [id, i]));
      ids.sort((a, b) => mean(a) - mean(b) || (rank.get(a) as number) - (rank.get(b) as number));
    }
    ids.forEach((id, i) => {
      order.set(id, i);
    });
  });
  const out: Positions = {};
  layers.forEach((ids, l) => {
    ids.forEach((id, i) => {
      out[id] = direction === 'right' ? { x: l * (nodeWidth + gapX), y: i * (nodeHeight + gapY) } : { x: i * (nodeWidth + gapX), y: l * (nodeHeight + gapY) };
    });
  });
  return out;
}

export type Direction = 'next' | 'previous' | 'sibling-next' | 'sibling-previous';

/**
 * neighbor is where an arrow key goes from a node: "next" follows the first outgoing edge, "previous" the first incoming one,
 * and the two sibling directions move among the nodes that share the first parent (or among the roots), in input order. It
 * returns undefined at an end, so the viewer can say there is nothing further.
 */
export function neighbor(model: GraphModel, id: string, direction: Direction): string | undefined {
  if (direction === 'next') return model.outgoing.get(id)?.[0]?.to;
  if (direction === 'previous') return model.incoming.get(id)?.[0]?.from;
  const parent = model.incoming.get(id)?.[0]?.from;
  const siblings =
    parent === undefined ? model.nodes.filter((n) => (model.incoming.get(n.id)?.length ?? 0) === 0).map((n) => n.id) : (model.outgoing.get(parent) ?? []).map((e) => e.to);
  const at = siblings.indexOf(id);
  if (at < 0) return undefined;
  return siblings[direction === 'sibling-next' ? at + 1 : at - 1];
}

export type GraphLabels = {
  /** "Build job, task, blocked. 2 outgoing, 1 incoming." */
  node: (node: GraphNode, outgoing: number, incoming: number) => string;
  edge: (from: string, to: string, label: string | undefined) => string;
  /** "3 nodes, 2 connections" */
  summary: (nodes: number, edges: number) => string;
  dangling: (count: number) => string;
  alreadyListed: string;
  noNodes: string;
  resetView: string;
  zoomIn: string;
  zoomOut: string;
  canvasHint: string;
  /** "Connects to" and "Connected from", the two lists of the outline. */
  connectsTo: string;
  connectedFrom: string;
  none: string;
  /** "Showing 200 of 2,000 nodes" when the canvas is bounded. */
  bounded: (shown: number, total: number) => string;
};

export const defaultGraphLabels: GraphLabels = {
  node: (node, outgoing, incoming) => {
    const parts = [node.label];
    if (node.kind) parts.push(node.kind);
    if (node.statusLabel) parts.push(node.statusLabel);
    return `${parts.join(', ')}. ${outgoing} outgoing, ${incoming} incoming.`;
  },
  edge: (from, to, label) => `${from} ${label ?? 'connects to'} ${to}`,
  summary: (nodes, edges) => `${nodes} ${nodes === 1 ? 'node' : 'nodes'}, ${edges} ${edges === 1 ? 'connection' : 'connections'}`,
  dangling: (count) => `${count} ${count === 1 ? 'connection names' : 'connections name'} a node that is not in this graph`,
  alreadyListed: 'already listed above',
  noNodes: 'No nodes',
  resetView: 'Reset view',
  zoomIn: 'Zoom in',
  zoomOut: 'Zoom out',
  canvasHint: 'Arrow keys follow connections: right to a dependent, left to a dependency, up and down between siblings.',
  connectsTo: 'Connects to',
  connectedFrom: 'Connected from',
  none: 'none',
  bounded: (shown, total) => `Showing ${shown} of ${total} nodes`,
};

/** describeGraphNode is the accessible name of a node: label, kind, status word, and how many connections it has. */
export function describeGraphNode(model: GraphModel, id: string, labels: GraphLabels = defaultGraphLabels): string {
  const node = model.byId.get(id);
  if (!node) return id;
  const safe: GraphNode = { ...node, label: neutralize(node.label) };
  if (node.kind !== undefined) safe.kind = neutralize(node.kind);
  if (node.statusLabel !== undefined) safe.statusLabel = neutralize(node.statusLabel);
  return labels.node(safe, model.outgoing.get(id)?.length ?? 0, model.incoming.get(id)?.length ?? 0);
}

export type OutlineRow = {
  id: string;
  label: string;
  depth: number;
  /** The node was already listed under another parent (or is a cycle back); its children are not repeated. */
  repeated: boolean;
  /** How the node is reached from its parent row; undefined for a root. */
  via?: string;
  node: GraphNode;
};

/**
 * outline is the text alternative of the graph: a forest in reading order. Roots are the nodes nothing points at (or, in a
 * graph that is all cycle, the first node); each node lists what it connects to, nested; a node reached a second time is listed
 * again once, marked repeated, and not expanded, so the outline is finite for any graph and never hides a connection.
 */
export function outline(model: GraphModel): OutlineRow[] {
  const rows: OutlineRow[] = [];
  const seen = new Set<string>();
  const roots = model.nodes.filter((n) => (model.incoming.get(n.id)?.length ?? 0) === 0);
  const start = roots.length > 0 ? roots : model.nodes.slice(0, 1);
  const walk = (id: string, depth: number, via: string | undefined) => {
    const node = model.byId.get(id) as GraphNode;
    const repeated = seen.has(id);
    rows.push({ id, label: node.label, depth, repeated, via, node });
    if (repeated) return;
    seen.add(id);
    for (const edge of model.outgoing.get(id) ?? []) walk(edge.to, depth + 1, edge.label ?? 'connects to');
  };
  for (const root of start) walk(root.id, 0, undefined);
  // Nodes unreachable from the chosen roots (a cycle beside a tree) still appear.
  for (const node of model.nodes) if (!seen.has(node.id)) walk(node.id, 0, undefined);
  return rows;
}
