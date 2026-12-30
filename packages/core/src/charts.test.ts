import { describe, expect, test } from 'vitest';

import { type Band, bandsAt, chartTable, checkBands, checkSeries, downsample, histogram, lineRuns, lineScale, niceTop, stackTotals, statsOf, summarize } from './charts';

const labels = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];

describe('checkSeries and stats', () => {
  test('a series must match the labels and hold finite numbers or null', () => {
    expect(() => checkSeries(labels, [{ name: 'a', values: [1, 2, 3, 4, 5] }])).not.toThrow();
    expect(() => checkSeries(labels, [{ name: 'a', values: [1, null, 3, 4, 5] }])).not.toThrow();
    expect(() => checkSeries(labels, [{ name: 'a', values: [1, 2] }])).toThrow(/2 values for 5 labels/);
    expect(() => checkSeries(labels, [{ name: 'a', values: [1, Number.NaN, 3, 4, 5] }])).toThrow(/finite/);
    try {
      checkSeries(labels, [{ name: 'a', values: [] }]);
    } catch (e) {
      expect((e as { code: string }).code).toBe('invalid-chart-data');
    }
  });

  test('stats skip unknown readings and name where the extremes are', () => {
    expect(statsOf({ name: 's', values: [4, null, 9, 3, 7] })).toEqual({ name: 's', observed: 4, unknown: 1, min: 3, max: 9, minAt: 3, maxAt: 2, first: 4, last: 7 });
    expect(statsOf({ name: 'n', values: [null, null] })).toMatchObject({ observed: 0, unknown: 2, min: null, last: null });
    expect(statsOf({ name: 'e', values: [] })).toMatchObject({ observed: 0, unknown: 0 });
  });
});

describe('summary and table', () => {
  test('the summary says the shape of each series in words', () => {
    const text = summarize({ title: 'Build time', labels, series: [{ name: 'Build', values: [9, 7, 6, 4, 3] }], unit: ' min' });
    expect(text).toBe('Build time: 1 series, 5 points. Build went from 9 min to 3 min, lowest 3 min, highest 9 min at Mon.');
  });

  test('unknown readings are counted, an all unknown series says only that, and the format and words are replaceable', () => {
    const text = summarize({
      title: 'Latency',
      labels,
      series: [
        { name: 'p50', values: [1, null, 3, null, 5] },
        { name: 'p99', values: [null, null, null, null, null] },
      ],
      format: (n) => n.toFixed(1),
    });
    expect(text).toContain('2 series, 5 points.');
    expect(text).toContain('p50 went from 1.0 to 5.0, lowest 1.0, highest 5.0 at Fri.');
    expect(text).toContain('p50 has 2 unknown readings.');
    expect(text).toContain('p99 has 5 unknown readings.');
    expect(summarize({ title: 'X', labels, series: [{ name: 'a', values: [null, 1, 1, 1, 1] }], words: { unknownNote: (n, c) => `${n}: ${c} fehlt` } })).toContain('a: 1 fehlt');
    expect(summarize({ title: 'Empty', labels: [], series: [] })).toBe('Empty: No data.');
  });

  test('the table has a row per step and a column per series with Unknown for null, and a caption', () => {
    const table = chartTable({
      title: 'Build',
      xTitle: 'Day',
      labels: ['Mon', 'Tue'],
      series: [
        { name: 'a', values: [1, null] },
        { name: 'b', values: [2.5, 3] },
      ],
      format: (n) => `${n}`,
    });
    expect(table).toEqual({
      caption: 'Build, data table',
      columns: ['Day', 'a', 'b'],
      rows: [
        ['Mon', '1', '2.5'],
        ['Tue', 'Unknown', '3'],
      ],
    });
  });
});

describe('stacking, scales and bands', () => {
  test('stack totals add known values and count the unknown ones apart', () => {
    expect(
      stackTotals(
        ['a', 'b', 'c'],
        [
          { name: 'x', values: [1, 2, null] },
          { name: 'y', values: [3, null, null] },
        ],
      ),
    ).toEqual({ totals: [4, 2, 0], unknown: [0, 1, 2] });
  });

  test.each([
    [0, 4],
    [1, 4],
    [4.2, 5],
    [11, 20],
    [47, 50],
    [51, 100],
    [0.3, 4],
  ])('niceTop(%s) is %s', (m, want) => {
    expect(niceTop(m)).toBe(want);
  });

  test('lineScale: a negative reading adds a nice bottom, and an end tick too close to zero is dropped', () => {
    expect(lineScale([9, 7, 3], 2)).toEqual({ bottom: 0, top: 10, ticks: [0, 5, 10] });
    expect(lineScale([4, -6, 2], 4)).toEqual({ bottom: -10, top: 5, ticks: [-10, 0, 5] });
    expect(lineScale([1000, -1], 2)).toEqual({ bottom: -4, top: 2000, ticks: [0, 2000] });
    expect(lineScale([-1000, 1], 2)).toEqual({ bottom: -2000, top: 4, ticks: [-2000, 0] });
    expect(lineScale([], 2)).toEqual({ bottom: 0, top: 4, ticks: [0, 2, 4] });
  });

  test('bands are data, a value falls in the bands that contain it (upper edge excluded), and a reversed band is refused', () => {
    const bands: Band[] = [
      { id: 'ok', name: 'Healthy', from: 0, to: 70 },
      { id: 'warn', name: 'Watch', from: 70, to: 85, tone: 'warn' },
      { id: 'bad', name: 'At limit', from: 85, to: 101, tone: 'danger' },
    ];
    expect(bandsAt(70, bands).map((b) => b.id)).toEqual(['warn']);
    expect(bandsAt(69.9, bands).map((b) => b.id)).toEqual(['ok']);
    expect(bandsAt(500, bands)).toEqual([]);
    expect(() => checkBands(bands)).not.toThrow();
    expect(() => checkBands([{ id: 'x', name: 'Bad', from: 5, to: 5 }])).toThrow(/from below to/);
    expect(() => checkBands([{ id: 'x', name: 'Bad', from: Number.NaN, to: 5 }])).toThrow();
  });
});

describe('histogram', () => {
  test('values are binned by Sturges, the last bin includes its upper edge, nulls are counted apart', () => {
    const h = histogram([1, 2, 2, 3, 3, 3, 4, 4, 5, 10, null]);
    expect(h.unknown).toBe(1);
    expect(h.bins).toHaveLength(Math.ceil(Math.log2(10)) + 1);
    expect(h.bins.reduce((n, b) => n + b.count, 0)).toBe(10);
    expect(h.bins[0]?.from).toBe(1);
    expect(h.bins.at(-1)?.to).toBeCloseTo(10);
    expect(h.bins.at(-1)?.count).toBeGreaterThanOrEqual(1);
  });

  test('equal bounds keep an explicit endpoint', () => {
    for (const range of [{ max: 0 }, { min: 0, max: 0 }]) {
      const h = histogram([0, 0.5], { bins: 4, ...range });
      expect(h.outside).toBe(1);
      expect(h.bins).toEqual([{ from: 0, to: 0, count: 1 }]);
    }
    expect(histogram([-1, 0], { min: 0, bins: 1 }).bins).toEqual([{ from: 0, to: 0, count: 1 }]);
  });

  test('a given range counts what falls outside instead of dropping it, one value gets one bin, and no data is no bins', () => {
    const h = histogram([-5, 0, 1, 2, 3, 99], { bins: 3, min: 0, max: 3 });
    expect(h.outside).toBe(2);
    expect(h.bins.map((b) => b.count)).toEqual([1, 1, 2]);
    expect(histogram([7, 7, 7]).bins.reduce((n, b) => n + b.count, 0)).toBe(3);
    expect(histogram([null, null])).toEqual({ bins: [], outside: 0, unknown: 2 });
    expect(histogram([1, 2], { bins: 0 }).bins).toHaveLength(1);
  });
});

describe('lineRuns', () => {
  test('each series keeps its own points, however many series there are', () => {
    const n = 5000;
    for (const shift of [0, 7, 13]) {
      const v = Array.from({ length: n }, (_, i) => Math.sin((i + shift) / 3) * 50);
      expect(lineRuns(v, 300).flat()).toEqual(downsample(v, 300));
    }
  });

  test('an unknown reading ends a run', () => {
    expect(lineRuns([1, 2, null, 4, null, null, 7], 10)).toEqual([[0, 1], [3], [6]]);
    expect(lineRuns([null, null], 10)).toEqual([]);
  });
});

describe('downsample', () => {
  const wave = (n: number) => Array.from({ length: n }, (_, i) => Math.sin(i / 40) * 50 + (i === 777 ? 400 : 0) + (i === 1234 ? -400 : 0));

  test('a short series is kept whole and a target below three keeps everything', () => {
    expect(downsample([1, 2, 3, 4], 10)).toEqual([0, 1, 2, 3]);
    expect(downsample([1, 2, 3, 4, 5, 6], 2)).toEqual([0, 1, 2, 3, 4, 5]);
  });

  test('10,000 points become at most the target, ordered, with the first and last and the single peak and trough kept', () => {
    const v = wave(10_000);
    const kept = downsample(v, 500);
    expect(kept.length).toBeLessThanOrEqual(500);
    expect(kept.length).toBeGreaterThan(300);
    expect(kept[0]).toBe(0);
    expect(kept.at(-1)).toBe(9999);
    expect([...kept].sort((a, b) => a - b)).toEqual(kept);
    expect(kept).toContain(777);
    expect(kept).toContain(1234);
    expect(new Set(kept).size).toBe(kept.length);
  });

  test('a run of unknown readings keeps the point where the gap starts and never picks a null as a peak', () => {
    const v: (number | null)[] = Array.from({ length: 200 }, (_, i) => (i >= 100 && i < 140 ? null : i % 7));
    const kept = downsample(v, 30);
    expect(kept).toContain(100);
    for (const i of kept) if (i !== 100) expect(v[i]).not.toBeNull();
  });

  test('a series of only unknown readings still returns ordered indices', () => {
    const kept = downsample(
      Array.from({ length: 100 }, () => null),
      10,
    );
    expect(kept[0]).toBe(0);
    expect(kept.at(-1)).toBe(99);
  });
});
