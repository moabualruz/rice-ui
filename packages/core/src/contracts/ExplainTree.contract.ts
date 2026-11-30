import type { ExplainLabels, ExplainNode } from '../explain.js';

// The ExplainTree contract: the one props type the web (packages/web/src/graph/ExplainTree.tsx) and native
// (packages/native/src/graph/ExplainTree.tsx) renderers both take (docs/STANDARD.md). The shared English words are
// defaultExplainLabels in @moabualruz/rice-ui-core/graph.

export type ExplainTreeProps = {
  /** The accessible name of the tree ("Why listen.address is 127.0.0.1:8080"). */
  label: string;
  nodes: readonly ExplainNode[];
  /** Start with every node open (default) or only the roots. */
  defaultExpanded?: 'all' | 'roots';
  /** The open node ids, when the product controls them. */
  expandedKeys?: Iterable<string>;
  onExpandedChange?: (keys: Set<string>) => void;
  /** `level` is native only: the depth word of a row's accessible text ("level 2"). Ignored on web. */
  labels?: Partial<ExplainLabels & { level: (depth: number) => string }>;
};
