import { formatRatio, type Ratio, type RatioLabels, type StatusTone } from '@moabualruz/rice-ui-core/status';
import { t } from '@moabualruz/rice-ui-tokens/tokens.stylex';
import * as stylex from '@stylexjs/stylex';

// RatioBar draws a share of a whole as a bar: the known-good part solid, the unknown part hatched, the rest
// empty. The unknown part is a pattern, not a color, and the whole bar is one image whose name carries the same
// text the caption shows ("3 of 10 (30%), 2 unknown"). An unavailable source or a zero denominator draws an empty
// track and the word, never an empty-looking 0 percent.

const s = stylex.create({
  root: { display: 'grid', gap: t.sp2, minWidth: 0 },
  track: {
    display: 'flex',
    height: '10px',
    overflow: 'hidden',
    borderRadius: t.rSm,
    backgroundColor: t.surfaceSunk,
    borderWidth: '1px',
    borderStyle: 'solid',
    borderColor: t.borderStrong,
  },
  fill: { height: '100%', flexShrink: 0 },
  hatch: {
    height: '100%',
    flexShrink: 0,
    backgroundImage: `repeating-linear-gradient(135deg, ${t.fg3} 0 2px, transparent 2px 6px)`,
  },
  success: { backgroundColor: t.success },
  info: { backgroundColor: t.info },
  warn: { backgroundColor: t.warn },
  danger: { backgroundColor: t.danger },
  accent: { backgroundColor: t.accent },
  caption: { fontSize: t.fs1, color: t.fg2, fontVariantNumeric: 'tabular-nums', overflowWrap: 'anywhere' },
});

const fillTone = { success: s.success, info: s.info, warn: s.warn, danger: s.danger } as const;

export type RatioBarProps = {
  label: string;
  ratio: Ratio;
  /** Color of the known-good part: a shared tone, accent by default. Color is not the only cue; the numbers are in the caption. */
  tone?: StatusTone;
  labels?: Partial<RatioLabels>;
};

export function RatioBar({ label, ratio, tone, labels }: RatioBarProps) {
  const r = formatRatio(ratio, labels);
  const total = ratio.denominator;
  const observed = r.kind === 'value' || r.kind === 'partial';
  const known = observed ? (ratio.numerator / total) * 100 : 0;
  const unknown = observed ? ((ratio.unknown ?? 0) / total) * 100 : r.kind === 'unknown' && r.reason !== 'invalid' ? 100 : 0;
  const color = tone && tone in fillTone ? fillTone[tone as keyof typeof fillTone] : s.accent;
  return (
    <div data-kind={r.kind} {...stylex.props(s.root)}>
      {/* biome-ignore lint/a11y/useSemanticElements: an image role with one text name is the intended single stop for the whole bar */}
      <div role="img" aria-label={`${label}: ${r.text}`} {...stylex.props(s.track)}>
        {known > 0 && <span data-plot-data {...stylex.props(s.fill, color)} style={{ width: `${known}%` }} />}
        {unknown > 0 && <span data-plot-data {...stylex.props(s.hatch)} style={{ width: `${unknown}%` }} />}
      </div>
      <span aria-hidden="true" {...stylex.props(s.caption)}>
        {r.text}
      </span>
    </div>
  );
}
