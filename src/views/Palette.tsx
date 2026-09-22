import * as stylex from '@stylexjs/stylex';
import { Command } from 'cmdk';
import { useEffect, useState } from 'react';

import { type Item } from '../lib/api';
import { color, space, text, font, radius } from '../tokens/tokens.stylex';

// A command is one navigable/executable entry in the palette. run() performs the action (navigate to a
// screen, run an op); label is what the user types against.
export type PaletteCommand = { id: string; label: string; run: () => void };

const s = stylex.create({
  overlay: {
    position: 'fixed',
    inset: 0,
    backgroundColor: 'rgba(0,0,0,0.4)',
    display: 'flex',
    alignItems: 'flex-start',
    justifyContent: 'center',
    paddingTop: '12vh',
    zIndex: 50,
  },
  panel: {
    width: '32rem',
    maxWidth: '90vw',
    backgroundColor: color.surface,
    color: color.fg,
    borderWidth: '1px',
    borderStyle: 'solid',
    borderColor: color.line,
    borderRadius: radius.md,
    fontFamily: font.sans,
    overflow: 'hidden',
  },
  input: {
    width: '100%',
    boxSizing: 'border-box',
    padding: space.s3,
    fontSize: text.bodySize,
    fontFamily: font.sans,
    backgroundColor: color.bg,
    color: color.fg,
    borderWidth: 0,
    borderBottomWidth: '1px',
    borderBottomStyle: 'solid',
    borderBottomColor: color.line,
    outline: 'none',
  },
  list: { maxHeight: '18rem', overflowY: 'auto', padding: space.s2 },
  item: {
    padding: space.s2,
    paddingInline: space.s3,
    fontSize: text.bodySmSize,
    borderRadius: radius.sm,
    cursor: 'pointer',
    backgroundColor: { default: 'transparent', ':hover': color.bg },
  },
  empty: { padding: space.s3, fontSize: text.bodySmSize, color: color.muted },
  meta: { color: color.muted, marginInlineStart: space.s2, fontFamily: font.mono },
});

// Palette is the cmdk command palette. It is controlled (open/onOpenChange) so a test drives it with no
// keyboard, and App binds Cmd/Ctrl+K to it. Selecting a command runs it and closes.
export function Palette({
  open,
  onOpenChange,
  commands,
  search,
  onPick,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  commands: PaletteCommand[];
  // search finds items as the user types (ADR-0008: the palette is wired to the search op); onPick
  // opens the chosen one.
  search?: (q: string) => Promise<Item[]>;
  onPick?: (id: string) => void;
}) {
  const [query, setQuery] = useState('');
  const [items, setItems] = useState<Item[]>([]);

  useEffect(() => {
    if (!open) setQuery('');
  }, [open]);

  useEffect(() => {
    if (!search || !query.trim()) {
      setItems([]);
      return;
    }
    let live = true; // drop a slower, older response that lands after a newer query
    search(query)
      .then((r) => live && setItems(r))
      .catch(() => live && setItems([]));
    return () => {
      live = false;
    };
  }, [query, search]);

  if (!open) return null;
  return (
    <div {...stylex.props(s.overlay)} onClick={() => onOpenChange(false)}>
      <div onClick={(e) => e.stopPropagation()}>
        <Command {...stylex.props(s.panel)} label="Command palette">
          <Command.Input
            {...stylex.props(s.input)}
            placeholder="Jump to a screen, run an operation, or find an item..."
            value={query}
            onValueChange={setQuery}
            autoFocus
          />
          <Command.List {...stylex.props(s.list)}>
            <Command.Empty {...stylex.props(s.empty)}>No matching commands or items.</Command.Empty>
            {commands.map((c) => (
              <Command.Item
                key={c.id}
                value={c.label}
                {...stylex.props(s.item)}
                onSelect={() => {
                  c.run();
                  onOpenChange(false);
                }}
              >
                {c.label}
              </Command.Item>
            ))}
            {items.length > 0 && (
              <Command.Group heading="Items">
                {items.map((it) => (
                  <Command.Item
                    key={it.id}
                    value={`item ${it.id}`}
                    keywords={[query]}
                    {...stylex.props(s.item)}
                    onSelect={() => {
                      onPick?.(it.id);
                      onOpenChange(false);
                    }}
                  >
                    <span>{it.title}</span>
                    <span {...stylex.props(s.meta)}>
                      {it.kind} {it.id}
                    </span>
                  </Command.Item>
                ))}
              </Command.Group>
            )}
          </Command.List>
        </Command>
      </div>
    </div>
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
