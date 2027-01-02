// The chart model (ticket rice-ui-v1/20), headless: what a chart says in words, how it becomes a table, how a long series is
// thinned for drawing, how values are binned for a histogram and how stacked totals and threshold bands are computed. The
// web and native charts both read it, so the summary a screen reader hears and the table it can reach are the same text on
// every client, and a chart never invents a number the source did not report.
//
// A value is a number or null. null is an unobserved reading (a source that did not answer): it is drawn as a gap, listed as
// "unknown" in the table and the summary, never as zero (doc 50; CB-22, CB-17). Words are English defaults a product replaces
// through `labels`; thresholds and level words stay the product's (Observe's fleet thresholds are not constants here).
//
// Error codes are lowercase kebab-case (T14): invalid-chart-data.

import type { CountRowsProps } from './contracts/CountRows.contract.js';

export type ChartValue = number | null;

export type ChartSeries = {
  name: string;
  values: readonly ChartValue[];
  /** A product color name or CSS value; the drawing maps series to tokens, the model only carries it. */
  color?: string;
};

/** A series as the web and native charts draw it: the model series and its drawing options. */
export type ChartSeriesInput = ChartSeries & {
  /** A color (a token reference such as var(--cat-1) on web, a theme value on native); defaults to the categorical token of its position. */
  color?: string;
  /** Fills the area under the line (LineChart). */
  area?: boolean;
  /** Draws the line dashed (LineChart). */
  dash?: boolean;
};

export type ChartErrorCode = 'invalid-chart-data';
export class ChartError extends Error {
  readonly code: ChartErrorCode;
  constructor(message: string) {
    super(message);
    this.name = 'ChartError';
    this.code = 'invalid-chart-data';
  }
}

/** checkSeries refuses a series whose length differs from the labels, or a value that is not finite; null is allowed. */
export function checkSeries(labels: readonly string[], series: readonly ChartSeries[]): void {
  for (const s of series) {
    if (s.values.length !== labels.length) throw new ChartError(`Series "${s.name}" has ${s.values.length} values for ${labels.length} labels.`);
    for (const v of s.values) if (v !== null && !Number.isFinite(v)) throw new ChartError(`Series "${s.name}" has a value that is not a finite number or null.`);
  }
}

const known = (values: readonly ChartValue[]): number[] => values.filter((v): v is number => v !== null);

export type SeriesStats = {
  name: string;
  observed: number;
  unknown: number;
  min: number | null;
  max: number | null;
  maxAt: number | null;
  minAt: number | null;
  first: number | null;
  last: number | null;
};

export function statsOf(series: ChartSeries): SeriesStats {
  const vals = known(series.values);
  if (vals.length === 0) return { name: series.name, observed: 0, unknown: series.values.length, min: null, max: null, maxAt: null, minAt: null, first: null, last: null };
  const min = Math.min(...vals);
  const max = Math.max(...vals);
  return {
    name: series.name,
    observed: vals.length,
    unknown: series.values.length - vals.length,
    min,
    max,
    minAt: series.values.indexOf(min),
    maxAt: series.values.indexOf(max),
    first: vals[0] ?? null,
    last: vals[vals.length - 1] ?? null,
  };
}

// ---- words ----

export type ChartLabels = {
  /** "Build time" over 5 points: the opening of the summary. */
  overview: (title: string, series: number, points: number) => string;
  /** One sentence per series. */
  series: (s: { name: string; first: string; last: string; min: string; max: string; maxLabel: string; unit: string }) => string;
  unknownNote: (name: string, count: number) => string;
  noData: string;
  unknown: string;
  /** The legend and table caption words. */
  viewTable: string;
  viewChart: string;
  tableCaption: (title: string) => string;
  total: string;
  histogramBin: (from: string, to: string) => string;
  band: (name: string, from: string, to: string) => string;
  /** The series name and y axis title of a chart given as bare values (the deprecated single-series LineChart). */
  value: string;
  /** The x axis title and first table column of a chart given as bare values. */
  step: string;
};

export const defaultChartLabels: ChartLabels = {
  overview: (title, series, points) => `${title}: ${series === 1 ? '1 series' : `${series} series`}, ${points === 1 ? '1 point' : `${points} points`}.`,
  series: ({ name, first, last, min, max, maxLabel, unit }) => `${name} went from ${first}${unit} to ${last}${unit}, lowest ${min}${unit}, highest ${max}${unit} at ${maxLabel}.`,
  unknownNote: (name, count) => `${name} has ${count === 1 ? '1 unknown reading' : `${count} unknown readings`}.`,
  noData: 'No data.',
  unknown: 'Unknown',
  viewTable: 'View as table',
  viewChart: 'View as chart',
  tableCaption: (title) => `${title}, data table`,
  total: 'Total',
  histogramBin: (from, to) => `${from} to ${to}`,
  band: (name, from, to) => `${name}: ${from} to ${to}`,
  value: 'Value',
  step: 'Step',
};

export type SummaryInput = {
  title: string;
  labels: readonly string[];
  series: readonly ChartSeries[];
  unit?: string;
  format?: (n: number) => string;
  words?: Partial<ChartLabels>;
};

/**
 * summarize writes what the chart shows as plain sentences: how many series and points, and for each series where it started,
 * where it ended, its lowest and highest values and where the highest was, and how many readings were unknown. A product that
 * has its own takeaway passes it as the chart's summary instead; this is the honest default.
 */
export function summarize({ title, labels, series, unit = '', format = String, words }: SummaryInput): string {
  const l = { ...defaultChartLabels, ...words };
  if (series.length === 0 || labels.length === 0) return `${title}: ${l.noData}`;
  const parts = [l.overview(title, series.length, labels.length)];
  for (const s of series) {
    const st = statsOf(s);
    if (st.observed === 0) {
      parts.push(l.unknownNote(s.name, st.unknown));
      continue;
    }
    parts.push(
      l.series({
        name: s.name,
        first: format(st.first as number),
        last: format(st.last as number),
        min: format(st.min as number),
        max: format(st.max as number),
        maxLabel: labels[st.maxAt as number] ?? '',
        unit,
      }),
    );
    if (st.unknown > 0) parts.push(l.unknownNote(s.name, st.unknown));
  }
  return parts.join(' ');
}

export type ChartTable = { caption: string; columns: string[]; rows: string[][] };

/** chartTable is the table alternative: one row per x step, one column per series, "Unknown" for a null reading. */
export function chartTable({
  title,
  xTitle,
  labels,
  series,
  format = String,
  words,
}: {
  title: string;
  xTitle: string;
  labels: readonly string[];
  series: readonly ChartSeries[];
  format?: (n: number) => string;
  words?: Partial<ChartLabels>;
}): ChartTable {
  const l = { ...defaultChartLabels, ...words };
  return {
    caption: l.tableCaption(title),
    columns: [xTitle, ...series.map((s) => s.name)],
    rows: labels.map((label, i) => [label, ...series.map((s) => (s.values[i] === null || s.values[i] === undefined ? l.unknown : format(s.values[i] as number)))]),
  };
}

// ---- stacking, scales, bands ----

/** Totals per x step for stacked bars; an unknown reading adds nothing and is reported in `unknown`. */
export function stackTotals(labels: readonly string[], series: readonly ChartSeries[]): { totals: number[]; unknown: number[] } {
  const totals = labels.map(() => 0);
  const unknown = labels.map(() => 0);
  for (const s of series)
    s.values.forEach((v, i) => {
      if (v === null) unknown[i] = (unknown[i] ?? 0) + 1;
      else totals[i] = (totals[i] ?? 0) + v;
    });
  return { totals, unknown };
}

/** niceTop rounds an axis maximum up to 1, 2 or 5 times a power of ten, and to at least 4. */
export function niceTop(m: number): number {
  const p = 10 ** Math.floor(Math.log10(m || 1));
  const f = m / p;
  return Math.max(4, (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p);
}

/** divergeTops are the axis maxima of a diverging bar chart: the first series above zero, the tallest bar of all others below it. */
export function divergeTops(series: readonly ChartSeries[]): { above: number; below: number } {
  const tallest = (list: readonly ChartSeries[]) => list.reduce((m, q) => q.values.reduce<number>((n, v) => Math.max(n, v ?? 0), m), 1);
  return { above: niceTop(tallest(series.slice(0, 1)) * 1.1), below: niceTop(tallest(series.slice(1)) * 1.4) };
}

/**
 * lineScale is the value axis of a line chart: a nice top over the readings and, when a reading is negative, a nice bottom below
 * zero, so every reading is drawn inside the plot. Without a negative reading the ticks are `steps` even parts of zero to top;
 * with one they are bottom, zero and top, and an end tick too close to zero to read apart (under a tenth of the span) is dropped.
 */
export function lineScale(values: readonly number[], steps: number): { bottom: number; top: number; ticks: number[] } {
  const top = niceTop(Math.max(1, ...values) * 1.1);
  const low = Math.min(0, ...values);
  const bottom = low < 0 ? -niceTop(-low * 1.1) : 0;
  if (bottom === 0) return { bottom, top, ticks: Array.from({ length: steps + 1 }, (_, i) => (top * i) / steps) };
  const legible = (v: number) => Math.abs(v) / (top - bottom) >= 0.1;
  return { bottom, top, ticks: [bottom, 0, top].filter((v) => v === 0 || legible(v)) };
}

export type Band = { id: string; name: string; from: number; to: number; tone?: 'success' | 'warn' | 'danger' | 'info' | 'neutral' };

/** The bands a value falls in, in order; thresholds belong to the product, so bands arrive as data. */
export const bandsAt = (value: number, bands: readonly Band[]): Band[] => bands.filter((b) => value >= b.from && value < b.to);

/** checkBands refuses a band that is empty or reversed. */
export function checkBands(bands: readonly Band[]): void {
  for (const b of bands) if (!(Number.isFinite(b.from) && Number.isFinite(b.to) && b.from < b.to)) throw new ChartError(`Band "${b.name}" needs from below to.`);
}

// ---- histogram ----

export type HistogramBin = { from: number; to: number; count: number };

/**
 * histogram bins finite values into equal width bins. The bin count defaults to Sturges' rule (ceil(log2 n) + 1), edges are the
 * data range unless given, the last bin includes its upper edge, and values outside a given range are counted in `outside`
 * instead of being dropped silently. Nulls are counted in `unknown`.
 */
export function histogram(
  values: readonly ChartValue[],
  { bins, min, max }: { bins?: number; min?: number; max?: number } = {},
): { bins: HistogramBin[]; outside: number; unknown: number } {
  const vals = known(values);
  const unknown = values.length - vals.length;
  if (vals.length === 0) return { bins: [], outside: 0, unknown };
  const lo = min ?? Math.min(...vals);
  let hi = max ?? Math.max(...vals);
  if (hi === lo && min === undefined && max === undefined) hi = lo + 1;
  const count = hi === lo ? 1 : Math.max(1, Math.floor(bins ?? Math.ceil(Math.log2(vals.length)) + 1));
  const width = (hi - lo) / count;
  const out: HistogramBin[] = Array.from({ length: count }, (_, i) => ({ from: lo + i * width, to: lo + (i + 1) * width, count: 0 }));
  let outside = 0;
  for (const v of vals) {
    if (v < lo || v > hi) {
      outside += 1;
      continue;
    }
    const index = width === 0 ? 0 : Math.min(count - 1, Math.floor((v - lo) / width));
    (out[index] as HistogramBin).count += 1;
  }
  return { bins: out, outside, unknown };
}

// ---- large series ----

/**
 * lineRuns gives the points one line draws, as the indices of each unbroken run. A series longer than `max` is thinned on its
 * own (downsample), so the points another series needs never add to it. An unknown reading ends a run.
 */
export function lineRuns(values: readonly ChartValue[], max: number): number[][] {
  const runs: number[][] = [];
  let gap = true;
  for (const i of downsample(values, max)) {
    if (values[i] === null || values[i] === undefined) {
      gap = true;
      continue;
    }
    if (gap) runs.push([]);
    gap = false;
    (runs[runs.length - 1] as number[]).push(i);
  }
  return runs;
}

/**
 * downsample keeps at most `max` points of a long series for drawing, with the largest triangle three buckets method (LTTB,
 * Steinarsson 2013): the first and last points stay, and from each bucket the point that makes the largest triangle with the
 * kept point before it and the average of the next bucket stays, so peaks and troughs survive. It returns the indices kept, in
 * order. Unknown readings (null) are never chosen as a peak; a gap is kept where a run of nulls starts so it still draws.
 * The data a table or a summary reads is the full series; only the drawing is thinned.
 */
export function downsample(values: readonly ChartValue[], max: number): number[] {
  const n = values.length;
  const target = Math.floor(max);
  if (target < 3 || n <= target) return values.map((_, i) => i);
  const kept: number[] = [0];
  const bucket = (n - 2) / (target - 2);
  let a = 0;
  for (let i = 0; i < target - 2; i++) {
    const start = Math.floor(i * bucket) + 1;
    const end = Math.min(n - 1, Math.floor((i + 1) * bucket) + 1);
    const nextStart = Math.min(n - 1, Math.floor((i + 1) * bucket) + 1);
    const nextEnd = Math.min(n, Math.floor((i + 2) * bucket) + 1);
    let avgY = 0;
    let avgX = 0;
    let c = 0;
    for (let j = nextStart; j < nextEnd; j++) {
      const v = values[j];
      if (v === null || v === undefined) continue;
      avgX += j;
      avgY += v;
      c += 1;
    }
    if (c === 0) {
      avgX = n - 1;
      avgY = (known(values.slice(-1))[0] ?? 0) as number;
    } else {
      avgX /= c;
      avgY /= c;
    }
    const ay = (values[a] ?? 0) as number;
    let best = -1;
    let bestArea = -1;
    let gap = -1;
    for (let j = start; j < end; j++) {
      const v = values[j];
      if (v === null || v === undefined) {
        if (gap < 0 && values[j - 1] !== null) gap = j;
        continue;
      }
      const area = Math.abs((a - avgX) * (v - ay) - (a - j) * (avgY - ay));
      if (area > bestArea) {
        bestArea = area;
        best = j;
      }
    }
    if (gap >= 0) kept.push(gap);
    if (best >= 0) {
      kept.push(best);
      a = best;
    }
  }
  kept.push(n - 1);
  return [...new Set(kept)].sort((x, y) => x - y);
}

function countFormat(locale: string): (count: number) => string {
  try {
    return new Intl.NumberFormat(locale).format;
  } catch {
    return String;
  }
}

/** Compare magnitudes against the largest observed count, never a share of the sum. `value` is the whole count in the locale. */
export function countRows({ rows }: CountRowsProps, locale = 'en') {
  const format = countFormat(locale);
  let maximum = 0;
  for (const { count } of rows) {
    if (!Number.isSafeInteger(count) || count < 0) throw new ChartError('a count row needs a nonnegative whole number; leave out a count that is unknown');
    maximum = Math.max(maximum, count);
  }
  return rows.map(({ label, count }) => {
    const value = format(count);
    const width = `${maximum === 0 ? 0 : (count / maximum) * 100}%` as const;
    return { label, value, text: `${label}: ${value}`, width };
  });
}
