import * as stylex from '@stylexjs/stylex';
import { Command } from 'cmdk';
import { useEffect, useRef, useState } from 'react';

import { type Item } from '../lib/api';
import { shortId } from '../lib/status';
import { useLoad } from '../lib/useLoad';
import { t } from '../tokens/tokens.stylex';
import { Icon, kindIcon } from '../ui/Icon';

// A command is one navigable/executable entry in the palette. run() performs the action (navigate to a
// screen, run an op); label is what the user types against.
export type PaletteCommand = { id: string; label: string; run: () => void };
// A scope is a tree row the palette can switch to (a Workspace or Repository, or All workspaces).
export type PaletteScope = { id: string; title: string; kind: string };

// The design's command palette (dialog.pal): a scrim, one rounded panel with the search field, the
// results in groups (Items from the search op, Scopes, People, Go to), each row a name with its group
// label right-aligned, the keyboard-selected row marked, and the hint footer.
const s = stylex.create({
  overlay: { position: 'fixed', inset: 0, backgroundColor: t.scrim, zIndex: 40 },
  content: { position: 'fixed', top: '12vh', left: '50%', transform: 'translateX(-50%)', zIndex: 41 },
  panel: {
    width: 'min(620px, 92vw)',
    backgroundColor: t.surface,
    color: t.fg,
    borderRadius: t.rXl,
    boxShadow: t.shadow3,
    overflow: 'hidden',
  },
  input: {
    width: '100%',
    height: '54px',
    borderWidth: 0,
    borderBottomWidth: '1px',
    borderBottomStyle: 'solid',
    borderBottomColor: t.border,
    backgroundColor: 'transparent',
    color: t.fg,
    paddingBlock: 0,
    paddingInline: t.sp7,
    fontFamily: 'inherit',
    fontSize: t.fs3,
    outline: 'none',
  },
  list: { maxHeight: '380px', overflowY: 'auto', padding: t.sp2 },
  group: { color: t.fg3 },
  item: {
    display: 'flex',
    alignItems: 'center',
    gap: t.sp5,
    minHeight: '40px',
    paddingBlock: 0,
    paddingInline: t.sp5,
    borderRadius: t.rLg,
    cursor: 'pointer',
    color: t.fg,
  },
  on: { backgroundColor: t.surface2, boxShadow: `inset 0 0 0 1px ${t.borderStrong}` },
  icon: { color: t.fg3 },
  nm: { flexGrow: 1, minWidth: 0, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' },
  g: { fontSize: t.fs1, color: t.fg3, whiteSpace: 'nowrap' },
  empty: { paddingBlock: t.sp6, paddingInline: t.sp5, fontSize: t.fs2, color: t.fg2 },
  foot: {
    display: 'flex',
    gap: t.sp6,
    paddingBlock: t.sp4,
    paddingInline: t.sp7,
    borderTopWidth: '1px',
    borderTopStyle: 'solid',
    borderTopColor: t.border,
    fontSize: t.fs1,
    color: t.fg3,
  },
  hint: { display: 'inline-flex', gap: t.sp3, alignItems: 'center' },
});

// Palette is the cmdk command palette in cmdk's Radix dialog: a named modal (role=dialog) that traps
// focus, closes on Esc or an outside click, and returns focus where it was. It is controlled
// (open/onOpenChange) so a test drives it with no keyboard; App binds '/' and Cmd/Ctrl+K to it.
// Picking a row runs it and closes. The theme lives on <html>, so the portal takes it wherever it lands.
export function Palette({
  open,
  onOpenChange,
  commands,
  search,
  onPick,
  scopes = [],
  onScope,
  suggest,
  reload = 0,
  onSeeAll,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  commands: PaletteCommand[];
  // search finds items as the user types (ADR-0008: the palette is wired to the search op); onPick
  // opens the chosen one.
  search?: (q: string) => Promise<Item[]>;
  onPick?: (it: Item) => void;
  scopes?: PaletteScope[];
  onScope?: (id: string) => void;
  // suggest lists items to show before anything is typed (the design opens on the ready work).
  suggest?: () => Promise<Item[]>;
  reload?: number;
  // onSeeAll opens the search results page for the typed query (the last row of Items).
  onSeeAll?: (q: string) => void;
}) {
  const [query, setQuery] = useState('');
  const request = useRef(0);
  const items = useLoad(
    () => {
      const n = ++request.current;
      const result = !open ? undefined : query.trim() ? search?.(query) : suggest?.().then((r) => r.slice(0, 8));
      return result?.then((items) => {
        // Keep Palette's latest-request rule while useLoad retains accepted rows during recovery.
        if (n !== request.current) throw new Error('palette request superseded');
        return items;
      });
    },
    [query, search, suggest, open, reload],
    true,
    [query, search, suggest, open],
  ).data ?? [];
  const [value, setValue] = useState('');
  // Radix returns focus only to a Dialog.Trigger; the palette opens from a hotkey or any button, so it
  // remembers what had focus and puts it back on close.
  const opener = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (open) {
      opener.current = document.activeElement as HTMLElement | null;
      return;
    }
    setQuery('');
    opener.current?.focus();
    opener.current = null;
  }, [open]);

  // New results start the selection on their first item, as the design opens with the first row marked.
  useEffect(() => {
    const first = items.find((it) => it.kind !== 'Person' && it.kind !== 'Team');
    if (first) setValue(`item ${first.id}`);
  }, [items]);

  const done = (f: () => void) => () => {
    f();
    onOpenChange(false);
  };
  const people = items.filter((it) => it.kind === 'Person' || it.kind === 'Team');
  const work = items.filter((it) => it.kind !== 'Person' && it.kind !== 'Team');
  // The marked row is the keyboard selection, or the first row until the arrows move it.
  const q = query.trim();
  const seeAll = onSeeAll && q ? `all ${q}` : null;
  const keys = [...work.map((it) => `item ${it.id}`), ...(seeAll ? [seeAll] : []), ...(onScope ? scopes.map((sc) => `scope ${sc.title} ${sc.id}`) : []), ...people.map((it) => `person ${it.id}`), ...commands.map((c) => c.label)];
  const selected = keys.includes(value) ? value : (keys[0] ?? '');
  const row = (key: string, icon: string, name: string, group: string, onSelect: () => void, keywords?: string[]) => (
    // cmdk keeps an item's keywords from its first render while its value is unchanged, so a row the server
    // matched is keyed by the query too: it remounts with the query as its keyword instead of a stale one.
    <Command.Item key={keywords ? `${key} ${query}` : key} value={key} keywords={keywords} onSelect={onSelect} {...stylex.props(s.item, selected === key && s.on)}>
      <Icon name={icon} xstyle={s.icon} />
      <span {...stylex.props(s.nm)}>{name}</span>
      <span {...stylex.props(s.g)}>{group}</span>
    </Command.Item>
  );

  return (
    <Command.Dialog
      open={open}
      onOpenChange={onOpenChange}
      label="Command palette"
      value={value}
      onValueChange={setValue}
      overlayClassName={stylex.props(s.overlay).className}
      contentClassName={stylex.props(s.content).className}
      {...stylex.props(s.panel)}
    >
      <Command.Input {...stylex.props(s.input)} placeholder="Search items, repos, people, or go to a view" value={query} onValueChange={setQuery} autoFocus />
      <Command.List {...stylex.props(s.list)}>
        <Command.Empty {...stylex.props(s.empty)}>No match. Try an id like iss:138, a title word, or a repository name.</Command.Empty>
        {(work.length > 0 || seeAll) && (
          <Command.Group heading="Items" {...stylex.props(s.group)}>
            {work.map((it) => row(`item ${it.id}`, kindIcon(it.kind), it.title, `${it.kind} · ${shortId(it.id)}${it.repository ? ` · ${it.repository}` : ''}`, done(() => onPick?.(it)), [query]))}
            {seeAll && row(seeAll, 'i-search', `See all results for "${q}"`, 'Search', done(() => onSeeAll?.(q)), [query])}
          </Command.Group>
        )}
        {scopes.length > 0 && onScope && (
          <Command.Group heading="Scopes" {...stylex.props(s.group)}>
            {scopes.map((sc) => row(`scope ${sc.title} ${sc.id}`, kindIcon(sc.kind || 'Workspace'), sc.title, sc.kind || 'Everything', done(() => onScope(sc.id))))}
          </Command.Group>
        )}
        {people.length > 0 && (
          <Command.Group heading="People" {...stylex.props(s.group)}>
            {people.map((it) => row(`person ${it.id}`, 'k-Person', it.title, it.kind, done(() => onPick?.(it)), [query]))}
          </Command.Group>
        )}
        <Command.Group heading="Go to" {...stylex.props(s.group)}>
          {commands.map((c) => row(c.label, 'i-chev', c.label, 'View', done(c.run)))}
        </Command.Group>
      </Command.List>
      <footer {...stylex.props(s.foot)}>
        <span {...stylex.props(s.hint)}>
          <kbd>{'↑'}</kbd>
          <kbd>{'↓'}</kbd> move
        </span>
        <span {...stylex.props(s.hint)}>
          <kbd>Enter</kbd> open
        </span>
        <span {...stylex.props(s.hint)}>
          <kbd>Esc</kbd> close
        </span>
      </footer>
    </Command.Dialog>
  );
}

// usePaletteHotkey binds Cmd/Ctrl+K to toggle the palette open. Returns nothing; call in App.
export function usePaletteHotkey(setOpen: (fn: (o: boolean) => boolean) => void) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [setOpen]);
}
