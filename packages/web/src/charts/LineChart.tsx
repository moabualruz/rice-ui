import { type Band, type ChartLabels, chartTable, checkBands, checkSeries, downsample, niceTop, summarize } from '@moabualruz/rice-ui-core/charts';
import { t } from '@moabualruz/rice-ui-tokens/tokens.stylex';
import * as stylex from '@stylexjs/stylex';

import { BandsLayer, CH, ChartFrame, type ChartSeriesInput, CW, colorOf, type LegendEntry, M, Marker, markerOf, Patterns, useChartId, useSteps } from './parts';

// LineChart draws each series as a line with a marker shape per series, an optional area (a hatched fill, so the area is not
// only a tint) and dash, threshold bands behind the plot, a direct label on each latest value, and a step by step reading:
// the plot is one tab stop, ArrowLeft and ArrowRight move between x steps, and each step is named with every series' value.
// An unknown reading (null) breaks the line and is read as "unknown", never as zero. A long series is thinned for drawing with
// the documented LTTB step; the summary and the table read the full data. The frame adds the text summary, the legend and the
// "view as table" toggle.

const ax = stylex.create({
  svg: { display: 'block', width: '100%', height: 'auto' },
  tick: { fontFamily: t.fontBody, fontSize: '11px', fill: t.fg3, fontVariantNumeric: 'tabular-nums' },
  title: { fontFamily: t.fontBody, fontSize: '11px', fontWeight: t.fwEmph, fill: t.fg2 },
  grid: { stroke: t.border, strokeWidth: 1 },
  base: { stroke: t.borderStrong, strokeWidth: 1 },
  dl: { fontFamily: t.fontBody, fontSize: '11px', fontWeight: t.fwAnnounce, fill: t.fg, fontVariantNumeric: 'tabular-nums' },
  step: { fill: 'transparent', outlineStyle: 'none', stroke: { default: 'transparent', ':focus-visible': t.focus }, strokeWidth: 2 },
});

export type LineChartProps = {
  labels: string[];
  series: ChartSeriesInput[];
  yTitle: string;
  xTitle: string;
  /** Names the chart (the figure). */
  label: string;
  /** The takeaway in words; defaults to a generated description of every series. */
  summary?: string;
  unit?: string;
  format?: (n: number) => string;
  /** Threshold bands behind the plot, from the product (the levels and their words are never rice-ui constants). */
  bands?: Band[];
  /** Draw at most this many points per series (LTTB); the table and the summary keep every point. */
  maxPoints?: number;
  words?: Partial<ChartLabels>;
};

export function LineChart({ labels, series, yTitle, xTitle, label, summary, unit = '', format = String, bands = [], maxPoints = 500, words }: LineChartProps) {
  const id = useChartId();
  checkSeries(labels, series);
  checkBands(bands);
  const n = labels.length;
  const iw = CW - M.l - M.r;
  const ih = CH - M.t - M.b;
  const all = series.flatMap((q) => q.values.filter((v): v is number => v !== null));
  const top = niceTop(Math.max(1, ...all) * 1.1);
  const y = (v: number) => M.t + ih - (v / top) * ih;
  const xOf = (i: number) => M.l + (n > 1 ? (i * iw) / (n - 1) : iw / 2);
  const kept = n > maxPoints ? [...new Set(series.flatMap((q) => downsample(q.values, maxPoints)))].sort((a, b) => a - b) : labels.map((_, i) => i);
  const steps = useSteps(kept.length);
  const every = Math.ceil(n / 6);
  const markers = kept.length <= 40;
  const lastIndex = (q: ChartSeriesInput) => {
    for (let i = n - 1; i >= 0; i--) if (q.values[i] !== null) return i;
    return -1;
  };
  const ends = series
    .map((q, k) => ({ q, k, i: lastIndex(q) }))
    .filter((e) => e.i >= 0)
    .map((e) => ({ ...e, yy: y(e.q.values[e.i] as number) }))
    .sort((a, b) => a.yy - b.yy);
  for (let i = 1; i < ends.length; i++) (ends[i] as { yy: number }).yy = Math.max((ends[i] as { yy: number }).yy, (ends[i - 1] as { yy: number }).yy + 14);
  const stepLabel = (i: number) =>
    `${labels[i]}: ${series.map((q) => `${q.name} ${q.values[i] === null ? (words?.unknown ?? 'unknown').toLowerCase() : format(q.values[i] as number)}${q.values[i] === null ? '' : unit}`).join(', ')}`;
  const text = summary ?? summarize({ title: label, labels, series, unit, format, words });
  const table = chartTable({ title: label, xTitle, labels, series, format, words });
  const legend: LegendEntry[] = [
    ...series.map((q, k) => ({ id: `s${k}`, name: q.name, color: colorOf(q, k), index: k, kind: 'line' as const })),
    ...bands.map((b, k) => ({ id: `b${b.id}`, name: b.name, color: 'var(--fg-3)', index: k, kind: 'band' as const, detail: `${format(b.from)} to ${format(b.to)}` })),
  ];
  const colors = series.map((q, k) => colorOf(q, k));

  return (
    <ChartFrame label={label} summary={text} table={table} legend={legend} idPrefix={id} words={words}>
      {/* biome-ignore lint/a11y/useSemanticElements: an svg cannot be a fieldset; the group names the plot and holds the focusable points */}
      <svg viewBox={`0 0 ${CW} ${CH}`} role="group" aria-label={`${label}, ${yTitle} by ${xTitle}`} {...stylex.props(ax.svg)}>
        <Patterns id={id} colors={colors} />
        {n === 0 ? null : <BandsLayer bands={bands} y={y} plotTop={M.t} x0={M.l} x1={CW - M.r} />}
        {[0, 0.25, 0.5, 0.75, 1].map((f) => (
          <g key={f}>
            <line x1={M.l} x2={CW - M.r} y1={y(top * f)} y2={y(top * f)} {...stylex.props(f ? ax.grid : ax.base)} />
            <text data-axis-value x={M.l - 6} y={y(top * f) + 4} textAnchor="end" {...stylex.props(ax.tick)}>
              {format(Math.round(top * f))}
            </text>
          </g>
        ))}
        <text x={M.l} y={12} {...stylex.props(ax.title)}>
          {yTitle}
        </text>
        <text x={CW - M.r} y={CH - 6} textAnchor="end" {...stylex.props(ax.title)}>
          {xTitle}
        </text>
        {labels.map((l, i) =>
          i % every === 0 || i === n - 1 ? (
            // biome-ignore lint/suspicious/noArrayIndexKey: x steps are positional and labels may repeat
            <text key={i} x={xOf(i)} y={CH - M.b + 16} textAnchor="middle" {...stylex.props(ax.tick)}>
              {l}
            </text>
          ) : null,
        )}
        {series.map((q, k) => {
          const color = colorOf(q, k);
          const pts = kept.filter((i) => q.values[i] !== null);
          // A run of unknown readings (null) is a gap: the line starts again after it.
          const runs: number[][] = [];
          let prev = -2;
          for (const i of pts) {
            const gap = kept.indexOf(i) - kept.indexOf(prev) !== 1 || prev === -2;
            if (gap) runs.push([]);
            (runs[runs.length - 1] as number[]).push(i);
            prev = i;
          }
          const at = (i: number) => `${xOf(i).toFixed(1)} ${y(q.values[i] as number).toFixed(1)}`;
          const d = runs.map((r) => r.map((i, j) => `${j === 0 ? 'M' : 'L'}${at(i)}`).join('')).join('');
          // The area closes down to zero inside each run, never across a gap.
          const area = q.area
            ? runs
                .filter((r) => r.length > 1)
                .map(
                  (r) =>
                    `${r.map((i, j) => `${j === 0 ? 'M' : 'L'}${at(i)}`).join('')}L${xOf(r[r.length - 1] as number).toFixed(1)} ${y(0).toFixed(1)}L${xOf(r[0] as number).toFixed(1)} ${y(0).toFixed(1)}Z`,
                )
                .join('')
            : '';
          return (
            <g key={q.name}>
              {area ? <path data-plot-data d={area} style={{ fill: k === 0 ? color : `url(#${id}-p${k})`, opacity: k === 0 ? 0.16 : 1 }} /> : null}
              <path data-plot-data d={d} style={{ fill: 'none', stroke: color, strokeWidth: 2, strokeLinejoin: 'round', strokeDasharray: q.dash ? '5 4' : undefined }} />
              {markers ? pts.map((i) => <Marker key={i} shape={markerOf(k)} x={xOf(i)} y={y(q.values[i] as number)} color={color} />) : null}
            </g>
          );
        })}
        {!markers
          ? ends.map(({ q, k, i }) => <Marker key={q.name} shape={markerOf(k)} x={xOf(i)} y={y(q.values[i] as number)} color={colorOf(q, k)} />)
          : ends.map(({ q, k, i }) => (i === n - 1 ? null : <Marker key={q.name} shape={markerOf(k)} x={xOf(i)} y={y(q.values[i] as number)} color={colorOf(q, k)} />))}
        {ends.map(({ q, i, yy }) => (
          <text key={q.name} x={CW - M.r + 10} y={yy + 4} {...stylex.props(ax.dl)}>
            <tspan data-dynamic-value>{format(q.values[i] as number)}</tspan> <tspan {...stylex.props(ax.tick)}>{q.name}</tspan>
          </text>
        ))}
        {kept.map((i, pos) => {
          // The end steps mirror their inner half so the first and the last are as wide as the others (a pointer target of 24 px).
          const inner = pos === 0 ? null : (xOf(kept[pos - 1] as number) + xOf(i)) / 2;
          const outer = pos === kept.length - 1 ? null : (xOf(i) + xOf(kept[pos + 1] as number)) / 2;
          const left = inner === null && outer === null ? M.l : (inner ?? Math.max(0, xOf(i) - ((outer ?? xOf(i)) - xOf(i))));
          const right = inner === null && outer === null ? CW - M.r : (outer ?? Math.min(CW, xOf(i) + (xOf(i) - (inner ?? xOf(i)))));
          return (
            // biome-ignore lint/a11y/noInteractiveElementToNoninteractiveRole: each focusable step is an image with a spoken value (roving tabindex)
            <rect
              key={i}
              ref={(el) => {
                steps.refs.current[pos] = el;
              }}
              role="img"
              aria-label={stepLabel(i)}
              tabIndex={steps.active === pos ? 0 : -1}
              x={left}
              y={M.t}
              width={Math.max(1, right - left)}
              height={ih}
              onFocus={() => steps.setActive(pos)}
              onKeyDown={(e) => steps.onKeyDown(e, pos)}
              data-target-equivalent="view-as-table"
              {...stylex.props(ax.step)}
            >
              <title>{stepLabel(i)}</title>
            </rect>
          );
        })}
      </svg>
    </ChartFrame>
  );
}
