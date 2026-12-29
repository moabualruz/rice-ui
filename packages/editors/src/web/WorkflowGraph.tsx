import type { WorkflowAuthoringLabels } from '@moabualruz/rice-ui-core/contracts';
import { formatMessage } from '@moabualruz/rice-ui-core/i18n';
import { constructName, routeKey } from '@moabualruz/rice-ui-editors';
import { ActionButton } from '@moabualruz/rice-ui-web';
import * as stylex from '@stylexjs/stylex';
import {
  type AriaLabelConfig,
  applyNodeChanges,
  Background,
  type Connection,
  type Edge,
  type EdgeChange,
  Handle,
  type Node,
  type NodeChange,
  type NodeProps,
  Panel,
  Position,
  ReactFlow,
  useReactFlow,
  useStore,
} from '@xyflow/react';
import baseCss from '@xyflow/react/dist/base.css?inline';
import { type KeyboardEvent, useEffect, useLayoutEffect, useState, useSyncExternalStore } from 'react';
import type { WorkflowEditor } from '../workflow/controller.js';
import type { NameMap } from '../workflow/names.js';
import { placeNodes } from '../workflow/placement.js';
import type { Presentation, WorkflowNode } from '../workflow/types.js';
import { a } from './styles.js';

// The editable workflow canvas (@xyflow/react 12.12.0, MIT). Pointer and keyboard selection, dragging and connecting all
// dispatch the same validated editor transactions the outline and inspector use; the outline stays the complete
// non-drag path. rice-ui GraphCanvas is the read-only viewer of the same library; this one is the editor.

const STYLE_ID = 'rice-ui-editors-graph-base';
function useBaseStyles() {
  useLayoutEffect(() => {
    if (typeof document === 'undefined' || document.getElementById(STYLE_ID)) return;
    const el = document.createElement('style');
    el.id = STYLE_ID;
    el.textContent = baseCss;
    document.head.appendChild(el);
  }, []);
}

type GraphData = { semantic: WorkflowNode; label: string; kind: string; ports: readonly string[]; status: string | null };
type GraphNode = Node<GraphData, 'semantic'>;

function SemanticNode({ data, selected }: NodeProps<GraphNode>) {
  return (
    <div {...stylex.props(a.node, selected && a.nodeSelected)}>
      <Handle type="target" position={Position.Left} aria-hidden="true" />
      <p {...stylex.props(a.nodeTitle)}>{data.label}</p>
      <p {...stylex.props(a.nodeKind)}>
        {data.kind}
        {data.status ? ` / ${data.status}` : ''}
      </p>
      {data.ports.map((port) => (
        <div key={port} {...stylex.props(a.port)}>
          {port}
          <Handle type="source" position={Position.Right} id={port} aria-hidden="true" />
        </div>
      ))}
    </div>
  );
}
const nodeTypes = { semantic: SemanticNode };

/** React Flow reports the same selection changes for pointer and keyboard input. */
export function selectGraphChanges(editor: WorkflowEditor, changes: readonly (NodeChange | EdgeChange)[]) {
  const selections = changes.filter((change) => change.type === 'select');
  const selected = selections.filter((change) => change.selected).at(-1);
  const current = editor.snapshot().selected;
  if (selected) {
    if (selected.id !== current) editor.select(selected.id);
  } else if (current && selections.some((change) => change.id === current && !change.selected)) editor.select(null);
}

/** Commit final coordinates once, as one layout step; the canonical document is untouched. */
export function commitGraphPositions(editor: WorkflowEditor, updates: readonly { id: string; position: { x: number; y: number } }[]) {
  const state = editor.snapshot();
  if (!state.model || !editor.allowed('edit')) return;
  const positions = { ...state.presentation.positions };
  let changed = false;
  for (const update of updates) {
    if (!state.model.nodes.some((node) => node.id === update.id) || !Number.isFinite(update.position.x) || !Number.isFinite(update.position.y)) continue;
    const current = positions[update.id];
    if (current?.x === update.position.x && current?.y === update.position.y) continue;
    positions[update.id] = { ...update.position };
    changed = true;
  }
  if (changed) editor.layout({ ...state.presentation, positions });
}

export function commitGraphViewport(editor: WorkflowEditor, viewport: Presentation['viewport']) {
  const current = editor.snapshot().presentation.viewport;
  if (!editor.allowed('edit') || (current.x === viewport.x && current.y === viewport.y && current.zoom === viewport.zoom)) return;
  editor.layout({ ...editor.snapshot().presentation, viewport });
}

export function graphAriaLabels(words: WorkflowAuthoringLabels): AriaLabelConfig {
  return {
    'node.a11yDescription.default': words.nodeHelp,
    'node.a11yDescription.keyboardDisabled': words.nodeHelp,
    'node.a11yDescription.ariaLiveMessage': ({ direction, x, y }) => formatMessage(words.nodeMoved, { direction, x, y }),
    'edge.a11yDescription.default': words.edgeHelp,
    'controls.ariaLabel': words.graphControls,
    'controls.zoomIn.ariaLabel': words.zoomIn,
    'controls.zoomOut.ariaLabel': words.zoomOut,
    'controls.fitView.ariaLabel': words.fitView,
    'controls.interactive.ariaLabel': words.interactive,
    'minimap.ariaLabel': words.miniMap,
    'handle.ariaLabel': words.handle,
  };
}

function GraphControls({ words, interactive, onInteractive }: { words: WorkflowAuthoringLabels; interactive: boolean; onInteractive: (next: boolean) => void }) {
  const { zoomIn, zoomOut, fitView } = useReactFlow();
  const atMin = useStore((state) => state.transform[2] <= state.minZoom);
  const atMax = useStore((state) => state.transform[2] >= state.maxZoom);
  return (
    <Panel position="bottom-left">
      <div role="toolbar" aria-label={words.graphControls} {...stylex.props(a.controls)}>
        <ActionButton small isDisabled={atMax} onPress={() => void zoomIn()}>
          {words.zoomIn}
        </ActionButton>
        <ActionButton small isDisabled={atMin} onPress={() => void zoomOut()}>
          {words.zoomOut}
        </ActionButton>
        <ActionButton small onPress={() => void fitView()}>
          {words.fitView}
        </ActionButton>
        <ActionButton small aria-pressed={!interactive} onPress={() => onInteractive(!interactive)}>
          {words.interactive}
        </ActionButton>
      </div>
    </Panel>
  );
}

/** Undo and redo (Control or Command with Z, Shift for redo) and Escape, scoped to the canvas; text entry keeps its keys. */
export function shortcutKey(event: Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'shiftKey' | 'target'>): 'undo' | 'redo' | 'clear' | null {
  const target = event.target as Element | null;
  if (target?.closest?.('input,textarea,select,[contenteditable="true"]')) return null;
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') return event.shiftKey ? 'redo' : 'undo';
  return event.key === 'Escape' ? 'clear' : null;
}

export function WorkflowGraph({
  editor,
  words,
  constructNames,
  routesFor,
}: {
  editor: WorkflowEditor;
  words: WorkflowAuthoringLabels;
  constructNames?: NameMap;
  routesFor: (node: WorkflowNode) => readonly string[];
}) {
  useBaseStyles();
  const snapshot = useSyncExternalStore(editor.subscribe, editor.snapshot, editor.snapshot);
  const [nodes, setNodes] = useState<GraphNode[]>([]);
  const [hoveredEdge, setHoveredEdge] = useState<string | null>(null);
  const [interactive, setInteractive] = useState(true);
  const model = snapshot.model;
  const routeLabel = (route: string) => formatMessage(words.routeLabel, { route });
  // biome-ignore lint/correctness/useExhaustiveDependencies: the node list follows the editor snapshot fields named here
  useEffect(() => {
    const list = model?.nodes ?? [];
    const labelOf = (id: string) => snapshot.presentation.labels[id] ?? id;
    const byId = new Map(list.map((node) => [node.id, node]));
    // A node is as tall as its name, its kind and its ports: about 24 characters and 19 px a line.
    const heightOf = (id: string) => {
      const node = byId.get(id);
      return 20 + 19 * (Math.ceil(labelOf(id).length / 24) + 1 + (node ? routesFor(node).length : 0));
    };
    const placed = placeNodes([...byId.keys()], snapshot.presentation.positions, heightOf, { origin: 80, rowStep: 160 });
    setNodes(
      list.map((node) => ({
        id: node.id,
        type: 'semantic',
        position: placed.get(node.id) ?? { x: 80, y: 80 },
        selected: snapshot.selected === node.id,
        data: {
          semantic: node,
          label: labelOf(node.id),
          kind: constructName(node.kind, constructNames),
          ports: routesFor(node),
          status:
            snapshot.inspection?.semanticHash === snapshot.semanticHash ? (snapshot.inspection?.events.filter((event) => event.nodeId === node.id).at(-1)?.state ?? null) : null,
        },
      })),
    );
  }, [model, snapshot.presentation, snapshot.selected, snapshot.inspection, words, constructNames]);
  if (!model) return null;
  // One active connection label at a time avoids colliding labels where routes converge; the route outline names all.
  const activeEdgeId = model.edges.some((edge) => edge.id === hoveredEdge) ? hoveredEdge : snapshot.selected;
  const edges: Edge[] = model.edges.map((edge) => ({
    id: edge.id,
    source: edge.from,
    target: edge.to,
    sourceHandle: routeKey(edge),
    label: edge.id === activeEdgeId ? routeKey(edge) : undefined,
    ariaLabel: `${routeLabel(routeKey(edge))} / ${edge.from} / ${edge.to}`,
    selected: snapshot.selected === edge.id,
  }));
  const editable = editor.allowed('edit') && interactive;
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.nativeEvent.isComposing || event.defaultPrevented) return;
    const action = shortcutKey(event);
    if (action === 'undo' || action === 'redo') {
      event.preventDefault();
      if (action === 'undo') editor.undo();
      else editor.redo();
    } else if (action === 'clear' && editor.snapshot().selected !== null) editor.select(null);
  };
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: the keys are shortcuts of the focused canvas content, not a control of this wrapper
    <div {...stylex.props(a.canvas)} onKeyDown={onKeyDown} data-testid="workflow-graph">
      <ReactFlow<GraphNode>
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        onNodesChange={(changed: NodeChange<GraphNode>[]) => {
          setNodes((current) => applyNodeChanges(changed, current));
          selectGraphChanges(editor, changed);
          commitGraphPositions(
            editor,
            changed.flatMap((change) => (change.type === 'position' && change.dragging === false && change.position ? [{ id: change.id, position: change.position }] : [])),
          );
        }}
        onEdgesChange={(changed) => selectGraphChanges(editor, changed)}
        onNodeClick={(_event, node) => {
          if (editor.snapshot().selected !== node.id) editor.select(node.id);
        }}
        onEdgeClick={(_event, edge) => {
          if (editor.snapshot().selected !== edge.id) editor.select(edge.id);
        }}
        onEdgeMouseEnter={(_event, edge) => setHoveredEdge(edge.id)}
        onEdgeMouseLeave={(_event, edge) => setHoveredEdge((current) => (current === edge.id ? null : current))}
        onPaneClick={() => {
          if (editor.snapshot().selected !== null) editor.select(null);
        }}
        onConnect={(connection: Connection) => {
          if (connection.source && connection.target && connection.sourceHandle) editor.connect(connection.source, connection.target, connection.sourceHandle);
        }}
        onNodeDragStop={(_event, node) => commitGraphPositions(editor, [{ id: node.id, position: node.position }])}
        onMoveEnd={(_event, viewport) => commitGraphViewport(editor, viewport)}
        nodesConnectable={editable}
        nodesDraggable={editable}
        edgesReconnectable={false}
        elementsSelectable={interactive}
        deleteKeyCode={null}
        defaultViewport={snapshot.presentation.viewport}
        minZoom={0.1}
        maxZoom={4}
        ariaLabelConfig={graphAriaLabels(words)}
      >
        <GraphControls words={words} interactive={interactive} onInteractive={setInteractive} />
        <Background gap={24} />
      </ReactFlow>
    </div>
  );
}
