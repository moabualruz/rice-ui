import { type Band, type ChartLabels, type ChartTable, defaultChartLabels } from '@moabualruz/rice-ui-core/charts';
import type { ChartSeriesInput } from '@moabualruz/rice-ui-core/contracts';
import { t } from '@moabualruz/rice-ui-tokens/tokens.stylex';
import * as stylex from '@stylexjs/stylex';
import { type KeyboardEvent, type ReactNode, useId, useRef, useState } from 'react';

import { Button } from '../ui/kit';

// The parts every chart shares (ticket rice-ui-v1/20): the frame with its text summary and the "view as table" toggle, the
// legend (a marker shape and a fill pattern as well as a color, so a series is never told apart by color alone), the
// patterns and markers themselves, and the roving keyboard focus over the x steps (one tab stop, arrows, Home and End).

export const CW = 640;
export const CH = 260;
export const M = { l: 44, r: 92, t: 22, b: 40 };

export type { ChartSeriesInput };

export const colorOf = (series: ChartSeriesInput, index: number) => series.color ?? `var(--cat-${(index % 5) + 1})`;

export type Pattern = 'solid' | 'stripes' | 'dots' | 'cross';
export const PATTERNS: Pattern[] = ['solid', 'stripes', 'dots', 'cross'];
export const patternOf = (index: number): Pattern => PATTERNS[index % PATTERNS.length] as Pattern;
export type MarkerShape = 'circle' | 'square' | 'diamond' | 'triangle';
export const MARKERS: MarkerShape[] = ['circle', 'square', 'diamond', 'triangle'];
export const markerOf = (index: number): MarkerShape => MARKERS[index % MARKERS.length] as MarkerShape;

/** The SVG patterns of one chart; ids carry the chart's own id so two charts on a page never share them. */
export function Patterns({ id, colors }: { id: string; colors: string[] }) {
  return (
    <defs>
      {colors.map((color, i) => {
        const kind = patternOf(i);
        if (kind === 'solid') return null;
        return (
          // biome-ignore lint/suspicious/noArrayIndexKey: patterns are positional, one per series
          <pattern key={i} id={`${id}-p${i}`} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform={kind === 'stripes' ? 'rotate(45)' : undefined}>
            <rect width="6" height="6" style={{ fill: color }} opacity={0.45} />
            {kind === 'stripes' ? <rect width="3" height="6" style={{ fill: color }} /> : null}
            {kind === 'dots' ? <circle cx="3" cy="3" r="1.6" style={{ fill: color }} /> : null}
            {kind === 'cross' ? <path d="M0 0L6 6M6 0L0 6" style={{ stroke: color, strokeWidth: 1.2 }} /> : null}
          </pattern>
        );
      })}
    </defs>
  );
}

export const fillOf = (id: string, index: number, color: string) => (patternOf(index) === 'solid' ? color : `url(#${id}-p${index})`);

/** A marker of one of four shapes at (x, y); size is the half extent. */
export function Marker({ shape, x, y, r = 3.5, color }: { shape: MarkerShape; x: number; y: number; r?: number; color: string }) {
  const style = { fill: color, stroke: 'var(--surface)', strokeWidth: 1.5 } as const;
  if (shape === 'square') return <rect data-marker={shape} x={x - r} y={y - r} width={2 * r} height={2 * r} style={style} />;
  if (shape === 'diamond') return <path data-marker={shape} d={`M${x} ${y - r - 1}L${x + r + 1} ${y}L${x} ${y + r + 1}L${x - r - 1} ${y}Z`} style={style} />;
  if (shape === 'triangle') return <path data-marker={shape} d={`M${x} ${y - r - 1}L${x + r + 1} ${y + r}L${x - r - 1} ${y + r}Z`} style={style} />;
  return <circle data-marker={shape} cx={x} cy={y} r={r} style={style} />;
}

const s = stylex.create({
  figure: { margin: 0, display: 'grid', gap: t.sp4 },
  caption: { display: 'flex', flexWrap: 'wrap', alignItems: 'flex-start', justifyContent: 'space-between', gap: t.sp5, color: t.fg2, fontSize: t.fs1 },
  summary: { margin: 0, flex: '1 1 20rem', minWidth: 0, overflowWrap: 'anywhere' },
  legend: { display: 'flex', flexWrap: 'wrap', gap: t.sp5, listStyle: 'none', margin: 0, padding: 0, color: t.fg2, fontSize: t.fs1 },
  legendItem: { display: 'inline-flex', alignItems: 'center', gap: t.sp3 },
  tableWrap: { overflow: 'auto', maxWidth: '100%' },
  table: { borderCollapse: 'collapse', width: '100%', fontVariantNumeric: 'tabular-nums', color: t.fg },
  cap: { textAlign: 'start', color: t.fg2, paddingBlockEnd: t.sp3, fontSize: t.fs1 },
  th: {
    textAlign: 'start',
    paddingBlock: t.sp3,
    paddingInline: t.sp4,
    borderBottomWidth: '1px',
    borderBottomStyle: 'solid',
    borderBottomColor: t.borderStrong,
    color: t.fg3,
    fontSize: t.fs1,
    fontWeight: t.fwEmph,
  },
  td: { paddingBlock: t.sp3, paddingInline: t.sp4, borderBottomWidth: '1px', borderBottomStyle: 'solid', borderBottomColor: t.border },
  more: { color: t.fg3, fontSize: t.fs1, margin: 0, paddingBlockStart: t.sp3 },
});

export type LegendEntry = { id: string; name: string; color: string; index: number; kind: 'line' | 'bar' | 'band'; detail?: string };

/** ChartLegend shows each series as its marker or pattern swatch and its name; the swatch is not the only carrier of the name. */
export function ChartLegend({ idPrefix, entries }: { idPrefix: string; entries: LegendEntry[] }) {
  return (
    <ul {...stylex.props(s.legend)}>
      {entries.map((e) => (
        <li key={e.id} {...stylex.props(s.legendItem)}>
          <svg width="22" height="14" viewBox="0 0 22 14" aria-hidden="true">
            {e.kind === 'line' ? (
              <>
                <line x1="1" x2="21" y1="7" y2="7" style={{ stroke: e.color, strokeWidth: 2 }} />
                <Marker shape={markerOf(e.index)} x={11} y={7} r={3} color={e.color} />
              </>
            ) : e.kind === 'band' ? (
              <rect x="1" y="1" width="20" height="12" style={{ fill: e.color, opacity: 0.18, stroke: e.color, strokeDasharray: '3 2' }} />
            ) : (
              <>
                <Patterns id={`${idPrefix}-l${e.index}`} colors={Array.from({ length: e.index + 1 }, (_, i) => (i === e.index ? e.color : e.color))} />
                <rect
                  x="1"
                  y="1"
                  width="20"
                  height="12"
                  rx="2"
                  style={{ fill: patternOf(e.index) === 'solid' ? e.color : `url(#${idPrefix}-l${e.index}-p${e.index})`, stroke: e.color }}
                />
              </>
            )}
          </svg>
          <span>{e.detail ? `${e.name} (${e.detail})` : e.name}</span>
        </li>
      ))}
    </ul>
  );
}

export const TABLE_ROW_LIMIT = 1000;

export type ChartFrameProps = {
  label: string;
  summary: string;
  table: ChartTable;
  legend?: LegendEntry[];
  idPrefix: string;
  words?: Partial<ChartLabels> & { tableTruncated?: (shown: number, total: number) => string };
  children: ReactNode;
};

/** ChartFrame is the chart's figure: the summary text, a "view as table" toggle that swaps the drawing for the table, and the legend. */
export function ChartFrame({ label, summary, table, legend, idPrefix, words, children }: ChartFrameProps) {
  const l = { ...defaultChartLabels, tableTruncated: (shown: number, total: number) => `Showing the first ${shown} of ${total} rows.`, ...words };
  const [asTable, setAsTable] = useState(false);
  const tableId = `${idPrefix}-table`;
  const shown = table.rows.slice(0, TABLE_ROW_LIMIT);
  const more = table.rows.length > shown.length ? l.tableTruncated(shown.length, table.rows.length) : null;
  return (
    <figure aria-label={label} {...stylex.props(s.figure)}>
      <figcaption {...stylex.props(s.caption)}>
        {summary ? <p {...stylex.props(s.summary)}>{summary}</p> : null}
        <Button small aria-controls={tableId} aria-pressed={asTable} onClick={() => setAsTable((v) => !v)}>
          {asTable ? l.viewChart : l.viewTable}
        </Button>
      </figcaption>
      <div id={tableId}>
        {asTable ? (
          <div {...stylex.props(s.tableWrap)}>
            <table {...stylex.props(s.table)}>
              <caption {...stylex.props(s.cap)}>{table.caption}</caption>
              <thead>
                <tr>
                  {table.columns.map((c, i) => (
                    // biome-ignore lint/suspicious/noArrayIndexKey: columns are positional and names may repeat
                    <th key={i} scope="col" {...stylex.props(s.th)}>
                      {c}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {shown.map((row, r) => (
                  // biome-ignore lint/suspicious/noArrayIndexKey: rows are positional
                  <tr key={r}>
                    {row.map((cell, c) =>
                      c === 0 ? (
                        // biome-ignore lint/suspicious/noArrayIndexKey: cells are positional
                        <th key={c} scope="row" {...stylex.props(s.td)}>
                          {cell}
                        </th>
                      ) : (
                        // biome-ignore lint/suspicious/noArrayIndexKey: cells are positional
                        <td key={c} {...stylex.props(s.td)}>
                          {cell}
                        </td>
                      ),
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
            {more ? <p {...stylex.props(s.more)}>{more}</p> : null}
          </div>
        ) : (
          children
        )}
      </div>
      {legend && legend.length > 0 ? <ChartLegend idPrefix={idPrefix} entries={legend} /> : null}
    </figure>
  );
}

/** useSteps is the roving focus over the x steps of a plot: one tab stop, ArrowLeft and ArrowRight move, Home and End jump. */
export function useSteps(count: number) {
  const [active, setActive] = useState(0);
  const refs = useRef<(SVGRectElement | null)[]>([]);
  const move = (to: number) => {
    const next = Math.max(0, Math.min(count - 1, to));
    setActive(next);
    refs.current[next]?.focus();
  };
  const onKeyDown = (e: KeyboardEvent<SVGRectElement>, i: number) => {
    const keys: Record<string, number> = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: count - 1 };
    if (!(e.key in keys)) return;
    e.preventDefault();
    move(keys[e.key] as number);
  };
  return { active: Math.min(active, Math.max(0, count - 1)), setActive, refs, onKeyDown };
}

/** The bands behind the plot: a translucent rectangle with a dashed edge and its name; the band is also in the legend and the summary. */
/** `plotBottom` is the pixel row of the scale bottom; it defaults to zero, the bottom of a scale with no negative reading. */
export function BandsLayer({
  bands,
  y,
  plotTop,
  plotBottom,
  x0,
  x1,
}: {
  bands: readonly Band[];
  y: (v: number) => number;
  plotTop: number;
  plotBottom?: number;
  x0: number;
  x1: number;
}) {
  const tone = (b: Band) =>
    b.tone === 'danger' ? 'var(--danger)' : b.tone === 'warn' ? 'var(--warn)' : b.tone === 'success' ? 'var(--success)' : b.tone === 'info' ? 'var(--info)' : 'var(--fg-3)';
  return (
    <g>
      {bands.map((b) => {
        const y1 = Math.max(plotTop, y(Math.min(b.to, Number.MAX_SAFE_INTEGER)));
        const y0 = Math.min(y(b.from), plotBottom ?? y(0));
        return (
          <g key={b.id} data-band={b.id}>
            <rect x={x0} y={y1} width={x1 - x0} height={Math.max(0, y0 - y1)} style={{ fill: tone(b), opacity: 0.1 }} />
            <line x1={x0} x2={x1} y1={y1} y2={y1} style={{ stroke: tone(b), strokeDasharray: '4 3', strokeWidth: 1 }} />
            <text x={x0 + 4} y={y1 + 11} style={{ fill: tone(b), fontSize: 10 }}>
              {b.name}
            </text>
          </g>
        );
      })}
    </g>
  );
}

export const useChartId = () => useId().replace(/:/g, '');
