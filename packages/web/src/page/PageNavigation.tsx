import type { PageNavigationProps } from '@moabualruz/rice-ui-core/contracts';
import { t } from '@moabualruz/rice-ui-tokens/tokens.stylex';
import * as stylex from '@stylexjs/stylex';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';

import { bp } from '../ui/media.stylex';

// PageNavigation selects one of a page's named views with a toolbar of toggle buttons; the caller keeps its single
// visible content owner, so there are no tab panels (Tabs owns panels; Seg filters a list). One tab stop, Arrow Left and
// Arrow Right (mirrored in right-to-left), Home and End move focus without changing the view; Enter or Space picks it.
// The native renderer (packages/native/src/page/PageNavigation.tsx) takes the same props.

// PageNavigation takes the shared contract from @moabualruz/rice-ui-core/contracts (docs/STANDARD.md).
export type { PageNavigationProps, PageView } from '@moabualruz/rice-ui-core/contracts';

const s = stylex.create({
  toolbar: {
    display: 'inline-flex',
    width: 'fit-content',
    maxWidth: '100%',
    flexWrap: 'wrap',
    gap: t.sp1,
    padding: '3px',
    borderRadius: t.rMd,
    backgroundColor: t.surfaceSunk,
    boxShadow: `inset 0 0 0 1px ${t.border}`,
  },
  view: {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: t.sp2,
    minBlockSize: '32px',
    minInlineSize: t.targetMin,
    paddingInline: t.sp5,
    borderWidth: 0,
    borderRadius: t.rSm,
    backgroundColor: { default: 'transparent', [bp.hover]: { default: 'transparent', ':hover': t.surface2 } },
    boxShadow: { default: 'none', [bp.hover]: { default: 'none', ':hover': `inset 0 0 0 1px ${t.border}` } },
    color: { default: t.fg2, [bp.hover]: { default: t.fg2, ':hover': t.fg } },
    fontFamily: 'inherit',
    fontSize: 'inherit',
    fontWeight: t.fwEmph,
    overflowWrap: 'anywhere',
    cursor: 'pointer',
    outlineStyle: { default: 'none', ':focus-visible': 'solid' },
    outlineWidth: '2px',
    outlineOffset: '2px',
    outlineColor: t.focus,
    transitionProperty: 'background-color, color, box-shadow',
    transitionDuration: t.durFast,
  },
  selected: {
    backgroundColor: { default: t.surface, [bp.hover]: { default: t.surface, ':hover': t.surface } },
    boxShadow: `${t.shadow1}, inset 0 0 0 1px ${t.borderStrong}, inset 0 -2px 0 0 ${t.accent}`,
    color: t.fg,
    textDecorationLine: { default: 'none', '@media (forced-colors: active)': 'underline' },
  },
});

export function PageNavigation({ label, value, views, onChange, focusOnMount = false }: PageNavigationProps) {
  const buttons = useRef(new Map<string, HTMLButtonElement>());
  const [tabStop, setTabStop] = useState(value);
  const tab = views.some((view) => view.id === tabStop) ? tabStop : (views.find((view) => view.id === value)?.id ?? views[0]?.id);
  const initial = useRef(focusOnMount ? value : null);
  // Focus once on mount only, to the value it mounted with.
  useLayoutEffect(() => {
    if (initial.current !== null) buttons.current.get(initial.current)?.focus();
  }, []);
  useEffect(() => setTabStop(value), [value]);
  return (
    <nav aria-label={label}>
      <div role="toolbar" aria-label={label} aria-orientation="horizontal" {...stylex.props(s.toolbar)}>
        {views.map((view, index) => (
          <button
            key={view.id}
            type="button"
            ref={(node) => {
              if (node) buttons.current.set(view.id, node);
              else buttons.current.delete(view.id);
            }}
            data-testid={view.testID}
            aria-pressed={value === view.id}
            tabIndex={tab === view.id ? 0 : -1}
            onFocus={() => setTabStop(view.id)}
            onClick={() => onChange(view.id)}
            onKeyDown={(event) => {
              const rtl = getComputedStyle(event.currentTarget).direction === 'rtl';
              let next: number;
              if (event.key === 'Home') next = 0;
              else if (event.key === 'End') next = views.length - 1;
              else if (event.key === 'ArrowRight') next = (index + (rtl ? -1 : 1) + views.length) % views.length;
              else if (event.key === 'ArrowLeft') next = (index + (rtl ? 1 : -1) + views.length) % views.length;
              else return;
              event.preventDefault();
              // Moving focus never changes the visible view or discards a draft.
              const target = views[next];
              if (target) buttons.current.get(target.id)?.focus();
            }}
            {...stylex.props(s.view, value === view.id && s.selected)}
          >
            {view.label}
          </button>
        ))}
      </div>
    </nav>
  );
}
