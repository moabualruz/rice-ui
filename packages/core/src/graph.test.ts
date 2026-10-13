import { expect, test } from 'vitest';

import { buildGraph, defaultGraphLabels, describeGraphNode, layeredLayout, neighbor, outline } from './graph';

const nodes = [
  { id: 'a', label: 'Plan', kind: 'task', status: 'success' as const, statusLabel: 'done' },
  { id: 'b', label: 'Build', kind: 'task', status: 'danger' as const, statusLabel: 'blocked' },
  { id: 'c', label: 'Test' },
  { id: 'd', label: 'Release' },
];
const edges = [
  { from: 'a', to: 'b', label: 'blocks' },
  { from: 'a', to: 'c', label: 'blocks' },
  { from: 'b', to: 'd', label: 'blocks' },
  { from: 'c', to: 'd', label: 'blocks' },
];

test('buildGraph indexes edges and keeps dangling edges and duplicate ids reported, not drawn', () => {
  const g = buildGraph([...nodes, { id: 'a', label: 'Again' }], [...edges, { from: 'd', to: 'ghost' }, { from: 'ghost', to: 'a' }]);
  expect(g.nodes.map((n) => n.id)).toEqual(['a', 'b', 'c', 'd']);
  expect(g.byId.get('a')?.label).toBe('Plan');
  expect(g.duplicates).toEqual(['a']);
  expect(g.dangling).toHaveLength(2);
  expect(g.edges).toHaveLength(4);
  expect(g.outgoing.get('a')?.map((e) => e.to)).toEqual(['b', 'c']);
  expect(g.incoming.get('d')?.map((e) => e.from)).toEqual(['b', 'c']);
});

test('layeredLayout puts a node one layer after its deepest dependency, in input order, deterministically', () => {
  const g = buildGraph(nodes, edges);
  const p = layeredLayout(g, { nodeWidth: 100, nodeHeight: 40, gapX: 20, gapY: 10 });
  expect(p.a).toEqual({ x: 0, y: 0 });
  expect(p.b).toEqual({ x: 120, y: 0 });
  expect(p.c).toEqual({ x: 120, y: 50 });
  expect(p.d).toEqual({ x: 240, y: 0 });
  expect(layeredLayout(g, { nodeWidth: 100, nodeHeight: 40, gapX: 20, gapY: 10 })).toEqual(p);
  expect(layeredLayout(g, { direction: 'down' }).b?.y).toBeGreaterThan(0);
});

test('a cycle terminates and every node gets a position', () => {
  const g = buildGraph(
    [
      { id: 'x', label: 'X' },
      { id: 'y', label: 'Y' },
      { id: 'z', label: 'Z' },
    ],
    [
      { from: 'x', to: 'y' },
      { from: 'y', to: 'z' },
      { from: 'z', to: 'x' },
    ],
  );
  const p = layeredLayout(g);
  expect(Object.keys(p).sort()).toEqual(['x', 'y', 'z']);
  expect(new Set(Object.values(p).map((v) => `${v.x},${v.y}`)).size).toBe(3);
});

test('neighbor follows connections and moves among siblings; it returns nothing past an end', () => {
  const g = buildGraph(nodes, edges);
  expect(neighbor(g, 'a', 'next')).toBe('b');
  expect(neighbor(g, 'd', 'previous')).toBe('b');
  expect(neighbor(g, 'd', 'next')).toBeUndefined();
  expect(neighbor(g, 'a', 'previous')).toBeUndefined();
  expect(neighbor(g, 'b', 'sibling-next')).toBe('c');
  expect(neighbor(g, 'c', 'sibling-previous')).toBe('b');
  expect(neighbor(g, 'c', 'sibling-next')).toBeUndefined();
  expect(neighbor(g, 'a', 'sibling-next')).toBeUndefined();
  expect(neighbor(g, 'nope', 'sibling-next')).toBeUndefined();
});

test('outline lists every node once expanded, repeats a shared node without expanding it, and survives a cycle', () => {
  const rows = outline(buildGraph(nodes, edges));
  expect(rows.map((r) => `${'-'.repeat(r.depth)}${r.id}${r.repeated ? '*' : ''}`)).toEqual(['a', '-b', '--d', '-c', '--d*']);
  expect(rows[1]?.via).toBe('blocks');
  const cycle = outline(
    buildGraph(
      [
        { id: 'x', label: 'X' },
        { id: 'y', label: 'Y' },
      ],
      [
        { from: 'x', to: 'y' },
        { from: 'y', to: 'x' },
      ],
    ),
  );
  expect(cycle.map((r) => `${r.id}${r.repeated ? '*' : ''}`)).toEqual(['x', 'y', 'x*']);
  const beside = outline(
    buildGraph(
      [
        { id: 'r', label: 'R' },
        { id: 'p', label: 'P' },
        { id: 'q', label: 'Q' },
      ],
      [
        { from: 'p', to: 'q' },
        { from: 'q', to: 'p' },
      ],
    ),
  );
  expect(new Set(beside.map((r) => r.id))).toEqual(new Set(['r', 'p', 'q']));
  expect(outline(buildGraph([], []))).toEqual([]);
});

test('a node is named with its kind, its status word and its connection counts', () => {
  const g = buildGraph(nodes, edges);
  expect(describeGraphNode(g, 'b')).toBe('Build, task, blocked. 1 outgoing, 1 incoming.');
  expect(describeGraphNode(g, 'c')).toBe('Test. 1 outgoing, 1 incoming.');
  expect(describeGraphNode(g, 'zzz')).toBe('zzz');
  expect(defaultGraphLabels.summary(1, 1)).toBe('1 node, 1 connection');
  expect(defaultGraphLabels.summary(3, 2)).toBe('3 nodes, 2 connections');
  expect(defaultGraphLabels.dangling(1)).toContain('1 connection names a node');
});
