import * as stylex from '@stylexjs/stylex';

import { t } from '../tokens/tokens.stylex';
import { bp } from '../ui/media.stylex';
import { Icon } from '../ui/Icon';
import { x } from '../ui/kit';

// Rail is the design's left .rail: the scope tree (All workspaces, each Workspace with a twisty over its
// Repositories, kind badges and open-work counts), then the nav groups with an icon and a count per
// entry. The active scope and page take surface-2 with an inset border-strong ring, not an accent fill.
// Under 900px the rail is an overlay the top bar's menu opens.

const s = stylex.create({
  rail: {
    overflow: 'auto',
    minHeight: 0,
    minWidth: 0,
    paddingTop: t.sp6,
    paddingBottom: t.sp6,
    paddingInline: t.sp4,
    display: 'flex',
    flexDirection: 'column',
    backgroundColor: t.bg,
    position: { default: 'static', [bp.narrow]: 'fixed' },
    insetInlineStart: 0,
    top: { default: 'auto', [bp.narrow]: t.topH },
    bottom: 0,
    width: { default: 'auto', [bp.narrow]: 'min(300px, 88vw)' },
    zIndex: { default: 'auto', [bp.narrow]: 31 },
    boxShadow: { default: 'none', [bp.narrow]: t.shadow3 },
    transform: { default: 'none', [bp.narrow]: 'translateX(-105%)' },
    transitionProperty: 'transform',
    transitionDuration: t.durBase,
    transitionTimingFunction: t.easeOut,
  },
  open: { transform: 'none' },
  h: { marginTop: t.sp7, marginBottom: t.sp3, marginInline: t.sp4 },
  first: { marginTop: 0 },
  list: { listStyle: 'none', margin: 0, padding: 0 },
  tn: { display: 'flex', alignItems: 'center', gap: t.sp1 },
  indent: { paddingInlineStart: '16px' },
  tw: {
    width: '22px',
    height: '30px',
    display: 'grid',
    placeItems: 'center',
    borderWidth: 0,
    padding: 0,
    backgroundColor: 'transparent',
    borderRadius: t.rSm,
    color: t.fg3,
    flexShrink: 0,
    cursor: 'pointer',
  },
  leaf: { visibility: 'hidden', cursor: 'default' },
  chev: { transitionProperty: 'transform', transitionDuration: t.durFast, transitionTimingFunction: t.easeOut },
  chevOpen: { transform: 'rotate(90deg)' },
  pick: {
    flexGrow: 1,
    minWidth: 0,
    display: 'flex',
    alignItems: 'center',
    gap: t.sp4,
    minHeight: '32px',
    paddingBlock: 0,
    paddingInline: t.sp4,
    borderWidth: 0,
    borderRadius: t.rMd,
    backgroundColor: { default: 'transparent', [bp.hover]: { default: 'transparent', ':hover': t.surface2 } },
    color: { default: t.fg2, [bp.hover]: { default: t.fg2, ':hover': t.fg } },
    textAlign: 'start',
    textDecoration: 'none',
    fontFamily: 'inherit',
    fontSize: 'inherit',
    cursor: 'pointer',
  },
  on: { color: t.fg, backgroundColor: t.surface2, fontWeight: t.fwEmph, boxShadow: `inset 0 0 0 1px ${t.borderStrong}` },
  nm: { flexGrow: 1, minWidth: 0, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' },
  kb: {
    fontSize: '9.5px',
    letterSpacing: t.trackCaps,
    fontWeight: t.fwAnnounce,
    paddingBlock: '1px',
    paddingInline: '5px',
    borderRadius: t.rXs,
    color: t.fg2,
    boxShadow: `inset 0 0 0 1px ${t.borderStrong}`,
    flexShrink: 0,
  },
  kbRepo: { color: t.fg3, boxShadow: `inset 0 0 0 1px ${t.border}` },
  navIcon: { color: t.fg3 },
});

export type ScopeRow = { id: string; title: string; kind: string; level: number };
export type NavEntry = { id: string; label: string; group: string; icon: string; count?: number; kind?: string };

const BADGE: Record<string, string> = { Workspace: 'WS', Repository: 'REPO' };

// treeKeys is the ARIA tree keyboard model: arrows and Home/End move focus between rows, Right opens
// and Left closes a Workspace, Enter or Space chooses the focused row.
function treeKeys(e: React.KeyboardEvent<HTMLElement>, toggle: (id: string, open?: boolean) => void) {
  const items = [...e.currentTarget.querySelectorAll<HTMLElement>('[role="treeitem"]')];
  const i = items.indexOf(document.activeElement as HTMLElement);
  const moves: Record<string, number> = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: items.length - 1 };
  const cur = items[i];
  if (e.key in moves) items[Math.max(0, Math.min(moves[e.key], items.length - 1))].focus();
  else if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft') && cur?.hasAttribute('aria-expanded')) toggle(cur.dataset.scope!, e.key === 'ArrowRight');
  else if ((e.key === 'Enter' || e.key === ' ') && cur) cur.click();
  else return;
  e.preventDefault();
}

export function Rail({
  open,
  tree,
  scope,
  counts,
  expanded,
  onToggle,
  onScope,
  nav,
  groups,
  view,
  onGo,
}: {
  open: boolean;
  tree: ScopeRow[];
  scope: string;
  counts: Record<string, number>;
  expanded: Set<string>;
  onToggle: (id: string, open?: boolean) => void;
  onScope: (id: string) => void;
  nav: NavEntry[];
  groups: string[];
  view: string;
  onGo: (id: string) => void;
}) {
  // A Repository row shows while its Workspace is expanded; a row with no Workspace above it always.
  let hidden = false;
  const rows = tree.filter((r) => {
    if (r.level <= 2) hidden = r.kind === 'Workspace' && !expanded.has(r.id);
    return r.level < 3 || !hidden;
  });
  // The one tabbable tree row: the chosen scope, or All workspaces when it is not listed.
  const tabbable = rows.some((r) => r.id === scope) ? scope : '';
  const hasKids = (i: number) => (tree[tree.indexOf(rows[i]) + 1]?.level ?? 0) > rows[i].level;

  return (
    <nav id="rail" aria-label="Scope and navigation" {...stylex.props(s.rail, open && s.open)}>
      <h2 {...stylex.props(x.caps, s.h, s.first)}>Scope</h2>
      <ul role="tree" aria-label="Workspace and repository" {...stylex.props(s.list)} onKeyDown={(e) => treeKeys(e, onToggle)}>
        {rows.map((r, i) => {
          const kids = r.kind === 'Workspace' && hasKids(i);
          const isOpen = expanded.has(r.id);
          return (
            <li key={r.id || '*'} role="none" {...stylex.props(s.tn, r.level === 3 && s.indent)}>
              <button
                type="button"
                tabIndex={-1}
                aria-label={kids ? `${isOpen ? 'Collapse' : 'Expand'} ${r.title}` : undefined}
                aria-hidden={kids ? undefined : true}
                onClick={kids ? () => onToggle(r.id) : undefined}
                {...stylex.props(s.tw, !kids && s.leaf)}
              >
                <Icon name="i-chev" size={12} xstyle={[s.chev, isOpen && s.chevOpen]} />
              </button>
              <div
                role="treeitem"
                data-scope={r.id}
                aria-level={r.level}
                aria-selected={scope === r.id}
                aria-expanded={kids ? isOpen : undefined}
                tabIndex={tabbable === r.id ? 0 : -1}
                onClick={() => onScope(r.id)}
                {...stylex.props(s.pick, scope === r.id && s.on)}
              >
                <span {...stylex.props(s.nm)}>{r.title}</span>
                <span {...stylex.props(s.kb, r.kind === 'Repository' && s.kbRepo)}>{BADGE[r.kind] ?? 'ALL'}</span>
                {counts[r.id] !== undefined && <span {...stylex.props(x.n)}>{counts[r.id]}</span>}
              </div>
            </li>
          );
        })}
      </ul>
      {/* As the design's .rail-h:first-child, the first nav heading sits right under the tree. */}
      {groups.map((g, gi) => (
        <div key={g} role="group" aria-label={g}>
          <h2 {...stylex.props(x.caps, s.h, gi === 0 && s.first)}>{g}</h2>
          <ul {...stylex.props(s.list)}>
            {nav
              .filter((n) => n.group === g)
              .map((n) => (
                <li key={n.id}>
                  <a
                    href={`#/${encodeURIComponent(n.id)}`}
                    aria-current={view === n.id ? 'page' : undefined}
                    data-kind={n.kind}
                    onClick={(e) => {
                      e.preventDefault();
                      onGo(n.id);
                    }}
                    {...stylex.props(s.pick, view === n.id && s.on)}
                  >
                    <Icon name={n.icon} size={15} xstyle={s.navIcon} />
                    <span {...stylex.props(s.nm)}>{n.label}</span>
                    {n.count !== undefined && <span {...stylex.props(x.n)}>{n.count}</span>}
                  </a>
                </li>
              ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}
