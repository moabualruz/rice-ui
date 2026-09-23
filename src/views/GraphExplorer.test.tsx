import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { expect, test, vi } from 'vitest';

import { GraphExplorer, toFlow } from './GraphExplorer';
import { type Graph } from '../lib/api';

const sample: Graph = {
  root: 'issue/1',
  depth: 2,
  nodes: [
    { id: 'issue/1', kind: 'Issue', title: 'root', status: 'open', blockedBy: 0, unblocks: 1 },
    { id: 'issue/2', kind: 'Issue', title: 'dep', status: 'open', blockedBy: 0, unblocks: 0 },
  ],
  edges: [{ src: 'issue/1', dst: 'issue/2', rel: 'blocks' }],
};

test('toFlow centers the root and maps edges with relation labels', () => {
  const { nodes, edges } = toFlow(sample);
  const root = nodes.find((n) => n.id === 'issue/1')!;
  expect(root.position).toEqual({ x: 300, y: 220 });
  expect(root.data.label).toBe('Issue: root');
  expect(nodes).toHaveLength(2);
  expect(edges).toEqual([{ id: 'e0', source: 'issue/1', target: 'issue/2', label: 'blocks' }]);
});

test('loads the subgraph for the given root and re-explores on submit', async () => {
  const load = vi.fn(async (id: string) => ({ ...sample, root: id }));
  render(<GraphExplorer rootId="issue/1" load={load} />);

  await waitFor(() => expect(screen.getByTestId('graph-canvas')).toBeInTheDocument());
  expect(load).toHaveBeenCalledWith('issue/1', 2);

  fireEvent.change(screen.getByLabelText('Center node'), { target: { value: 'issue/9' } });
  fireEvent.click(screen.getByRole('button', { name: 'Explore' }));
  await waitFor(() => expect(load).toHaveBeenCalledWith('issue/9', 2));
});

test('shows an error alert when the loader fails', async () => {
  const load = vi.fn(async () => {
    throw new Error('boom');
  });
  render(<GraphExplorer rootId="x" load={load} />);
  await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('boom'));
});

test('with no root it prompts for a node instead of loading a placeholder id', () => {
  const load = vi.fn(async () => sample);
  render(<GraphExplorer load={load} />);
  expect(load).not.toHaveBeenCalled();
  expect(screen.getByText(/Enter a node id/)).toBeInTheDocument();
});

test('re-centers when the rootId prop changes (a new selection)', async () => {
  const load = vi.fn(async (id: string) => ({ ...sample, root: id }));
  const { rerender } = render(<GraphExplorer rootId="issue/1" load={load} />);
  await waitFor(() => expect(load).toHaveBeenCalledWith('issue/1', 2));
  rerender(<GraphExplorer rootId="issue/2" load={load} />);
  await waitFor(() => expect(load).toHaveBeenCalledWith('issue/2', 2));
  expect(screen.getByLabelText('Center node')).toHaveValue('issue/2');
});

test('toFlow lays hops out on rings wide enough that no two node boxes overlap', () => {
  // Root, 3 neighbours, 20 two-hop nodes: the old single ring overlapped labels at this size.
  const node = (id: string) => ({ id, kind: 'Issue', title: id, status: 'open', blockedBy: 0, unblocks: 0 });
  const hop1 = ['a', 'b', 'c'];
  const hop2 = Array.from({ length: 20 }, (_, i) => `x${i}`);
  const g: Graph = {
    root: 'r',
    depth: 2,
    nodes: [node('r'), ...hop1.map(node), ...hop2.map(node)],
    edges: [
      ...hop1.map((h) => ({ src: 'r', dst: h, rel: 'blocks' })),
      ...hop2.map((x, i) => ({ src: hop1[i % 3], dst: x, rel: 'part-of' })),
    ],
  };
  const { nodes } = toFlow(g);
  const at = (id: string) => nodes.find((n) => n.id === id)!.position;
  const dist = (p: { x: number; y: number }, q: { x: number; y: number }) => Math.hypot(p.x - q.x, p.y - q.y);
  // A 150x40 box around each centre cannot overlap another when centres are 160 or more apart.
  for (let i = 0; i < nodes.length; i++)
    for (let j = i + 1; j < nodes.length; j++)
      expect(dist(nodes[i].position, nodes[j].position)).toBeGreaterThanOrEqual(160);
  // Hops read outward: every two-hop node sits farther from the root than every neighbour.
  const r = at('r');
  const inner = Math.max(...hop1.map((h) => dist(at(h), r)));
  for (const x of hop2) expect(dist(at(x), r)).toBeGreaterThan(inner);
});
