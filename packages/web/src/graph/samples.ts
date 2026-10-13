// Sample inputs shared by the graph stories and tests. Plain data; nothing here is a product's.
import type { ExplainNode, GraphEdge, GraphNode, ImpactAdvice, ImpactBlocker, ImpactCategory } from '@moabualruz/rice-ui-core/graph';

export const NODES: GraphNode[] = [
  { id: 'plan', label: 'Plan the release', kind: 'task', status: 'success', statusLabel: 'done' },
  { id: 'build', label: 'Build the packages', kind: 'task', status: 'danger', statusLabel: 'blocked' },
  { id: 'test', label: 'Run the tests', kind: 'task', status: 'info', statusLabel: 'running' },
  { id: 'docs', label: 'Write the docs', kind: 'task', status: 'neutral', statusLabel: 'queued' },
  { id: 'ship', label: 'Publish', kind: 'task', status: 'unknown', statusLabel: 'unknown' },
];

export const EDGES: GraphEdge[] = [
  { from: 'plan', to: 'build', label: 'blocks' },
  { from: 'plan', to: 'test', label: 'blocks' },
  { from: 'build', to: 'ship', label: 'blocks' },
  { from: 'test', to: 'ship', label: 'blocks' },
  { from: 'docs', to: 'ship', label: 'blocks' },
];

export function bigGraph(count: number): { nodes: GraphNode[]; edges: GraphEdge[] } {
  const nodes = Array.from(
    { length: count },
    (_, i): GraphNode => ({
      id: `n${i}`,
      label: `Task ${i}`,
      kind: 'task',
      status: (['success', 'info', 'warn', 'danger'] as const)[i % 4],
      statusLabel: ['done', 'running', 'slow', 'blocked'][i % 4] as string,
    }),
  );
  const edges: GraphEdge[] = [];
  for (let i = 1; i < count; i++) {
    edges.push({ from: `n${Math.floor((i - 1) / 2)}`, to: `n${i}`, label: 'blocks' });
    if (i % 7 === 0 && i > 8) edges.push({ from: `n${i - 5}`, to: `n${i}`, label: 'blocks' });
  }
  return { nodes, edges };
}

export const EXPLAIN: ExplainNode[] = [
  {
    id: 'win',
    label: 'listen.address is 127.0.0.1:8080',
    status: 'success',
    statusLabel: 'won',
    source: 'environment RICE_LISTEN',
    revision: '41',
    permissionEpoch: 7,
    children: [
      { id: 'repo', label: 'repository config', status: 'neutral', statusLabel: 'overridden', source: 'repo config', revision: '9', permissionEpoch: 7 },
      {
        id: 'user',
        label: 'user config',
        status: 'stale',
        statusLabel: 'stale',
        source: 'user config',
        revision: '3',
        permissionEpoch: 5,
        detail: 'Read under an older permission epoch than the winner.',
      },
      {
        id: 'mystery',
        label: 'a layer nobody named',
        status: 'unknown',
        statusLabel: 'unknown',
        children: [{ id: 'deep', label: 'a cause below it', status: 'partial', statusLabel: 'partial', source: null }],
      },
    ],
  },
];

export const CATEGORIES: ImpactCategory[] = [
  { id: 'docs', label: 'Documents', count: 128 },
  { id: 'links', label: 'Links', count: 0 },
  { id: 'views', label: 'Saved views' },
  { id: 'sessions', label: 'Open sessions', count: 3 },
];
export const BLOCKERS: ImpactBlocker[] = [{ id: 'release', label: 'Release 0.3.0 is running', reason: 'A source cannot be deleted while a release reads it.' }];
export const ADVICE: ImpactAdvice[] = [
  { id: 'a', label: 'Documents that cite this source', relevant: 12, total: 128 },
  { id: 'b', label: 'Views that filter on it', relevant: 4 },
  { id: 'c', label: 'Sessions that touched it' },
];
