import type { Point } from './interaction.js';

export const NODE_WIDTH = 220;
const COLUMNS = 3;
const COLUMN_STEP = 280;
const GAP = 16;

type Grid = { origin: number; rowStep: number };

/** Where each node lies: its saved position, or the first cell of a grid, from its own cell on, that covers no other node. */
export function placeNodes(ids: readonly string[], saved: Readonly<Record<string, Point>>, heightOf: (id: string) => number, { origin, rowStep }: Grid) {
  const placed = new Map<string, Point>();
  const boxes: (Point & { height: number })[] = [];
  const put = (id: string, { x, y }: Point) => {
    placed.set(id, { x, y });
    boxes.push({ x, y, height: heightOf(id) });
  };
  for (const id of ids) {
    const position = saved[id];
    if (position) put(id, position);
  }
  ids.forEach((id, index) => {
    if (placed.has(id)) return;
    const height = heightOf(id);
    const covers = ({ x, y }: Point) =>
      boxes.some((box) => x < box.x + NODE_WIDTH + GAP && box.x < x + NODE_WIDTH + GAP && y < box.y + box.height + GAP && box.y < y + height + GAP);
    let cell = index;
    let point: Point;
    do {
      point = { x: origin + (cell % COLUMNS) * COLUMN_STEP, y: origin + Math.floor(cell / COLUMNS) * rowStep };
      cell += 1;
    } while (covers(point));
    put(id, point);
  });
  return placed;
}
