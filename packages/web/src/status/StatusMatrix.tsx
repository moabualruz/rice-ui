import type { StatusMatrixItem as CoreItem } from '@moabualruz/rice-ui-core/status';
import { t } from '@moabualruz/rice-ui-tokens/tokens.stylex';
import * as stylex from '@stylexjs/stylex';
import type { ReactNode } from 'react';
import { Badge } from '../ui/kit';

// StatusMatrix lays several statuses side by side, each with its own label, tone, word and detail. It never
// folds them into one: completeness, the policy result and an advisory (CB-02), or a forge approval, a Rice
// policy result and coverage (CB-09), stay three statements from three authorities. A product names the rows;
// the component has no aggregate prop and renders no combined mark. To fold statuses use aggregateStatus from core.

const s = stylex.create({
  grid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 14rem), 1fr))', gap: t.sp5, margin: 0 },
  cell: {
    display: 'grid',
    alignContent: 'start',
    gap: t.sp3,
    minWidth: 0,
    margin: 0,
    padding: t.sp4,
    borderRadius: t.rMd,
    backgroundColor: t.surface,
    boxShadow: `${t.shadow1}, inset 0 0 0 1px ${t.border}`,
  },
  term: { fontSize: t.fs1, color: t.fg3, letterSpacing: t.trackCaps, textTransform: 'uppercase', fontWeight: t.fwEmph, overflowWrap: 'anywhere' },
  def: { margin: 0, display: 'grid', gap: t.sp3, justifyItems: 'start', minWidth: 0 },
  detail: { color: t.fg2, fontSize: t.fs1, overflowWrap: 'anywhere' },
});

export type StatusMatrixItem = CoreItem<ReactNode>;

export type StatusMatrixProps = {
  /** Names the group for assistive technology; required. */
  'aria-label': string;
  items: StatusMatrixItem[];
};

export function StatusMatrix({ items, ...rest }: StatusMatrixProps) {
  return (
    // biome-ignore lint/a11y/useSemanticElements: a fieldset would bring its own border, padding and legend layout
    <div role="group" aria-label={rest['aria-label']}>
      <dl {...stylex.props(s.grid)}>
        {items.map((item) => (
          <div key={item.id} data-status-id={item.id} {...stylex.props(s.cell)}>
            <dt {...stylex.props(s.term)}>{item.label}</dt>
            <dd {...stylex.props(s.def)}>
              <Badge tone={item.tone}>{item.word}</Badge>
              {item.detail && <span {...stylex.props(s.detail)}>{item.detail}</span>}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
