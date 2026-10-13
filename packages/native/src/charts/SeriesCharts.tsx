import { type Band, type ChartLabels, chartTable, checkBands, checkSeries, downsample, niceTop, stackTotals, summarize } from '@moabualruz/rice-ui-core/charts';
import Svg, { G, Line, Path, Rect, Text as SvgText } from 'react-native-svg';

import { useTheme } from '../theme.tsx';
import { CH, ChartFrame, type ChartSeriesInput, CW, fillOf, type LegendEntry, Marker, markerOf, PAD, Patterns, patternOf, useChartId, useSeriesColors } from './parts.tsx';

// The native line and bar charts (ticket rice-ui-v1/20), react-native-svg 15.15 on the shared tokens, with the props of the web
// charts. The drawing is one image element named by the label and the summary; the table toggle is the other reading. Series
// differ by marker shape or fill pattern and are named in the legend; an unknown reading (null) is a gap or a "?" and is
// "Unknown" in the table, never zero; bands come from the product.

type Common = {
  /** Names the chart. */
  label: string;
  labels: string[];
  series: ChartSeriesInput[];
  yTitle?: string;
  xTitle?: string;
  summary?: string;
  unit?: string;
  format?: (n: number) => string;
  bands?: Band[];
  width?: number;
  height?: number;
  words?: Partial<ChartLabels>;
};

export type SeriesLineChartProps = Common & { maxPoints?: number };
export type SeriesBarChartProps = Common & { mode?: 'group' | 'stack' };

function legendOf(series: ChartSeriesInput[], colors: string[], bands: Band[], format: (n: number) => string, kind: 'line' | 'bar', bandColor: string): LegendEntry[] {
  return [
    ...series.map((q, k) => ({ id: `s${k}`, name: q.name, color: colors[k] as string, index: k, kind })),
    ...bands.map((b, k) => ({ id: `b${b.id}`, name: b.name, color: bandColor, index: k, kind: 'band' as const, detail: `${format(b.from)} to ${format(b.to)}` })),
  ];
}

export function SeriesLineChart({
  label,
  labels,
  series,
  yTitle = '',
  xTitle = '',
  summary,
  unit = '',
  format = String,
  bands = [],
  width = CW,
  height = CH,
  maxPoints = 300,
  words,
}: SeriesLineChartProps) {
  const t = useTheme();
  const id = useChartId();
  const colorOf = useSeriesColors();
  checkSeries(labels, series);
  checkBands(bands);
  const n = labels.length;
  const iw = width - PAD.l - PAD.r;
  const ih = height - PAD.t - PAD.b;
  const all = series.flatMap((q) => q.values.filter((v): v is number => v !== null));
  const top = niceTop(Math.max(1, ...all) * 1.1);
  const y = (v: number) => PAD.t + ih - (v / top) * ih;
  const xOf = (i: number) => PAD.l + (n > 1 ? (i * iw) / (n - 1) : iw / 2);
  const kept = n > maxPoints ? [...new Set(series.flatMap((q) => downsample(q.values, maxPoints)))].sort((a, b) => a - b) : labels.map((_, i) => i);
  const pos = new Map(kept.map((v, i) => [v, i]));
  const colors = series.map((q, k) => colorOf(q, k));
  const markers = kept.length <= 30;
  const every = Math.ceil(n / 5);
  const text = summary ?? summarize({ title: label, labels, series, unit, format, words });
  const table = chartTable({ title: label, xTitle: xTitle || 'x', labels, series, format, words });
  const tone = (b: Band) => (b.tone === 'danger' ? t.danger : b.tone === 'warn' ? t.warn : b.tone === 'success' ? t.success : b.tone === 'info' ? t.info : t.fg3);
  return (
    <ChartFrame label={label} summary={text} table={table} legend={legendOf(series, colors, bands, format, 'line', t.fg3)} idPrefix={id} words={words}>
      <Svg width={width} height={height} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Patterns id={id} colors={colors} />
        {bands.map((b) => {
          const y1 = Math.max(PAD.t, y(b.to));
          return (
            <G key={b.id}>
              <Rect x={PAD.l} y={y1} width={iw} height={Math.max(0, y(b.from) - y1)} fill={tone(b)} opacity={0.1} />
              <Line x1={PAD.l} x2={PAD.l + iw} y1={y1} y2={y1} stroke={tone(b)} strokeDasharray="4 3" strokeWidth={1} />
            </G>
          );
        })}
        {yTitle ? (
          <SvgText x={PAD.l} y={9} fill={t.fg2} fontSize={t.fs0} fontWeight="600">
            {yTitle}
          </SvgText>
        ) : null}
        {[0, 0.5, 1].map((f) => (
          <G key={f}>
            <Line x1={PAD.l} x2={PAD.l + iw} y1={y(top * f)} y2={y(top * f)} stroke={f ? t.border : t.borderStrong} strokeWidth={1} />
            <SvgText x={PAD.l - 4} y={y(top * f) + 4} fill={t.fg3} fontSize={t.fs0} textAnchor="end">
              {format(Math.round(top * f))}
            </SvgText>
          </G>
        ))}
        {labels.map((l, i) =>
          i % every === 0 || i === n - 1 ? (
            // biome-ignore lint/suspicious/noArrayIndexKey: x steps are positional and labels may repeat
            <SvgText key={i} x={xOf(i)} y={height - 8} fill={t.fg3} fontSize={t.fs0} textAnchor="middle">
              {l}
            </SvgText>
          ) : null,
        )}
        {series.map((q, k) => {
          const color = colors[k] as string;
          const pts = kept.filter((i) => q.values[i] !== null);
          const runs: number[][] = [];
          let prev = -2;
          for (const i of pts) {
            const gap = prev === -2 || (pos.get(i) as number) - (pos.get(prev) as number) !== 1;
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
            <G key={q.name}>
              {area ? <Path d={area} fill={k === 0 ? color : `url(#${id}-p${k})`} opacity={k === 0 ? 0.16 : 1} /> : null}
              <Path d={d} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" strokeDasharray={q.dash ? '5 4' : undefined} />
              {markers
                ? pts.map((i) => <Marker key={i} shape={markerOf(k)} x={xOf(i)} y={y(q.values[i] as number)} color={color} ring={t.surface} />)
                : pts.length > 0
                  ? [
                      <Marker
                        key="last"
                        shape={markerOf(k)}
                        x={xOf(pts[pts.length - 1] as number)}
                        y={y(q.values[pts[pts.length - 1] as number] as number)}
                        color={color}
                        ring={t.surface}
                      />,
                    ]
                  : null}
            </G>
          );
        })}
      </Svg>
    </ChartFrame>
  );
}

export function SeriesBarChart({
  label,
  labels,
  series,
  yTitle = '',
  xTitle = '',
  mode = 'group',
  summary,
  unit = '',
  format = String,
  bands = [],
  width = CW,
  height = CH,
  words,
}: SeriesBarChartProps) {
  const t = useTheme();
  const id = useChartId();
  const colorOf = useSeriesColors();
  checkSeries(labels, series);
  checkBands(bands);
  const n = Math.max(1, labels.length);
  const iw = width - PAD.l - PAD.r;
  const ih = height - PAD.t - PAD.b;
  const bw = iw / n;
  const gap = Math.max(3, bw * 0.3);
  const inner = bw - gap;
  const num = (v: number | null | undefined) => (typeof v === 'number' ? v : 0);
  const { totals } = stackTotals(labels, series);
  const per = labels.map((_, i) => (mode === 'stack' ? (totals[i] ?? 0) : Math.max(0, ...series.map((q) => num(q.values[i])))));
  const top = niceTop(Math.max(1, ...per) * 1.1);
  const y = (v: number) => PAD.t + ih - (v / top) * ih;
  const z = y(0);
  const colors = series.map((q, k) => colorOf(q, k));
  const text = summary ?? summarize({ title: label, labels, series, unit, format, words });
  const table = chartTable({ title: label, xTitle: xTitle || 'x', labels, series, format, words });
  const tone = (b: Band) => (b.tone === 'danger' ? t.danger : b.tone === 'warn' ? t.warn : b.tone === 'success' ? t.success : b.tone === 'info' ? t.info : t.fg3);
  const every = Math.ceil(n / 6);
  return (
    <ChartFrame label={label} summary={text} table={table} legend={legendOf(series, colors, bands, format, 'bar', t.fg3)} idPrefix={id} words={words}>
      <Svg width={width} height={height} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Patterns id={id} colors={colors} />
        {bands.map((b) => {
          const y1 = Math.max(PAD.t, y(b.to));
          return (
            <G key={b.id}>
              <Rect x={PAD.l} y={y1} width={iw} height={Math.max(0, y(b.from) - y1)} fill={tone(b)} opacity={0.1} />
              <Line x1={PAD.l} x2={PAD.l + iw} y1={y1} y2={y1} stroke={tone(b)} strokeDasharray="4 3" strokeWidth={1} />
            </G>
          );
        })}
        {yTitle ? (
          <SvgText x={PAD.l} y={9} fill={t.fg2} fontSize={t.fs0} fontWeight="600">
            {yTitle}
          </SvgText>
        ) : null}
        {[0, 0.5, 1].map((f) => (
          <G key={f}>
            <Line x1={PAD.l} x2={PAD.l + iw} y1={y(top * f)} y2={y(top * f)} stroke={f ? t.border : t.borderStrong} strokeWidth={1} />
            <SvgText x={PAD.l - 4} y={y(top * f) + 4} fill={t.fg3} fontSize={t.fs0} textAnchor="end">
              {format(Math.round(top * f))}
            </SvgText>
          </G>
        ))}
        {labels.map((l, i) => {
          const x0 = PAD.l + i * bw + gap / 2;
          let acc = 0;
          return (
            // biome-ignore lint/suspicious/noArrayIndexKey: x steps are positional and labels may repeat
            <G key={i}>
              {series.map((q, j) => {
                const raw = q.values[i];
                let x = x0;
                let w = inner;
                if (mode === 'group') {
                  w = (inner - 2 * (series.length - 1)) / series.length;
                  x = x0 + j * (w + 2);
                }
                if (raw === null || raw === undefined)
                  return (
                    <SvgText key={q.name} x={x + w / 2} y={z - 4} fill={t.unknownFg} fontSize={t.fs1} fontWeight="700" textAnchor="middle">
                      ?
                    </SvgText>
                  );
                let y0: number;
                let h: number;
                if (mode === 'stack') {
                  [y0, h] = [y(acc + raw), y(acc) - y(acc + raw)];
                  acc += raw;
                } else [y0, h] = [y(raw), z - y(raw)];
                const color = colors[j] as string;
                return (
                  <Rect
                    key={q.name}
                    x={x}
                    y={y0}
                    width={Math.max(0, w)}
                    height={Math.max(h, 0)}
                    rx={1.5}
                    fill={fillOf(id, j, color)}
                    stroke={patternOf(j) === 'solid' ? undefined : color}
                    strokeWidth={1}
                  />
                );
              })}
              {i % every === 0 || i === n - 1 ? (
                <SvgText x={x0 + inner / 2} y={height - 8} fill={t.fg3} fontSize={t.fs0} textAnchor="middle">
                  {l}
                </SvgText>
              ) : null}
            </G>
          );
        })}
        <Line x1={PAD.l} x2={PAD.l + iw} y1={z} y2={z} stroke={t.borderStrong} strokeWidth={1} />
      </Svg>
    </ChartFrame>
  );
}
