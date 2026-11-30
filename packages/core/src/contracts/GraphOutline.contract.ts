import type { GraphEdge, GraphLabels, GraphNode } from '../graph.js';

// The GraphOutline contract: the one props type the web (packages/web/src/graph/GraphOutline.tsx) and native
// (packages/native/src/graph/GraphOutline.tsx) renderers both take (docs/STANDARD.md). The shared English words are
// defaultGraphLabels in @moabualruz/rice-ui-core/graph.

export type GraphOutlineProps = {
  /** The accessible name of the outline ("Frontier graph, text form"). */
  label: string;
  nodes: readonly GraphNode[];
  edges: readonly GraphEdge[];
  /** `level` is native only: the depth word of a row's accessible text ("level 2"). Ignored on web. */
  labels?: Partial<GraphLabels & { level: (depth: number) => string }>;
  /** Called with a node id when its label is chosen; without it the labels are plain text. */
  onSelect?: (id: string) => void;
  /** The node to mark as the current one. */
  selectedId?: string;
};
