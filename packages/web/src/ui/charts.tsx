import { t } from '@moabualruz/rice-ui-tokens/tokens.stylex';
import * as stylex from '@stylexjs/stylex';

// Chart marks ported from the unified mocks' inline SVG (gaugeSVG, sparkSVG, .meters, .bar): every
// colour a token, so a theme switch recolours them live, and every mark carries its number in text or
// an accessible name, so the shape is never the only cue.
const s = stylex.create({
  gv: { fontFamily: t.fontBody, fontWeight: t.fwAnnounce, fill: t.fg, fontVariantNumeric: 'tabular-nums' },
  gl: { fontFamily: t.fontBody, fontWeight: t.fwEmph, fill: t.fg3, letterSpacing: t.trackCaps, textTransform: 'uppercase' },
  track: { fill: 'none', stroke: t.surfaceSunk, strokeWidth: 8, strokeLinecap: 'round' },
  arc: { fill: 'none', stroke: 'currentColor', strokeWidth: 8, strokeLinecap: 'round' },
  thr: { stroke: t.danger, strokeWidth: 1, strokeDasharray: '3 3' },
  ok: { color: t.success, backgroundColor: t.success },
  warn: { color: t.warn, backgroundColor: t.warn },
  bad: { color: t.danger, backgroundColor: t.danger },
  svgOk: { color: t.success },
  svgWarn: { color: t.warn },
  svgBad: { color: t.danger },
  bar: {
    display: 'block',
    height: '6px',
    borderRadius: t.rPill,
    backgroundColor: t.surfaceSunk,
    boxShadow: `inset 0 0 0 1px ${t.border}`,
    overflow: 'hidden',
    minWidth: '40px',
  },
  fill: { display: 'block', height: '100%', borderRadius: t.rPill },
  cat1: { backgroundColor: t.cat1 },
  // Shrinks, never overflows, when a phone-width tile's delta leaves it less than its 80px.
  spark: { display: 'block', overflow: 'visible', flexShrink: 1, minWidth: 0 },
  sparkLine: { fill: 'none', stroke: t.cat1, strokeWidth: 1.5, strokeLinejoin: 'round', strokeLinecap: 'round' },
  sparkDot: { fill: t.cat1, stroke: t.bg, strokeWidth: 1.5 },
});

// level buckets a percent into ok, warn or bad at the thresholds a chart is given. The defaults (amber at
// 70, red at 85) are the design's utilisation chart; a product passes its own for other metrics.
export type Level = 'ok' | 'warn' | 'bad';
export type Thresholds = { warn: number; bad: number };
export const DEFAULT_THRESHOLDS: Thresholds = { warn: 70, bad: 85 };
export const level = (v: number, th: Thresholds = DEFAULT_THRESHOLDS): Level => (v >= th.bad ? 'bad' : v >= th.warn ? 'warn' : 'ok');
// The words a chart's accessible name uses for each level; a product passes its own (and translations).
export type LevelWords = Record<Level, string>;
export const DEFAULT_LEVEL_WORDS: LevelWords = { ok: 'Healthy', warn: 'Watch', bad: 'At limit' };

// Gauge is the design's arc gauge: a 240 degree track, the value arc coloured by level, threshold ticks
// at the warn and bad thresholds, the value and its label in the middle.
// A null value draws the empty track and a dash: the metric is not reported.
export function Gauge({
  value,
  label,
  size = 84,
  thresholds = DEFAULT_THRESHOLDS,
  words = DEFAULT_LEVEL_WORDS,
}: {
  value: number | null;
  label: string;
  size?: number;
  thresholds?: Thresholds;
  words?: LevelWords;
}) {
  const r = size * 0.4;
  const c = size / 2;
  const a0 = -120;
  const a1 = 120;
  const pt = (a: number, rr = r) => {
    const q = ((a - 90) * Math.PI) / 180;
    return [c + rr * Math.cos(q), c + rr * Math.sin(q)];
  };
  const arc = (from: number, to: number) => {
    const [x0, y0] = pt(from);
    const [x1, y1] = pt(to);
    return `M${x0.toFixed(1)} ${y0.toFixed(1)}A${r} ${r} 0 ${to - from > 180 ? 1 : 0} 1 ${x1.toFixed(1)} ${y1.toFixed(1)}`;
  };
  const v = value === null ? 0 : Math.max(0, Math.min(100, Math.round(value)));
  const lv = level(v, thresholds);
  return (
    <svg
      width={size}
      height={size * 0.9}
      viewBox={`0 0 ${size} ${size * 0.9}`}
      role="img"
      aria-label={value === null ? `${label} not reported` : `${label} ${v} percent, ${words[lv]}`}
    >
      <path d={arc(a0, a1)} {...stylex.props(s.track)} />
      {v > 0 && <path data-plot-data d={arc(a0, a0 + ((a1 - a0) * v) / 100)} {...stylex.props(s.arc, lv === 'ok' ? s.svgOk : lv === 'warn' ? s.svgWarn : s.svgBad)} />}
      {[thresholds.warn, thresholds.bad].map((th) => {
        const a = a0 + ((a1 - a0) * th) / 100;
        const [x1, y1] = pt(a, r - 6);
        const [x2, y2] = pt(a, r + 6);
        return <line key={th} x1={x1.toFixed(1)} y1={y1.toFixed(1)} x2={x2.toFixed(1)} y2={y2.toFixed(1)} {...stylex.props(s.thr)} />;
      })}
      {/* The value and label scale with the gauge, so neither crosses the arc at small sizes. */}
      <text x={c} y={c + size * 0.06} textAnchor="middle" fontSize={Math.round(size / 4.3)} {...stylex.props(s.gv)}>
        {value === null ? '-' : <tspan data-dynamic-value>{`${v}%`}</tspan>}
      </text>
      <text x={c} y={c + size * 0.24} textAnchor="middle" fontSize={Math.max(9, Math.round(size / 8.5))} {...stylex.props(s.gl)}>
        {label}
      </text>
    </svg>
  );
}

// Meter is .bar: a pill track filled to value percent, by level unless a flat colour is asked for.
export function Meter({ value, label, flat, thresholds = DEFAULT_THRESHOLDS }: { value: number; label: string; flat?: boolean; thresholds?: Thresholds }) {
  const v = Math.max(0, Math.min(100, value));
  const lv = level(v, thresholds);
  return (
    <span {...stylex.props(s.bar)} role="img" aria-label={label}>
      <i data-plot-data {...stylex.props(s.fill, flat ? s.cat1 : s[lv])} style={{ width: `${v}%` }} />
    </span>
  );
}

// ---------- Line and bar charts (dashboards.html lineChart, barChart) ----------
// One 560x230 frame: margins for the y ticks on the left and direct labels on the right; every chart
// has a y axis title, an x axis title, gridlines at quarters, and a hover <title> per x step.
// nice rounds an axis top up to 1, 2 or 5 times a power of ten, and to at least 4, so the quarter
// gridlines of a small count land on distinct whole numbers. The headless twin is niceTop in
// @moabualruz/rice-ui-core/charts.
export const nice = (m: number) => {
  const p = 10 ** Math.floor(Math.log10(m || 1));
  const f = m / p;
  return Math.max(4, (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p);
};

export type Series = { name: string; values: number[]; color: string; area?: boolean; dash?: boolean };

// Spark is the tiles' sparkline: the series as a line with a dot on the latest value.
export function Spark({ values, width = 80, height = 24 }: { values: number[]; width?: number; height?: number }) {
  if (values.length < 2) return null;
  const mx = Math.max(...values);
  const mn = Math.min(...values);
  const xOf = (i: number) => (i * width) / (values.length - 1);
  const yOf = (v: number) => height - 2 - ((v - mn) / (mx - mn || 1)) * (height - 4);
  const d = values.map((v, i) => `${i ? 'L' : 'M'}${xOf(i).toFixed(1)} ${yOf(v).toFixed(1)}`).join('');
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true" {...stylex.props(s.spark)}>
      <path d={d} {...stylex.props(s.sparkLine)} />
      <circle cx={xOf(values.length - 1)} cy={yOf(values[values.length - 1])} r={2.6} {...stylex.props(s.sparkDot)} />
    </svg>
  );
}
