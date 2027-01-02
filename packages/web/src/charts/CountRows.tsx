import { countRows } from '@moabualruz/rice-ui-core/charts';
import type { CountRowsProps } from '@moabualruz/rice-ui-core/contracts';
import { useI18n } from '@moabualruz/rice-ui-core/i18n';
import { t } from '@moabualruz/rice-ui-tokens/tokens.stylex';
import * as stylex from '@stylexjs/stylex';

export type { CountRowsProps } from '@moabualruz/rice-ui-core/contracts';

const s = stylex.create({
  root: { display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: t.sp2, fontSize: t.fs1, color: t.fg2 },
  caption: { display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: t.sp1, overflowWrap: 'anywhere', fontVariantNumeric: 'tabular-nums' },
  track: { display: 'flex', height: '6px', borderRadius: t.rSm, overflow: 'hidden', backgroundColor: t.surfaceSunk },
  // Forced colors would paint the bar like the page; its accent token is already a system color there.
  fill: { backgroundColor: t.accent, forcedColorAdjust: 'none' },
});

export function CountRows(props: CountRowsProps) {
  const rows = countRows(props, useI18n().locale);
  if (!rows.length) return null;
  return (
    <div {...stylex.props(s.root)}>
      {rows.map(({ label, value, text, width }, index) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: rows are positional and localized labels can repeat
        <div key={index} role="img" aria-label={text}>
          <div {...stylex.props(s.caption)}>
            <bdi>{label}</bdi>
            <bdi>{value}</bdi>
          </div>
          <div aria-hidden="true" {...stylex.props(s.track)}>
            <div data-fill="" {...stylex.props(s.fill)} style={{ width }} />
          </div>
        </div>
      ))}
    </div>
  );
}
