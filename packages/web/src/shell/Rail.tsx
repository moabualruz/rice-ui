import { t } from '@moabualruz/rice-ui-tokens/tokens.stylex';
import * as stylex from '@stylexjs/stylex';
import type { KeyboardEvent, ReactNode } from 'react';

import { IconGlyph } from '../ui/Icon';
import { x } from '../ui/kit';
import { bp } from '../ui/media.stylex';

// RailNav is the list of destinations in the shell's rail: groups with a caps heading, each destination a link with an
// optional icon and count, the current one marked aria-current="page" and drawn with the surface ring, not an accent fill
// (as Observe's rail does). The whole rail is one tab stop (the current destination, or the first): Up and Down move
// through the links, Home and End jump to the first and the last, Enter follows the link. The router is the product's:
// onNavigate receives the id and the link's href is only the fallback for open in a new tab.

const s = stylex.create({
  root: { display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: t.sp5, paddingBlock: t.sp6, paddingInline: t.sp4 },
  h: { margin: 0, marginInline: t.sp4, marginBlockEnd: t.sp3 },
  list: { listStyle: 'none', margin: 0, padding: 0, display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: t.sp1 },
  link: {
    display: 'flex',
    alignItems: 'center',
    gap: t.sp4,
    minHeight: '32px',
    minWidth: 0,
    paddingInline: t.sp4,
    borderRadius: t.rMd,
    color: { default: t.fg2, [bp.hover]: { default: t.fg2, ':hover': t.fg } },
    backgroundColor: { default: 'transparent', [bp.hover]: { default: 'transparent', ':hover': t.surface2 } },
    boxShadow: { default: 'none', [bp.hover]: { default: 'none', ':hover': `inset 0 0 0 1px ${t.border}` } },
    textDecorationLine: 'none',
    cursor: 'pointer',
    outlineStyle: { default: 'none', ':focus-visible': 'solid' },
    outlineWidth: '2px',
    outlineOffset: '-2px',
    outlineColor: t.focus,
    transitionProperty: 'background-color, color, box-shadow',
    transitionDuration: t.durFast,
  },
  on: {
    color: t.fg,
    backgroundColor: t.accentSoft,
    fontWeight: t.fwEmph,
    borderInlineStartWidth: '3px',
    borderInlineStartStyle: 'solid',
    borderInlineStartColor: t.accent,
    boxShadow: `${t.shadow1}, inset 0 0 0 1px ${t.borderStrong}`,
  },
  name: { flexGrow: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
  icon: { color: t.fg3 },
  iconOn: { color: t.accentText },
});

export type RailItem = { id: string; label: string; icon?: string; count?: number | string; href?: string };
export type RailGroup = { id: string; title: string; items: RailItem[] };

export type RailNavProps = {
  groups: RailGroup[];
  currentId?: string;
  onNavigate?: (id: string) => void;
  /** Content above the groups (a scope picker). */
  header?: ReactNode;
};

export function RailNav({ groups, currentId, onNavigate, header }: RailNavProps) {
  const all = groups.flatMap((g) => g.items);
  const tab = all.some((i) => i.id === currentId) ? currentId : all[0]?.id;
  const move = (e: KeyboardEvent<HTMLElement>) => {
    const links = [...e.currentTarget.querySelectorAll<HTMLAnchorElement>('a[data-rail-link]')];
    const at = links.indexOf(document.activeElement as HTMLAnchorElement);
    const to: Record<string, number> = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: links.length - 1 };
    if (!(e.key in to) || at < 0) return;
    e.preventDefault();
    links[Math.max(0, Math.min(links.length - 1, to[e.key] as number))]?.focus();
  };
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: the keydown handler only moves focus among the links inside it
    <div {...stylex.props(s.root)} onKeyDown={move}>
      {header}
      {groups.map((g) => (
        <div key={g.id}>
          <h2 id={`rice-rail-${g.id}`} {...stylex.props(x.caps, s.h)}>
            {g.title}
          </h2>
          <ul aria-labelledby={`rice-rail-${g.id}`} {...stylex.props(s.list)}>
            {g.items.map((item) => (
              <li key={item.id}>
                <a
                  data-rail-link=""
                  href={item.href ?? `#/${encodeURIComponent(item.id)}`}
                  tabIndex={tab === item.id ? 0 : -1}
                  aria-current={currentId === item.id ? 'page' : undefined}
                  onClick={(e) => {
                    if (!onNavigate || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
                    e.preventDefault();
                    onNavigate(item.id);
                  }}
                  {...stylex.props(s.link, currentId === item.id && s.on)}
                >
                  {item.icon ? <IconGlyph name={item.icon} size={15} xstyle={currentId === item.id ? s.iconOn : s.icon} /> : null}
                  <span {...stylex.props(s.name)}>{item.label}</span>
                  {item.count !== undefined ? <span {...stylex.props(x.n)}>{item.count}</span> : null}
                </a>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}
