import { expect, test } from 'vitest';
import { ChartError, countRows } from './chartsEntry.js';

test('the largest count sets the scale, not the sum; ties and repeated labels retain order', () => {
  const rows = [2, 8, 0, 8].map((count) => ({ label: 'A', count }));
  const result = countRows({ rows });
  expect(result.map((r) => r.width)).toEqual(['25%', '100%', '0%', '100%']);
  expect(result.map((r) => r.text)).toEqual(['A: 2', 'A: 8', 'A: 0', 'A: 8']);
  expect(rows.map((r) => r.count)).toEqual([2, 8, 0, 8]);
});

test('the locale writes the whole count; an unusable locale tag still shows it', () => {
  const rows = [{ label: 'A', count: 1234567 }];
  expect(countRows({ rows })[0].value).toBe('1,234,567');
  expect(countRows({ rows }, 'de')[0].value).toBe('1.234.567');
  expect(countRows({ rows }, 'ar-EG')[0].text).toBe('A: ١٬٢٣٤٬٥٦٧');
  expect(countRows({ rows }, 'not a tag')[0].value).toBe('1234567');
});

test('empty and all-zero inputs do not invent counts', () => {
  expect(countRows({ rows: [] })).toEqual([]);
  expect(countRows({ rows: [{ label: 'A', count: 0 }] })).toEqual([{ label: 'A', value: '0', text: 'A: 0', width: '0%' }]);
});

test.each([-1, 0.5, Number.NaN, Number.POSITIVE_INFINITY, Number.MAX_SAFE_INTEGER + 1])('rejects invalid count %s', (count) => {
  expect(() => countRows({ rows: [{ label: 'A', count }] })).toThrow(ChartError);
});
