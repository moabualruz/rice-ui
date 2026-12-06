import type { ScrollRegionProps } from '@moabualruz/rice-ui-core/contracts';
import { t } from '@moabualruz/rice-ui-tokens/tokens.stylex';
import * as stylex from '@stylexjs/stylex';
import type { RefObject } from 'react';

import { useScrollFocus } from '../overlays/useScrollFocus';

// ScrollRegion is a capped, labelled region: past maxHeight the box scrolls, and it takes keyboard focus so a keyboard
// user can scroll it too. With a role (a floating listbox or radio group) the role and the name stay on the scrolling
// box. The native renderer (packages/native/src/page/ScrollRegion.tsx) nests a ScrollView instead.

// ScrollRegion takes the shared contract from @moabualruz/rice-ui-core/contracts (docs/STANDARD.md).
export type { ScrollRegionProps } from '@moabualruz/rice-ui-core/contracts';

const s = stylex.create({
  cap: (maxHeight: number) => ({
    maxBlockSize: maxHeight,
    overflowY: 'auto',
    minWidth: 0,
    borderRadius: t.rSm,
    outlineStyle: { default: 'none', ':focus-visible': 'solid' },
    outlineWidth: '2px',
    outlineOffset: '-2px',
    outlineColor: t.focus,
  }),
});

export function ScrollRegion({ label, maxHeight, element = 'section', role, children, testID }: ScrollRegionProps) {
  const scroll = useScrollFocus<HTMLElement>();
  const props = { role, 'aria-label': label, 'data-testid': testID, ...scroll, ...stylex.props(s.cap(maxHeight)) };
  if (element === 'article') return <article {...props}>{children}</article>;
  if (element === 'div')
    return (
      <div {...props} ref={scroll.ref as RefObject<HTMLDivElement | null>}>
        {children}
      </div>
    );
  return <section {...props}>{children}</section>;
}
