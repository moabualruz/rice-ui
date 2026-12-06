import { defaultRatioLabels, formatRatio, type RatioLabels, type SourceState } from '@moabualruz/rice-ui-core/status';
import { t } from '@moabualruz/rice-ui-tokens/tokens.stylex';
import * as stylex from '@stylexjs/stylex';
import type { ReactNode } from 'react';
import { x } from '../ui/kit';
import { FreshnessBadge, type FreshnessBadgeProps } from './FreshnessBadge';

// MetricTile is one number with its honesty attached: the denominator it is out of, how many items are unknown,
// and when the source was last observed. A missing value, an unavailable or denied source and a count whose every
// item is unknown show a word, never 0; a zero appears only for an observed zero.

const s = stylex.create({
  tile: { display: 'grid', gap: t.sp3, minWidth: 0 },
  label: { margin: 0, fontSize: t.fs1, color: t.fg2, letterSpacing: t.trackCaps, textTransform: 'uppercase', fontWeight: t.fwEmph, overflowWrap: 'anywhere' },
  value: { fontFamily: t.fontDisplay, fontSize: t.fs5, lineHeight: t.lhTight, fontWeight: t.fwAnnounce, color: t.fg, fontVariantNumeric: 'tabular-nums', overflowWrap: 'anywhere' },
  word: { fontFamily: t.fontDisplay, fontSize: t.fs4, lineHeight: t.lhTight, fontWeight: t.fwEmph, color: t.unknownFg, fontStyle: 'italic' },
  of: { fontSize: t.fs2, color: t.fg3, fontWeight: t.fwRead },
  detail: { margin: 0, fontSize: t.fs1, color: t.fg2, overflowWrap: 'anywhere' },
});

export type MetricTileProps = {
  label: string;
  /** The observed value. null means the source gave none, which is shown as unknown, never as 0. */
  value: number | null;
  /** What the value is out of. With it the tile shows "3 of 10"; without it the value stands alone. */
  denominator?: number;
  /** Items inside the denominator whose state could not be observed. */
  unknown?: number;
  unit?: ReactNode;
  /** What the source said about itself; unavailable and denied hide the value. */
  state?: SourceState;
  freshness: FreshnessBadgeProps;
  labels?: Partial<RatioLabels>;
};

export function MetricTile({ label, value, denominator, unknown, unit, state, freshness, labels }: MetricTileProps) {
  // The word that stands in for a value that was not observed.
  const missing = formatRatio({ numerator: 0, denominator: 1, state: state === 'denied' ? 'denied' : 'unavailable' }, labels).text;
  const unknownWord = formatRatio({ numerator: 0, denominator: 1, unknown: 1 }, labels).text;
  const ratio = denominator === undefined || value === null ? undefined : formatRatio({ numerator: value, denominator, unknown, state }, labels);
  let word: string | undefined;
  if (state === 'unavailable' || state === 'denied') word = missing;
  else if (value === null) word = unknownWord;
  else if (ratio && (ratio.kind === 'unknown' || ratio.kind === 'none')) word = ratio.text;
  const unknownCount = unknown ? (labels?.unknownCount ?? defaultRatioLabels.unknownCount)(unknown) : undefined;
  return (
    // biome-ignore lint/a11y/useSemanticElements: a fieldset would bring its own border, padding and legend layout
    <div role="group" aria-label={label} data-kind={word ? 'word' : (ratio?.kind ?? 'value')} {...stylex.props(x.frame, s.tile)}>
      <p {...stylex.props(s.label)}>{label}</p>
      {word !== undefined ? (
        <span {...stylex.props(s.word)}>{word}</span>
      ) : ratio ? (
        <>
          <span aria-hidden="true" {...stylex.props(s.value)}>
            {value}
            {unit}
            <span {...stylex.props(s.of)}> / {denominator}</span>
          </span>
          <p {...stylex.props(s.detail)}>
            {ratio.text}
            {unit}
          </p>
        </>
      ) : (
        <>
          <span {...stylex.props(s.value)}>
            {value}
            {unit}
          </span>
          {unknownCount && <p {...stylex.props(s.detail)}>{unknownCount}</p>}
        </>
      )}
      <FreshnessBadge {...freshness} state={freshness.state ?? state} />
    </div>
  );
}
