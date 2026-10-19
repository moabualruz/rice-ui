// biome-ignore-all lint/a11y/useSemanticElements: the canvas is a group of focusable nodes; a fieldset would add a border and a legend
import {
  buildGraph,
  defaultGraphLabels,
  describeGraphNode,
  type GraphEdge,
  type GraphLabels,
  type GraphModel,
  type GraphNode,
  layeredLayout,
  neighbor,
  neutralize,
  type Positions,
} from '@moabualruz/rice-ui-core/graph';
import { t } from '@moabualruz/rice-ui-tokens/tokens.stylex';
import * as stylex from '@stylexjs/stylex';
import { Handle, MarkerType, type Node, type NodeProps, Position, ReactFlow, ReactFlowProvider, useReactFlow } from '@xyflow/react';
import baseCss from '@xyflow/react/dist/base.css?inline';
import { memo, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';

import { ActionButton } from '../aria/ActionButton';
import { Badge } from '../ui/kit';
import { v } from '../viewers/parts';

// GraphCanvas draws a graph (ticket rice-ui-v1/22) with @xyflow/react 12.12.0 (MIT): the product passes nodes, edges and,
// when it has one, a layout function; without one the layered layout of core is used. The canvas is web only (React Flow has no
// React Native build); GraphOutline is the required text form beside it and the only form on native.
//
// Keyboard and screen reader. The canvas is one tab stop: the active node or connection. A node is named "Build, task,
// blocked. 1 outgoing, 1 incoming." A connection is named "Plan blocks Build". Arrow keys walk the graph: from a node, Right
// goes to its first outgoing connection and Left to its first incoming one; from a connection, Right goes to the node it points
// at and Left to the node it comes from; Up and Down move to the previous and next sibling (nodes that share a parent, or
// connections out of the same node); Home and End jump to the first and last node; Enter or Space selects a node. Every move
// is also said in the status line, and the view follows the focus. Nodes are not draggable and cannot be connected: this is a
// viewer. Pan and zoom by pointer, and the Reset view, Zoom in and Zoom out buttons do the same from the keyboard.

const NODE_WIDTH = 190;
const NODE_HEIGHT = 56;
const STYLE_ID = 'rice-ui-graph-base';

// React Flow needs its base rules (the viewport, pane and node positioning). They are injected once, as text, so a consumer
// needs no extra stylesheet import.
function useBaseStyles() {
  useLayoutEffect(() => {
    if (typeof document === 'undefined' || document.getElementById(STYLE_ID)) return;
    const el = document.createElement('style');
    el.id = STYLE_ID;
    el.textContent = baseCss;
    document.head.appendChild(el);
  }, []);
}

const s = stylex.create({
  root: { display: 'grid', gap: t.sp4, minWidth: 0 },
  bar: { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: t.sp4 },
  hint: { margin: 0, color: t.fg2, fontSize: t.fs1, flex: 1, minWidth: '16ch' },
  frame: {
    position: 'relative',
    minWidth: 0,
    backgroundColor: t.surfaceSunk,
    borderRadius: t.rMd,
    boxShadow: `inset 0 0 0 1px ${t.border}`,
    overflow: 'hidden',
  },
  node: {
    boxSizing: 'border-box',
    width: `${NODE_WIDTH}px`,
    height: `${NODE_HEIGHT}px`,
    display: 'grid',
    alignContent: 'center',
    gap: t.sp1,
    paddingInline: t.sp4,
    backgroundColor: t.surface,
    color: t.fg,
    borderRadius: t.rMd,
    boxShadow: `inset 0 0 0 1px ${t.borderStrong}`,
    fontSize: t.fs1,
    overflow: 'hidden',
  },
  selected: { boxShadow: `inset 0 0 0 2px ${t.focus}` },
  label: { fontWeight: t.fwEmph, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' },
  meta: { display: 'flex', gap: t.sp3, alignItems: 'center', color: t.fg2, minWidth: 0, overflow: 'hidden', whiteSpace: 'nowrap' },
  handle: { opacity: 0, pointerEvents: 'none' },
  status: { color: t.fg2, fontSize: t.fs1, minHeight: '1.5em' },
  note: { margin: 0, color: t.fg2, fontSize: t.fs1 },
  empty: { padding: t.sp6, color: t.fg2 },
});

type RiceData = { node: GraphNode; selected: boolean } & Record<string, unknown>;

const RiceNode = memo(function RiceNode({ data }: NodeProps<Node<RiceData>>) {
  const { node, selected } = data;
  return (
    <div aria-hidden="true" {...stylex.props(s.node, selected && s.selected)}>
      <Handle type="target" position={Position.Left} isConnectable={false} {...stylex.props(s.handle)} />
      <span {...stylex.props(s.label)} title={neutralize(node.label)}>
        {neutralize(node.label)}
      </span>
      <span {...stylex.props(s.meta)}>
        {node.status && node.statusLabel ? <Badge tone={node.status}>{neutralize(node.statusLabel)}</Badge> : null}
        {node.kind ? <span>{neutralize(node.kind)}</span> : null}
      </span>
      <Handle type="source" position={Position.Right} isConnectable={false} {...stylex.props(s.handle)} />
    </div>
  );
});

const NODE_TYPES = { rice: RiceNode };

export type GraphCanvasProps = {
  /** The accessible name of the canvas ("Frontier graph"). */
  label: string;
  nodes: readonly GraphNode[];
  edges: readonly GraphEdge[];
  /** Positions for the nodes; without it the layered layout of core is used. A node it does not place is put at the origin. */
  layout?: (model: GraphModel) => Positions;
  selectedId?: string;
  /** Called with a node id on Enter, Space or a click. */
  onSelect?: (id: string) => void;
  /** The height of the canvas: a CSS length or pixels. Default 480. */
  height?: number | string;
  /** The most nodes drawn; the rest are counted in a note. Default 5000. */
  maxNodes?: number;
  labels?: Partial<GraphLabels>;
};

type Active = { kind: 'node'; id: string } | { kind: 'edge'; key: string };
const connectionKey = (edge: GraphEdge) => JSON.stringify([edge.from, edge.to, edge.label ?? null]);
// Identical parallel connections have no id, so the occurrence ordinal keeps each one addressable; the first occurrence keeps the plain key.
const connectionKeys = (edges: readonly GraphEdge[]) => {
  const seen = new Map<string, number>();
  return edges.map((edge) => {
    const base = connectionKey(edge);
    const occurrence = seen.get(base) ?? 0;
    seen.set(base, occurrence + 1);
    return occurrence === 0 ? base : `${base}#${occurrence}`;
  });
};
const keyOf = (a: Active, edgeIndex: ReadonlyMap<string, number>) => (a.kind === 'node' ? `n:${a.id}` : `e:${edgeIndex.get(a.key) ?? -1}`);

function Inner({ label, nodes, edges, layout, selectedId, onSelect, height = 480, maxNodes = 5000, labels }: GraphCanvasProps) {
  useBaseStyles();
  const l = useMemo<GraphLabels>(() => ({ ...defaultGraphLabels, ...labels }), [labels]);
  const flow = useReactFlow();
  const hintId = useId();
  const frame = useRef<HTMLDivElement>(null);
  const model = useMemo(() => buildGraph(nodes.slice(0, maxNodes), edges), [nodes, edges, maxNodes]);
  const positions = useMemo(() => (layout ? layout(model) : layeredLayout(model, { nodeWidth: NODE_WIDTH, nodeHeight: NODE_HEIGHT })), [model, layout]);
  const [requestedActive, setActive] = useState<Active | undefined>(() => (model.nodes[0] ? { kind: 'node', id: model.nodes[0].id } : undefined));
  const [status, setStatus] = useState('');
  const moved = useRef(false);
  const recoveryFrame = useRef<number | undefined>(undefined);
  const focusedElement = useRef<HTMLElement | null>(null);
  const cancelRecovery = useCallback(() => {
    moved.current = false;
    if (recoveryFrame.current !== undefined) cancelAnimationFrame(recoveryFrame.current);
    recoveryFrame.current = undefined;
  }, []);

  // Logical connection identity survives changes to the current rendering order.
  const edgeKeys = useMemo(() => connectionKeys(model.edges), [model]);
  const edgeKeyOf = useMemo(() => new Map(model.edges.map((edge, index) => [edge, edgeKeys[index] as string])), [model, edgeKeys]);
  const edgeIndex = useMemo(() => new Map(edgeKeys.map((key, index) => [key, index])), [edgeKeys]);
  const edgeFor = useCallback(
    (key: string) => {
      const index = edgeIndex.get(key);
      return index === undefined ? undefined : model.edges[index];
    },
    [edgeIndex, model],
  );
  const active = useMemo<Active | undefined>(() => {
    if (requestedActive && (requestedActive.kind === 'node' ? model.byId.has(requestedActive.id) : edgeIndex.has(requestedActive.key))) return requestedActive;
    return model.nodes[0] ? { kind: 'node', id: model.nodes[0].id } : undefined;
  }, [requestedActive, model, edgeIndex]);
  useEffect(() => {
    if (requestedActive !== active) setActive(active);
  }, [requestedActive, active]);
  const nameOf = useCallback((id: string) => neutralize(model.byId.get(id)?.label ?? id), [model]);
  const activeKey = active ? keyOf(active, edgeIndex) : '';

  const rfNodes = useMemo<Node<RiceData>[]>(
    () =>
      model.nodes.map((node) => ({
        id: node.id,
        type: 'rice',
        position: positions[node.id] ?? { x: 0, y: 0 },
        width: NODE_WIDTH,
        height: NODE_HEIGHT,
        data: { node, selected: node.id === selectedId },
        ariaLabel: describeGraphNode(model, node.id, l),
        draggable: false,
        connectable: false,
        selectable: false,
        focusable: true,
        domAttributes: { tabIndex: activeKey === `n:${node.id}` ? 0 : -1, 'data-rice-key': `n:${node.id}`, 'data-target-equivalent': 'zoom-in' } as never,
      })),
    [model, positions, selectedId, activeKey, l],
  );
  const rfEdges = useMemo(
    () =>
      model.edges.map((edge, i) => ({
        id: `e${i}`,
        source: edge.from,
        target: edge.to,
        label: edge.label ? neutralize(edge.label) : undefined,
        ariaLabel: l.edge(nameOf(edge.from), nameOf(edge.to), edge.label === undefined ? undefined : neutralize(edge.label)),
        focusable: true,
        selectable: false,
        markerEnd: { type: MarkerType.ArrowClosed, width: 16, height: 16 },
        style: { stroke: 'var(--border-strong)', strokeWidth: activeKey === `e:${i}` ? 3 : 1.5 },
        labelStyle: { fill: 'var(--fg-2)', fontSize: 11 },
        labelBgStyle: { fill: 'var(--surface-sunk)' },
        domAttributes: { tabIndex: activeKey === `e:${i}` ? 0 : -1, 'data-rice-key': `e:${i}`, 'data-target-equivalent': 'zoom-in' } as never,
      })),
    [model, activeKey, l, nameOf],
  );

  // After a key move the element that took the roving tab stop gets focus, and the view follows it. React Flow re-renders its
  // elements while the viewport moves, which can drop focus, so the focus is asked for again on the next frames until it holds.
  useEffect(() => {
    if (!moved.current || !active) return;
    let tries = 0;
    const attempt = () => {
      recoveryFrame.current = undefined;
      if (!moved.current) return;
      const target = frame.current?.querySelector<HTMLElement>(`[data-rice-key="${CSS.escape(activeKey)}"]`);
      const here = document.activeElement;
      // Body focus is recoverable only after the previously focused graph element was removed.
      if ((here === document.body && focusedElement.current?.isConnected) || (here !== null && here !== document.body && !frame.current?.contains(here))) {
        cancelRecovery();
        return;
      }
      if (target && here !== target) target.focus({ preventScroll: true });
      if (target && document.activeElement === target && tries >= 2) {
        cancelRecovery();
        return;
      }
      if (++tries < 8) recoveryFrame.current = requestAnimationFrame(attempt);
      else cancelRecovery();
    };
    attempt();
    return () => {
      if (recoveryFrame.current !== undefined) cancelAnimationFrame(recoveryFrame.current);
      recoveryFrame.current = undefined;
    };
  }, [active, activeKey, cancelRecovery]);

  const follow = useCallback(
    (a: Active) => {
      const id = a.kind === 'node' ? a.id : edgeFor(a.key)?.from;
      const p = id === undefined ? undefined : positions[id];
      if (p) flow.setCenter(p.x + NODE_WIDTH / 2, p.y + NODE_HEIGHT / 2, { zoom: flow.getZoom(), duration: 0 });
    },
    [flow, edgeFor, positions],
  );

  const go = useCallback(
    (next: Active | undefined, message: string) => {
      const edge = next?.kind === 'edge' ? edgeFor(next.key) : undefined;
      if (!next || (next.kind === 'node' ? !model.byId.has(next.id) : !edge)) {
        setStatus(message);
        return;
      }
      moved.current = true;
      setActive(next);
      follow(next);
      if (next.kind === 'node') setStatus(describeGraphNode(model, next.id, l));
      else if (edge) setStatus(l.edge(nameOf(edge.from), nameOf(edge.to), edge.label));
    },
    [follow, model, l, nameOf, edgeFor],
  );

  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Tab') {
      cancelRecovery();
      return;
    }
    if (!active) return;
    const key = e.key;
    if (!['ArrowRight', 'ArrowLeft', 'ArrowUp', 'ArrowDown', 'Home', 'End', 'Enter', ' '].includes(key)) return;
    e.preventDefault();
    const none = l.none;
    if (key === 'Home') return go(model.nodes[0] ? { kind: 'node', id: model.nodes[0].id } : undefined, none);
    if (key === 'End') return go(model.nodes.length ? { kind: 'node', id: model.nodes[model.nodes.length - 1]?.id as string } : undefined, none);
    if (active.kind === 'node') {
      if (key === 'Enter' || key === ' ') {
        if (model.byId.has(active.id)) onSelect?.(active.id);
        return;
      }
      if (key === 'ArrowRight') {
        const edge = model.outgoing.get(active.id)?.[0];
        return go(edge ? { kind: 'edge', key: edgeKeyOf.get(edge) as string } : undefined, `${nameOf(active.id)}: ${l.none}`);
      }
      if (key === 'ArrowLeft') {
        const edge = model.incoming.get(active.id)?.[0];
        return go(edge ? { kind: 'edge', key: edgeKeyOf.get(edge) as string } : undefined, `${nameOf(active.id)}: ${l.none}`);
      }
      const sibling = neighbor(model, active.id, key === 'ArrowDown' ? 'sibling-next' : 'sibling-previous');
      return go(sibling ? { kind: 'node', id: sibling } : undefined, none);
    }
    const edge = edgeFor(active.key);
    if (!edge) return;
    if (key === 'ArrowRight') return go({ kind: 'node', id: edge.to }, none);
    if (key === 'ArrowLeft') return go({ kind: 'node', id: edge.from }, none);
    if (key === 'Enter' || key === ' ') return;
    const siblings = model.outgoing.get(edge.from) ?? [];
    const at = siblings.indexOf(edge);
    const other = siblings[key === 'ArrowDown' ? at + 1 : at - 1];
    return go(other ? { kind: 'edge', key: edgeKeyOf.get(other) as string } : undefined, none);
  };

  if (model.nodes.length === 0)
    return (
      <p role="status" {...stylex.props(s.empty)}>
        {l.noNodes}
      </p>
    );

  return (
    <div {...stylex.props(s.root)}>
      <div {...stylex.props(s.bar)}>
        <p id={hintId} {...stylex.props(s.hint)}>
          {l.canvasHint}
        </p>
        <ActionButton small onPress={() => flow.zoomOut({ duration: 0 })}>
          {l.zoomOut}
        </ActionButton>
        <ActionButton small onPress={() => flow.zoomIn({ duration: 0 })}>
          {l.zoomIn}
        </ActionButton>
        <ActionButton small onPress={() => flow.fitView({ duration: 0, padding: 0.1 })}>
          {l.resetView}
        </ActionButton>
      </div>
      <div
        ref={frame}
        role="group"
        aria-label={label}
        aria-describedby={hintId}
        style={{ height }}
        {...stylex.props(s.frame)}
        onKeyDown={onKeyDown}
        onFocus={(e) => {
          const target = e.target as HTMLElement;
          const key = target.getAttribute('data-rice-key');
          if (!key) return;
          focusedElement.current = target;
          if (key === activeKey) return;
          if (key.startsWith('n:') && model.byId.has(key.slice(2))) setActive({ kind: 'node', id: key.slice(2) });
          else if (key.startsWith('e:')) {
            const edge = model.edges[Number(key.slice(2))];
            const edgeKey = edgeKeys[Number(key.slice(2))];
            if (edge && edgeKey !== undefined) setActive({ kind: 'edge', key: edgeKey });
          }
        }}
        onBlur={(e) => {
          if (e.relatedTarget !== null && !e.currentTarget.contains(e.relatedTarget)) cancelRecovery();
        }}
      >
        <ReactFlow
          nodes={rfNodes}
          edges={rfEdges}
          nodeTypes={NODE_TYPES}
          fitView
          fitViewOptions={{ padding: 0.1 }}
          minZoom={0.05}
          maxZoom={2}
          nodesDraggable={false}
          nodesConnectable={false}
          elementsSelectable={false}
          nodesFocusable
          edgesFocusable
          disableKeyboardA11y
          onlyRenderVisibleElements={model.nodes.length > 300}
          proOptions={{ hideAttribution: true }}
          onNodeClick={(_, node) => {
            if (!model.byId.has(node.id)) return;
            setActive({ kind: 'node', id: node.id });
            onSelect?.(node.id);
          }}
        />
      </div>
      <p role="status" aria-live="polite" {...stylex.props(s.status, v.srOnly)}>
        {status}
      </p>
      {(model.dangling.length > 0 || nodes.length > maxNodes) && (
        <p {...stylex.props(s.note)}>
          {[model.dangling.length > 0 ? l.dangling(model.dangling.length) : '', nodes.length > maxNodes ? l.bounded(maxNodes, nodes.length) : ''].filter(Boolean).join(' ')}
        </p>
      )}
    </div>
  );
}

export function GraphCanvas(props: GraphCanvasProps) {
  return (
    <ReactFlowProvider>
      <Inner {...props} />
    </ReactFlowProvider>
  );
}
