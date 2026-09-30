import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useRef } from 'react';
import { expect, test, vi } from 'vitest';

import type { Graph, Item } from '../lib/api';

// React Flow v12 resets a node's measured size when it is handed a new node object, and only a fresh
// mount measures again: the live instance's graph then stayed visibility:hidden with no edges after a
// live reload. The view must hand React Flow the same nodes across unrelated renders and remount it
// when new graph data arrives.
const seen: { nodes: unknown; id: number }[] = [];
let mounts = 0;
vi.mock('@xyflow/react', async (orig) => {
  const real = await orig<typeof import('@xyflow/react')>();
  return {
    ...real,
    ReactFlow: (p: { nodes: unknown }) => {
      const id = useRef(++mounts).current;
      seen.push({ nodes: p.nodes, id });
      return null;
    },
  };
});
import { GraphExplorer } from './GraphExplorer';

const node = (id: string): Item => ({ id, kind: 'Issue', title: id, status: 'open', blockedBy: 0, unblocks: 0 });
const g = (): Graph => ({ root: 'a', depth: 1, nodes: [node('a'), node('b')], edges: [{ src: 'a', dst: 'b', rel: 'blocks' }] });

test('unrelated renders keep the nodes, new graph data remounts the canvas', async () => {
  const load = vi.fn(async () => g());
  const { rerender } = render(<GraphExplorer rootId="a" load={load} search={async () => []} />);
  await screen.findByRole('group', { name: 'Relations' });
  seen.length = 0;
  fireEvent.change(screen.getByLabelText('Center node'), { target: { value: 'typing' } });
  await waitFor(() => expect(seen.length).toBeGreaterThan(0));
  expect(new Set(seen.map((s) => s.nodes)).size).toBe(1);
  expect(new Set(seen.map((s) => s.id)).size).toBe(1);
  const before = seen[seen.length - 1].id;
  // A live reload that returns the same content as a new object must not remount: a remount resets the
  // viewer's pan and zoom.
  rerender(<GraphExplorer rootId="a" load={load} reload={1} search={async () => []} />);
  await waitFor(() => expect(load).toHaveBeenCalledTimes(2));
  await new Promise((r) => setTimeout(r, 50));
  expect(seen[seen.length - 1].id).toBe(before);
  // New content does.
  load.mockImplementation(async () => ({ ...g(), nodes: [node('a'), node('b'), node('c')] }));
  rerender(<GraphExplorer rootId="a" load={load} reload={2} search={async () => []} />);
  await waitFor(() => expect(seen[seen.length - 1].id).not.toBe(before));
});
