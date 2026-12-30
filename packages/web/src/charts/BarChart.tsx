import { chartTable, checkBands, checkSeries, divergeTops, niceTop, stackTotals, summarize } from '@moabualruz/rice-ui-core/charts';
import type { BarChartProps } from '@moabualruz/rice-ui-core/contracts';
import { t } from '@moabualruz/rice-ui-tokens/tokens.stylex';
import * as stylex from '@stylexjs/stylex';

import { BandsLayer, CH, ChartFrame, CW, colorOf, fillOf, type LegendEntry, M, Patterns, patternOf, useChartId, useSteps } from './parts';

// BarChart draws grouped bars (side by side), stacked bars, or diverging bars (the first series above zero, the second
// below). Series are told apart by a fill pattern as well as a color (solid, stripes, dots, cross), the legend carries the
// same swatches, an unknown reading (null) is a hatched "?" at the baseline and "unknown" in the reading, never a zero bar,
// and the step by step reading, the summary, the table toggle and the bands work as in LineChart.

const ax = stylex.create({
  svg: { display: 'block', width: '100%', height: 'auto' },
  tick: { fontFamily: t.fontBody, fontSize: '11px', fill: t.fg3, fontVariantNumeric: 'tabular-nums' },
  title: { fontFamily: t.fontBody, fontSize: '11px', fontWeight: t.fwEmph, fill: t.fg2 },
  grid: { stroke: t.border, strokeWidth: 1 },
  base: { stroke: t.borderStrong, strokeWidth: 1 },
  step: { fill: 'transparent', outlineStyle: 'none', stroke: { default: 'transparent', ':focus-visible': t.focus }, strokeWidth: 2 },
  unknown: { fontFamily: t.fontBody, fontSize: '11px', fontWeight: t.fwAnnounce, fill: t.unknownFg },
});

// BarChart takes the shared contract from @moabualruz/rice-ui-core/contracts (docs/STANDARD.md). The native only width and
// height are ignored: the svg sizes by its container.
export type { BarChartProps } from '@moabualruz/rice-ui-core/contracts';

export function BarChart({ labels, series, yTitle, xTitle, label, mode = 'group', summary, unit = '', format = String, bands = [], words }: BarChartProps) {
  const id = useChartId();
  checkSeries(labels, series);
  checkBands(bands);
  const n = Math.max(1, labels.length);
  const iw = CW - M.l - M.r;
  const ih = CH - M.t - M.b;
  const bw = iw / n;
  const gap = Math.max(4, bw * 0.3);
  const inner = bw - gap;
  const steps = useSteps(labels.length);
  const num = (v: number | null | undefined) => (typeof v === 'number' ? v : 0);
  let y: (v: number) => number;
  let z: number;
  let tops: number[];
  if (mode === 'diverge') {
    const { above: pm, below: nm } = divergeTops(series);
    const sc = ih / (pm + nm);
    z = M.t + pm * sc;
    y = (v) => z - v * sc;
    tops = [pm, pm / 2, -nm];
  } else {
    const { totals } = stackTotals(labels, series);
    const per = labels.map((_, i) => (mode === 'stack' ? (totals[i] ?? 0) : Math.max(0, ...series.map((q) => num(q.values[i])))));
    const top = niceTop(Math.max(1, ...per) * 1.1);
    y = (v) => M.t + ih - (v / top) * ih;
    z = y(0);
    tops = [0, 0.25, 0.5, 0.75, 1].map((f) => top * f);
  }
  const stepLabel = (i: number) =>
    `${labels[i]}: ${series.map((q) => `${q.name} ${q.values[i] === null ? (words?.unknown ?? 'unknown').toLowerCase() : `${format(q.values[i] as number)}${unit}`}`).join(', ')}`;
  const text = summary ?? summarize({ title: label, labels, series, unit, format, words });
  const table = chartTable({ title: label, xTitle, labels, series, format, words });
  const colors = series.map((q, k) => colorOf(q, k));
  const legend: LegendEntry[] = [
    ...series.map((q, k) => ({ id: `s${k}`, name: q.name, color: colors[k] as string, index: k, kind: 'bar' as const })),
    ...bands.map((b, k) => ({ id: `b${b.id}`, name: b.name, color: 'var(--fg-3)', index: k, kind: 'band' as const, detail: `${format(b.from)} to ${format(b.to)}` })),
  ];
  return (
    <ChartFrame label={label} summary={text} table={table} legend={legend} idPrefix={id} words={words}>
      {/* biome-ignore lint/a11y/useSemanticElements: an svg cannot be a fieldset; the group names the plot and holds the focusable points */}
      <svg viewBox={`0 0 ${CW} ${CH}`} role="group" aria-label={`${label}, ${yTitle} by ${xTitle}`} {...stylex.props(ax.svg)}>
        <Patterns id={id} colors={colors} />
        {mode === 'diverge' ? null : <BandsLayer bands={bands} y={y} plotTop={M.t} x0={M.l} x1={CW - M.r} />}
        {tops.map((v) => (
          <g key={v}>
            <line x1={M.l} x2={CW - M.r} y1={y(v)} y2={y(v)} {...stylex.props(v ? ax.grid : ax.base)} />
            <text x={M.l - 6} y={y(v) + 4} textAnchor="end" {...stylex.props(ax.tick)}>
              <tspan data-axis-value>{format(Math.abs(Math.round(v)))}</tspan>
            </text>
          </g>
        ))}
        <text x={M.l} y={12} {...stylex.props(ax.title)}>
          {yTitle}
        </text>
        <text x={CW - M.r} y={CH - 6} textAnchor="end" {...stylex.props(ax.title)}>
          {xTitle}
        </text>
        {labels.map((l, i) => {
          const x0 = M.l + i * bw + gap / 2;
          let acc = 0;
          return (
            // biome-ignore lint/suspicious/noArrayIndexKey: x steps are positional and labels may repeat
            <g key={i}>
              {series.map((q, j) => {
                const raw = q.values[i];
                let x = x0;
                let w = inner;
                // Bars on the same side of zero stand side by side.
                const side = mode === 'group' ? series.length : mode === 'diverge' && j > 0 ? series.length - 1 : 1;
                if (side > 1) {
                  w = (inner - 2 * (side - 1)) / side;
                  x = x0 + (mode === 'group' ? j : j - 1) * (w + 2);
                }
                if (raw === null || raw === undefined)
                  return (
                    <text key={q.name} data-unknown x={x + w / 2} y={z - 4} textAnchor="middle" {...stylex.props(ax.unknown)}>
                      ?
                    </text>
                  );
                let y0: number;
                let h: number;
                if (mode === 'diverge') [y0, h] = j === 0 ? [y(raw), z - y(raw)] : [z, y(-raw) - z];
                else if (mode === 'stack') {
                  [y0, h] = [y(acc + raw), y(acc) - y(acc + raw)];
                  acc += raw;
                } else [y0, h] = [y(raw), z - y(raw)];
                const color = colors[j] as string;
                return (
                  <rect
                    data-plot-data
                    key={q.name}
                    x={x.toFixed(1)}
                    y={y0.toFixed(1)}
                    width={Math.max(0, w).toFixed(1)}
                    height={Math.max(h, 0).toFixed(1)}
                    rx={1.5}
                    style={{ fill: fillOf(id, j, color), stroke: color, strokeWidth: patternOf(j) === 'solid' ? 0 : 1 }}
                  />
                );
              })}
              <text x={x0 + inner / 2} y={CH - M.b + 16} textAnchor="middle" {...stylex.props(ax.tick)}>
                {l}
              </text>
              {/* biome-ignore lint/a11y/noInteractiveElementToNoninteractiveRole: each focusable step is an image with a spoken value (roving tabindex) */}
              <rect
                ref={(el) => {
                  steps.refs.current[i] = el;
                }}
                role="img"
                aria-label={stepLabel(i)}
                tabIndex={steps.active === i ? 0 : -1}
                x={M.l + i * bw}
                y={M.t}
                width={bw}
                height={ih}
                onFocus={() => steps.setActive(i)}
                onKeyDown={(e) => steps.onKeyDown(e, i)}
                data-target-equivalent="view-as-table"
                {...stylex.props(ax.step)}
              >
                <title>{stepLabel(i)}</title>
              </rect>
            </g>
          );
        })}
        <line x1={M.l} x2={CW - M.r} y1={z} y2={z} {...stylex.props(ax.base)} />
      </svg>
    </ChartFrame>
  );
}
