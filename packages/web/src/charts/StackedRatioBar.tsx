import { t } from '@moabualruz/rice-ui-tokens/tokens.stylex';
import * as stylex from '@stylexjs/stylex';
import { useId } from 'react';

import { fillOf, Patterns, patternOf } from './parts';

// StackedRatioBar shows the parts of one whole as segments of a bar (carrier for CB-22 and CB-17): every segment is a count
// with its label, percent and a pattern fill as well as a color, an unknown count is its own hatched segment inside the
// denominator, never folded into a part and never dropped, and the text under the bar says the denominator. The bar is
// decorative; the legend list is the reading, in the same order as the segments.

const s = stylex.create({
  root: { display: 'grid', gap: t.sp4, margin: 0 },
  bar: { display: 'flex', width: '100%', height: '14px', borderRadius: t.rPill, overflow: 'hidden', backgroundColor: t.surfaceSunk, boxShadow: `inset 0 0 0 1px ${t.border}` },
  list: { display: 'flex', flexWrap: 'wrap', gap: t.sp5, listStyle: 'none', margin: 0, padding: 0, color: t.fg2, fontSize: t.fs1 },
  item: { display: 'inline-flex', alignItems: 'center', gap: t.sp3 },
  total: { margin: 0, color: t.fg3, fontSize: t.fs1 },
});

export type RatioSegment = { id: string; label: string; count: number; color?: string };

export type StackedRatioBarProps = {
  /** Names the whole ("Checks of the last run"). */
  label: string;
  segments: RatioSegment[];
  /** Items whose state could not be observed; they are inside the total. */
  unknown?: number;
  /** The denominator when it is larger than the segments and the unknown together (items not yet reported). */
  total?: number;
  words?: { unknown?: string; of?: (total: number) => string; percent?: (value: number) => string };
};

const pct = (v: number) => (v > 0 && v < 1 ? '<1%' : v < 100 && v > 99 ? '>99%' : `${Math.round(v)}%`);

export function StackedRatioBar({ label, segments, unknown = 0, total, words }: StackedRatioBarProps) {
  const id = useId().replace(/:/g, '');
  const l = { unknown: 'Unknown', of: (n: number) => `of ${n}`, percent: pct, ...words };
  const counted = segments.reduce((a, q) => a + Math.max(0, q.count), 0) + Math.max(0, unknown);
  const whole = Math.max(total ?? counted, counted);
  const colorOf = (q: RatioSegment, i: number) => q.color ?? `var(--cat-${(i % 5) + 1})`;
  const parts = [
    ...segments.map((q, i) => ({ key: q.id, label: q.label, count: q.count, color: colorOf(q, i), index: i })),
    ...(unknown > 0 ? [{ key: '__unknown', label: l.unknown, count: unknown, color: 'var(--unknown-fg)', index: segments.length }] : []),
  ];
  const share = (count: number) => (whole === 0 ? 0 : (count / whole) * 100);
  return (
    <figure aria-label={label} {...stylex.props(s.root)}>
      <div aria-hidden="true" {...stylex.props(s.bar)}>
        {parts.map((q) => (
          // biome-ignore lint/a11y/noSvgWithoutTitle: decorative; the bar is aria-hidden and the parts are in the summary and the table
          <svg key={q.key} width={`${share(q.count)}%`} height="14" style={{ display: 'block', flexShrink: 0 }} data-segment={q.key}>
            <Patterns id={`${id}${q.key}`} colors={Array.from({ length: q.index + 1 }, () => q.color)} />
            <rect width="100%" height="14" style={{ fill: fillOf(`${id}${q.key}`, q.index, q.color) }} />
          </svg>
        ))}
      </div>
      <ul {...stylex.props(s.list)}>
        {parts.map((q) => (
          <li key={q.key} {...stylex.props(s.item)}>
            <svg width="14" height="14" aria-hidden="true">
              <Patterns id={`${id}k${q.key}`} colors={Array.from({ length: q.index + 1 }, () => q.color)} />
              <rect width="14" height="14" rx="2" style={{ fill: patternOf(q.index) === 'solid' ? q.color : `url(#${id}k${q.key}-p${q.index})`, stroke: q.color }} />
            </svg>
            <span>{`${q.label} ${q.count} (${l.percent(share(q.count))})`}</span>
          </li>
        ))}
      </ul>
      <figcaption {...stylex.props(s.total)}>{l.of(whole)}</figcaption>
    </figure>
  );
}
