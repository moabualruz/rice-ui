import { type ChartLabels, type ChartTable, defaultChartLabels } from '@moabualruz/rice-ui-core/charts';
import { type ReactNode, useId, useState } from 'react';
import { Text, View } from 'react-native';
import Svg, { Circle, Defs, Line, Path, Pattern, Rect } from 'react-native-svg';

import { Button } from '../Button.tsx';
import { useTheme } from '../theme.tsx';

// The parts every native chart shares (ticket rice-ui-v1/20), the native side of the web chart module: the frame with its text
// summary and the "view as table" toggle, the legend (a marker shape and a fill pattern as well as a color), the patterns and
// markers, and the table. The drawing is one image-role element named by the label and the summary; the table is the other
// reading, reachable by the screen reader as rows of text. The drawing itself is never read piece by piece.

export const CW = 320;
export const CH = 180;
export const PAD = { l: 34, r: 14, t: 14, b: 26 };

export type Pattern_ = 'solid' | 'stripes' | 'dots' | 'cross';
export const PATTERNS: Pattern_[] = ['solid', 'stripes', 'dots', 'cross'];
export const patternOf = (i: number): Pattern_ => PATTERNS[i % PATTERNS.length] as Pattern_;
export type MarkerShape = 'circle' | 'square' | 'diamond' | 'triangle';
export const MARKERS: MarkerShape[] = ['circle', 'square', 'diamond', 'triangle'];
export const markerOf = (i: number): MarkerShape => MARKERS[i % MARKERS.length] as MarkerShape;

export type { ChartSeriesInput } from '@moabualruz/rice-ui-core/contracts';

export function useSeriesColors() {
  const t = useTheme();
  const palette = [t.cat1, t.cat2, t.cat3, t.cat4, t.cat5];
  return (series: { color?: string }, index: number) => series.color ?? (palette[index % palette.length] as string);
}

export const useChartId = () => useId().replace(/:/g, '');

/** The SVG patterns of one chart (stripes, dots, cross) for the series after the first. */
export function Patterns({ id, colors }: { id: string; colors: string[] }) {
  return (
    <Defs>
      {colors.map((color, i) => {
        const kind = patternOf(i);
        if (kind === 'solid') return null;
        return (
          // biome-ignore lint/suspicious/noArrayIndexKey: patterns are positional, one per series
          <Pattern key={i} id={`${id}-p${i}`} width={6} height={6} patternUnits="userSpaceOnUse" patternTransform={kind === 'stripes' ? 'rotate(45)' : undefined}>
            <Rect width={6} height={6} fill={color} opacity={0.45} />
            {kind === 'stripes' ? <Rect width={3} height={6} fill={color} /> : null}
            {kind === 'dots' ? <Circle cx={3} cy={3} r={1.6} fill={color} /> : null}
            {kind === 'cross' ? <Path d="M0 0L6 6M6 0L0 6" stroke={color} strokeWidth={1.2} /> : null}
          </Pattern>
        );
      })}
    </Defs>
  );
}

export const fillOf = (id: string, index: number, color: string) => (patternOf(index) === 'solid' ? color : `url(#${id}-p${index})`);

export function Marker({ shape, x, y, r = 3.5, color, ring, testID }: { shape: MarkerShape; x: number; y: number; r?: number; color: string; ring: string; testID?: string }) {
  if (shape === 'square') return <Rect testID={testID} x={x - r} y={y - r} width={2 * r} height={2 * r} fill={color} stroke={ring} strokeWidth={1.2} />;
  if (shape === 'diamond')
    return <Path testID={testID} d={`M${x} ${y - r - 1}L${x + r + 1} ${y}L${x} ${y + r + 1}L${x - r - 1} ${y}Z`} fill={color} stroke={ring} strokeWidth={1.2} />;
  if (shape === 'triangle') return <Path testID={testID} d={`M${x} ${y - r - 1}L${x + r + 1} ${y + r}L${x - r - 1} ${y + r}Z`} fill={color} stroke={ring} strokeWidth={1.2} />;
  return <Circle testID={testID} cx={x} cy={y} r={r} fill={color} stroke={ring} strokeWidth={1.2} />;
}

export type LegendEntry = { id: string; name: string; color: string; index: number; kind: 'line' | 'bar' | 'band'; detail?: string };

export function ChartLegend({ idPrefix, entries }: { idPrefix: string; entries: LegendEntry[] }) {
  const t = useTheme();
  return (
    <View testID="chart-legend" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.sp5 }}>
      {entries.map((e) => (
        <View key={e.id} style={{ flexDirection: 'row', alignItems: 'center', gap: t.sp3 }}>
          <Svg width={22} height={14} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            {e.kind === 'line' ? (
              <>
                <Line x1={1} x2={21} y1={7} y2={7} stroke={e.color} strokeWidth={2} />
                <Marker shape={markerOf(e.index)} x={11} y={7} r={3} color={e.color} ring={t.surface} />
              </>
            ) : e.kind === 'band' ? (
              <Rect x={1} y={1} width={20} height={12} fill={e.color} opacity={0.18} stroke={e.color} strokeDasharray="3 2" />
            ) : (
              <>
                <Patterns id={`${idPrefix}-l${e.index}`} colors={Array.from({ length: e.index + 1 }, () => e.color)} />
                <Rect x={1} y={1} width={20} height={12} rx={2} fill={patternOf(e.index) === 'solid' ? e.color : `url(#${idPrefix}-l${e.index}-p${e.index})`} stroke={e.color} />
              </>
            )}
          </Svg>
          <Text style={{ color: t.fg2, fontSize: t.fs1 }}>{e.detail ? `${e.name} (${e.detail})` : e.name}</Text>
        </View>
      ))}
    </View>
  );
}

export const TABLE_ROW_LIMIT = 200;

export type ChartFrameProps = {
  label: string;
  summary: string;
  table: ChartTable;
  legend?: LegendEntry[];
  idPrefix: string;
  words?: Partial<ChartLabels> & { tableTruncated?: (shown: number, total: number) => string };
  /** Only the image element: no visible summary, table toggle or legend, so the chart is one screen reader stop (the deprecated LineChart input). */
  bare?: boolean;
  children: ReactNode;
};

/** ChartFrame: one image-role element (label and summary), a "view as table" toggle that swaps it for rows of text, and the legend. */
export function ChartFrame({ label, summary, table, legend, idPrefix, words, bare = false, children }: ChartFrameProps) {
  const t = useTheme();
  const l = { ...defaultChartLabels, tableTruncated: (shown: number, total: number) => `Showing the first ${shown} of ${total} rows.`, ...words };
  const [asTable, setAsTable] = useState(false);
  const image = (
    // Bare, the element shrinks to the drawing, so the screen reader focus outline matches what is drawn.
    <View role="img" accessible accessibilityLabel={summary ? `${label}. ${summary}` : label} style={bare ? { alignSelf: 'flex-start' } : undefined}>
      {children}
    </View>
  );
  if (bare) return image;
  const shown = table.rows.slice(0, TABLE_ROW_LIMIT);
  const more = table.rows.length > shown.length ? l.tableTruncated(shown.length, table.rows.length) : null;
  return (
    <View testID="chart-frame" style={{ gap: t.sp4 }}>
      {/* The visible summary is the same words the image element speaks, so a screen reader does not hear it twice. */}
      {summary ? (
        <Text accessibilityElementsHidden importantForAccessibility="no" style={{ color: t.fg2, fontSize: t.fs1 }}>
          {summary}
        </Text>
      ) : null}
      <Button variant="ghost" accessibilityState={{ expanded: asTable }} onPress={() => setAsTable((v) => !v)}>
        {asTable ? l.viewChart : l.viewTable}
      </Button>
      {asTable ? (
        <View testID="chart-table" accessibilityLabel={table.caption} style={{ gap: t.sp2 }}>
          <Text accessibilityRole="header" style={{ color: t.fg2, fontSize: t.fs1 }}>
            {table.caption}
          </Text>
          <View
            accessible
            accessibilityLabel={table.columns.join(', ')}
            style={{ flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: t.borderStrong, paddingBottom: t.sp2 }}
          >
            {table.columns.map((c, i) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: columns are positional and names may repeat
              <Text key={i} style={{ flex: 1, color: t.fg3, fontSize: t.fs1, fontWeight: '600' }}>
                {c}
              </Text>
            ))}
          </View>
          {shown.map((row, r) => (
            <View
              // biome-ignore lint/suspicious/noArrayIndexKey: rows are positional
              key={r}
              accessible
              accessibilityLabel={`${row[0]}: ${table.columns
                .slice(1)
                .map((c, i) => `${c} ${row[i + 1]}`)
                .join(', ')}`}
              style={{ flexDirection: 'row', paddingVertical: t.sp2, borderBottomWidth: 1, borderBottomColor: t.border }}
            >
              {row.map((cell, c) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: cells are positional
                <Text key={c} style={{ flex: 1, color: t.fg, fontSize: t.fs1 }}>
                  {cell}
                </Text>
              ))}
            </View>
          ))}
          {more ? <Text style={{ color: t.fg3, fontSize: t.fs1 }}>{more}</Text> : null}
        </View>
      ) : (
        image
      )}
      {legend && legend.length > 0 ? <ChartLegend idPrefix={idPrefix} entries={legend} /> : null}
    </View>
  );
}
