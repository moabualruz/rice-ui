import { describeFreshness, type Freshness, type FreshnessInput, type FreshnessLabels } from '@moabualruz/rice-ui-core/status';
import { t } from '@moabualruz/rice-ui-tokens/tokens.stylex';
import type { ToneName } from '@moabualruz/rice-ui-tokens/tones';
import * as stylex from '@stylexjs/stylex';
import { Badge, x } from '../ui/kit';

// FreshnessBadge shows how old a reading is against its budget. The visible part is the state word with its
// tone glyph and the relative time; a screen reader gets one text instead: the state, the relative and the
// absolute time and the budget, so it never depends on a color or on a relative time that moves.
// Fresh uses the neutral ring on purpose: freshness says the reading is current, not that the source is healthy.

const freshnessTone: Record<Freshness, ToneName> = { fresh: 'neutral', stale: 'stale', unknown: 'unknown', partial: 'partial' };

const s = stylex.create({
  root: { display: 'inline-flex', alignItems: 'center', flexWrap: 'wrap', gap: t.sp3, maxWidth: '100%' },
  relative: { color: t.fg3, fontSize: t.fs1, fontVariantNumeric: 'tabular-nums' },
});

export type FreshnessBadgeProps = Omit<FreshnessInput, 'now'> & {
  /** The clock the age is measured against; defaults to the render time. A product ticks it to keep the text live. */
  now?: Date | number;
  labels?: Partial<FreshnessLabels>;
};

export function FreshnessBadge({ now, labels, ...input }: FreshnessBadgeProps) {
  const d = describeFreshness({ ...input, now: now ?? Date.now() }, labels);
  return (
    <span data-freshness={d.freshness} {...stylex.props(s.root)}>
      <span aria-hidden="true" title={d.label} {...stylex.props(s.root)}>
        <Badge tone={freshnessTone[d.freshness]}>{d.word}</Badge>
        <span {...stylex.props(s.relative)}>{d.relative}</span>
      </span>
      {d.iso ? (
        <time dateTime={d.iso} {...stylex.props(x.sr)}>
          {d.label}
        </time>
      ) : (
        <span {...stylex.props(x.sr)}>{d.label}</span>
      )}
    </span>
  );
}
