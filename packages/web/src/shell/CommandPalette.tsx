import {
  arrangePalette,
  createPaletteSearch,
  defaultPaletteLabels,
  formatShortcut,
  type PaletteItem,
  type PaletteLabels,
  type PaletteSearchState,
  type PaletteSection,
  type Platform,
  paletteRowCount,
} from '@moabualruz/rice-ui-core/shell';
import { t } from '@moabualruz/rice-ui-tokens/tokens.stylex';
import * as stylex from '@stylexjs/stylex';
import { type ReactNode, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { Autocomplete, Dialog, Header, Input, ListBox, ListBoxItem, ListBoxSection, Modal, ModalOverlay, SearchField } from 'react-aria-components';
import { useScrollFocus } from '../overlays/useScrollFocus';
import { IconGlyph } from '../ui/Icon';
import { Kbd, x } from '../ui/kit';

// CommandPalette is the product's quick finder and command runner (ticket rice-ui-v1/17): one dialog with a search field
// over a list of rows in sections, opened with Mod+K (the shortcut registry binds it; see useCommandPalette).
//
// Built on React Aria Components' Autocomplete with a ListBox (the prototype of the ticket): the input keeps focus while
// the arrows move through the rows (virtual focus), Enter runs the marked row, Escape closes and the focus returns to what
// opened it. cmdk 1.1.1 was the fallback "only if the prototype fails a stated criterion"; it did not (see docs/shell.md).
//
// What the palette itself does, on top of React Aria:
// - sections and ranking come from the headless model (@moabualruz/rice-ui-core/shell: arrangePalette), so web and native
//   rank the same way; with no query it shows recent items first and a trimmed list per section;
// - a server search (the `search` prop) is debounced, the newest request wins, an older one is aborted, and the state is
//   spoken: Searching, N results, No match, or the failure (an alert);
// - each row shows the product's own keyboard hint, formatted for the platform ("Ctrl+K" or the Command symbol).

const s = stylex.create({
  overlay: {
    position: 'fixed',
    inset: 0,
    zIndex: 70,
    display: 'flex',
    justifyContent: 'center',
    alignItems: 'flex-start',
    paddingBlockStart: '12vh',
    paddingInline: t.sp4,
    backgroundColor: t.scrim,
  },
  modal: {
    width: 'min(620px, 100%)',
    maxHeight: '76vh',
    display: 'flex',
    flexDirection: 'column',
    borderRadius: t.rXl,
    backgroundColor: t.surface,
    color: t.fg,
    boxShadow: `${t.shadow3}, inset 0 0 0 1px ${t.borderStrong}`,
    overflow: 'hidden',
  },
  dialog: { outlineStyle: 'none', display: 'flex', flexDirection: 'column', minHeight: 0 },
  body: { display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 },
  field: {
    display: 'flex',
    alignItems: 'center',
    gap: t.sp4,
    paddingInlineStart: t.sp6,
    borderBlockEndWidth: '1px',
    borderBlockEndStyle: 'solid',
    borderBlockEndColor: t.border,
  },
  input: {
    flex: 1,
    minWidth: 0,
    boxSizing: 'border-box',
    height: '54px',
    borderWidth: 0,
    backgroundColor: 'transparent',
    color: t.fg,
    paddingBlock: 0,
    paddingInlineStart: 0,
    paddingInlineEnd: t.sp6,
    fontFamily: 'inherit',
    fontSize: t.fs3,
    outlineStyle: 'none',
  },
  scroller: {
    overflowY: 'auto',
    overflowX: 'hidden',
    minHeight: 0,
    outlineStyle: { default: 'none', ':focus-visible': 'solid' },
    outlineWidth: '2px',
    outlineOffset: '-2px',
    outlineColor: t.focus,
  },
  list: { padding: t.sp2, outlineStyle: 'none' },
  header: { paddingBlock: t.sp3, paddingInline: t.sp5, fontSize: t.fs0, fontWeight: t.fwEmph, color: t.fg3, textTransform: 'uppercase', letterSpacing: t.trackCaps },
  item: {
    display: 'flex',
    alignItems: 'center',
    gap: t.sp5,
    minHeight: '40px',
    minWidth: 0,
    paddingInline: t.sp5,
    borderRadius: t.rLg,
    cursor: 'pointer',
    outlineStyle: 'none',
    color: t.fg,
  },
  itemOn: { backgroundColor: t.accentSoft, boxShadow: `inset 0 0 0 1px ${t.borderStrong}` },
  text: { flexGrow: 1, minWidth: 0, display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)' },
  label: { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
  desc: { color: t.fg3, fontSize: t.fs1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
  note: { padding: t.sp5, color: t.fg2, fontSize: t.fs2 },
  error: { padding: t.sp5, color: t.danger, fontSize: t.fs2 },
  foot: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: t.sp6,
    paddingBlock: t.sp4,
    paddingInline: t.sp7,
    borderBlockStartWidth: '1px',
    borderBlockStartStyle: 'solid',
    borderBlockStartColor: t.border,
    color: t.fg3,
    fontSize: t.fs1,
  },
  hint: { display: 'inline-flex', gap: t.sp3, alignItems: 'center' },
});

export type CommandPaletteProps = {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  /** The product's own rows: where to go, what to run. */
  sections: PaletteSection[];
  /** Rows the person chose lately, shown first while the query is empty. */
  recent?: PaletteItem[];
  /** Finds rows on the server for the typed query. Omit it for a palette of local rows only. */
  search?: (query: string, signal: AbortSignal) => Promise<readonly PaletteSection[]>;
  debounceMs?: number;
  /** At most this many rows per section while the query is empty. Default 8. */
  emptyLimit?: number;
  /** Runs the chosen row; the palette closes first. */
  onSelect: (item: PaletteItem) => void;
  platform?: Platform;
  labels?: Partial<PaletteLabels> & { recent?: string; move?: string; open?: string; keyEnter?: string; keyEscape?: string };
};

const idle: PaletteSearchState = { status: 'idle', query: '', sections: [] };

// The rows scroll inside the palette. Focus stays in the search field (virtual focus), so the list has no tab stop of its
// own; while it overflows, this named region joins the tab order so the keyboard can still reach and scroll it.
function RowScroller({ label, children }: { label: string; children: ReactNode }) {
  const scroll = useScrollFocus<HTMLElement>();
  return (
    <section {...scroll} aria-label={label} {...stylex.props(s.scroller)}>
      {children}
    </section>
  );
}

export function CommandPalette({ isOpen, onOpenChange, sections, recent, search, debounceMs, emptyLimit, onSelect, platform = 'other', labels }: CommandPaletteProps) {
  const l = { ...defaultPaletteLabels, recent: 'Recent', move: 'move', open: 'open', keyEnter: 'Enter', keyEscape: 'Esc', ...labels };
  const [query, setQuery] = useState('');
  const engine = useMemo(() => (search ? createPaletteSearch({ search, debounceMs }) : null), [search, debounceMs]);
  useEffect(() => () => engine?.dispose(), [engine]);
  const found = useSyncExternalStore(
    (listener) => engine?.subscribe(listener) ?? (() => {}),
    () => engine?.getState() ?? idle,
    () => idle,
  );
  const close = () => {
    onOpenChange(false);
  };
  // A closed palette forgets its query, so it opens clean next time.
  const wasOpen = useRef(isOpen);
  useEffect(() => {
    if (wasOpen.current && !isOpen) {
      setQuery('');
      engine?.setQuery('');
    }
    wasOpen.current = isOpen;
  }, [isOpen, engine]);

  const arranged = useMemo(
    () => arrangePalette({ query, sections, recent, recentTitle: l.recent, emptyLimit, found: found.status === 'idle' ? [] : found.sections }),
    [query, sections, recent, l.recent, emptyLimit, found],
  );
  const byId = useMemo(() => new Map(arranged.flatMap((sec) => sec.items.map((i) => [i.id, i] as const))), [arranged]);
  const rows = paletteRowCount(arranged);
  const searching = found.status === 'loading';
  const failed = found.status === 'error' ? found.error : undefined;
  const status = failed ? l.error(failed.message) : searching ? l.searching : query.trim() === '' ? '' : rows === 0 ? l.empty : l.results(rows);

  return (
    <ModalOverlay isOpen={isOpen} onOpenChange={onOpenChange} isDismissable className={stylex.props(s.overlay).className ?? ''}>
      <Modal className={stylex.props(s.modal).className ?? ''}>
        <Dialog aria-label={l.title} className={stylex.props(s.dialog).className ?? ''}>
          {/* Escape closes the palette at once; the search field alone would clear its text first. */}
          <div
            {...stylex.props(s.body)}
            onKeyDownCapture={(e) => {
              if (e.key !== 'Escape') return;
              e.preventDefault();
              e.stopPropagation();
              close();
            }}
          >
            <Autocomplete
              inputValue={query}
              onInputChange={(value) => {
                setQuery(value);
                engine?.setQuery(value);
              }}
            >
              <SearchField aria-label={l.title} autoFocus className={stylex.props(s.field).className ?? ''}>
                <IconGlyph name="i-search" size={16} tone="muted" />
                <Input placeholder={l.placeholder} className={stylex.props(s.input).className ?? ''} />
              </SearchField>
              <RowScroller label={l.title}>
                <ListBox
                  aria-label={l.title}
                  aria-busy={searching || undefined}
                  className={stylex.props(s.list).className ?? ''}
                  onAction={(key) => {
                    const item = byId.get(String(key));
                    if (!item) return;
                    close();
                    onSelect(item);
                  }}
                >
                  {arranged.map((section) => (
                    <ListBoxSection key={section.id} id={section.id}>
                      <Header className={stylex.props(s.header).className ?? ''}>{section.title}</Header>
                      {section.items.map((item) => (
                        <ListBoxItem
                          key={item.id}
                          id={item.id}
                          textValue={item.label}
                          className={({ isFocused, isHovered }) => stylex.props(s.item, (isFocused || isHovered) && s.itemOn).className ?? ''}
                        >
                          <span {...stylex.props(s.text)}>
                            <span {...stylex.props(s.label)}>{item.label}</span>
                            {item.description ? <span {...stylex.props(s.desc)}>{item.description}</span> : null}
                          </span>
                          {item.hint ? <Kbd>{formatShortcut(item.hint, platform)}</Kbd> : null}
                        </ListBoxItem>
                      ))}
                    </ListBoxSection>
                  ))}
                </ListBox>
              </RowScroller>
            </Autocomplete>
          </div>
          {failed ? (
            <div role="alert" {...stylex.props(s.error)}>
              {status}
            </div>
          ) : (
            <div role="status" {...stylex.props(status !== '' && (searching || rows === 0) ? s.note : x.sr)}>
              {status}
            </div>
          )}
          <footer {...stylex.props(s.foot)}>
            <span {...stylex.props(s.hint)}>
              <Kbd>↑</Kbd>
              <Kbd>↓</Kbd> {l.move}
            </span>
            <span {...stylex.props(s.hint)}>
              <Kbd>{l.keyEnter}</Kbd> {l.open}
            </span>
            <span {...stylex.props(s.hint)}>
              <Kbd>{l.keyEscape}</Kbd> {l.close}
            </span>
          </footer>
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
}
