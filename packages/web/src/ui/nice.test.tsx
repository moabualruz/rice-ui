import { expect, test } from 'vitest';

import { nice } from './charts';

test('nice rounds an axis top to 1, 2 or 5 times a power of ten, never under 4', () => {
  expect(nice(0)).toBe(4);
  expect(nice(3)).toBe(5);
  expect(nice(7)).toBe(10);
  expect(nice(13)).toBe(20);
  expect(nice(41)).toBe(50);
  expect(nice(120)).toBe(200);
});
