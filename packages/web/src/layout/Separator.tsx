import { t } from '@moabualruz/rice-ui-tokens/tokens.stylex';
import * as stylex from '@stylexjs/stylex';
import { Separator as AriaSeparator } from 'react-aria-components';

// Separator is a React Aria separator: a hairline on the border token with role separator and its orientation, so a
// screen reader knows the content on either side is grouped apart. Decorative use passes decorative and is hidden.

const s = stylex.create({
  base: { flexShrink: 0, borderWidth: 0, margin: 0, backgroundColor: t.border },
  horizontal: { blockSize: '1px', inlineSize: '100%' },
  vertical: { inlineSize: '1px', alignSelf: 'stretch', minBlockSize: '1em' },
});

export type SeparatorProps = {
  orientation?: 'horizontal' | 'vertical';
  /** True hides the line from assistive technology when it only decorates. */
  decorative?: boolean;
};

export function Separator({ orientation = 'horizontal', decorative }: SeparatorProps) {
  const style = stylex.props(s.base, orientation === 'vertical' ? s.vertical : s.horizontal);
  if (decorative) return <div aria-hidden="true" {...style} />;
  return <AriaSeparator orientation={orientation} elementType="div" className={style.className ?? ''} />;
}
