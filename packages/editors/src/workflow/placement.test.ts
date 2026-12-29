import { describe, expect, it } from 'vitest';
import { NODE_WIDTH, placeNodes } from './placement.js';

const GRID = { origin: 80, rowStep: 160 };

function overlaps(ids: string[], saved: Record<string, { x: number; y: number }>, heights: Record<string, number>) {
  const heightOf = (id: string) => heights[id] ?? 80;
  const at = [...placeNodes(ids, saved, heightOf, GRID)];
  return at.flatMap(([a, p], i) =>
    at.slice(i + 1).flatMap(([b, q]) => (Math.abs(p.x - q.x) < NODE_WIDTH && p.y < q.y + heightOf(b) && q.y < p.y + heightOf(a) ? [`${a} ${b}`] : [])),
  );
}

describe('placeNodes', () => {
  it('keeps the usual grid when nothing is in the way', () => {
    expect([...placeNodes(['a', 'b', 'c', 'd'], {}, () => 80, GRID).values()]).toEqual([
      { x: 80, y: 80 },
      { x: 360, y: 80 },
      { x: 640, y: 80 },
      { x: 80, y: 240 },
    ]);
  });

  it('puts a new node beside a saved one, never on it, and leaves the saved one alone', () => {
    const saved = { b: { x: 90, y: 60 } };
    expect(placeNodes(['a', 'b'], saved, () => 150, GRID).get('b')).toEqual(saved.b);
    expect(overlaps(['a', 'b', 'c'], saved, { b: 150 })).toEqual([]);
  });

  it('makes room for tall nodes', () => {
    expect(overlaps(['a', 'b', 'c', 'd', 'e', 'f', 'g'], {}, { a: 400, b: 190, e: 300 })).toEqual([]);
  });

  it('does not move saved nodes that overlap each other', () => {
    const saved = { a: { x: 0, y: 0 }, b: { x: 10, y: 10 } };
    expect(Object.fromEntries(placeNodes(['a', 'b'], saved, () => 80, GRID))).toEqual(saved);
  });
});
