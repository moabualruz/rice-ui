// biome-ignore-all lint/a11y/useSemanticElements: a read only grid of lines with a name per row and row groups per change; a table element cannot name a row or hold a heading row
// biome-ignore-all lint/a11y/useFocusableInteractive: the rows are the roving tab stops; the cells inside a row are not stops of their own
// biome-ignore-all lint/a11y/useKeyWithClickEvents: a click on a line number is a pointer shortcut; the row it belongs to takes Enter
import {
  buildDiff,
  DEFAULT_MAX_LINE_CHARS,
  type DiffFile,
  type DiffHunk,
  type DiffInput,
  type DiffLabels,
  type DiffLine,
  type DiffModel,
  defaultDiffLabels,
  describeLine,
  hasHidden,
  neutralize,
  safeLine,
  splitRows,
  ViewerError,
} from '@moabualruz/rice-ui-core/viewers';
import { t } from '@moabualruz/rice-ui-tokens/tokens.stylex';
import * as stylex from '@stylexjs/stylex';
import { memo, type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { ActionButton } from '../aria/ActionButton';
import { Seg } from '../ui/kit';
import { focusItem, type Highlighter, type HighlightToken, navItems, Tokens, v } from './parts';

// Diff is a read-only view of a change (ticket rice-ui-v1/21): a unified patch, or a before and an after text, as files,
// hunks and lines in a unified or a split layout. It never applies anything. What a product does with a hunk (freeze,
// discard, approve) is its own button, placed through `renderHunkControls`.
//
// Built on the owned renderer over `diff` 9.0.0 (BSD-3-Clause); docs/viewers.md records the comparison with the
// alternatives. It is a grid for a screen reader: every line is a row whose name says what happened to it ("Added line 12:
// text"), so an added or removed line is never told only by color or by a "+" glyph. Arrow keys, Home, End and PageUp and
// PageDown move between rows, "]" and "[" between changes (the toolbar has the same two buttons), Enter on a row selects
// its anchor. A hunk below the fold is not drawn until it scrolls near (content-visibility), and rendering is bounded:
// `maxLines` lines at first, then a "Show more" button; one line shows at most `maxLineChars` characters.

const s = stylex.create({
  root: { display: 'grid', gap: t.sp4, minWidth: 0 },
  toolbar: { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: t.sp4, color: t.fg2, fontSize: t.fs1 },
  stats: { marginInlineEnd: 'auto', fontVariantNumeric: 'tabular-nums' },
  grid: {
    minWidth: 0,
    overflowX: 'auto',
    backgroundColor: t.surfaceSunk,
    borderRadius: t.rMd,
    boxShadow: `inset 0 0 0 1px ${t.border}`,
    color: t.fg,
  },
  group: { display: 'block', contentVisibility: 'auto', containIntrinsicSize: 'auto 480px' },
  fileRow: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'baseline',
    columnGap: t.sp5,
    paddingBlock: t.sp3,
    paddingInline: t.sp5,
    backgroundColor: t.surface2,
    borderBlockEnd: `1px solid ${t.border}`,
    fontWeight: t.fwEmph,
    overflowWrap: 'anywhere',
  },
  hunkRow: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: t.sp5,
    paddingBlock: t.sp2,
    paddingInline: t.sp5,
    backgroundColor: t.diffContext,
    color: t.fg2,
    borderBlockEnd: `1px solid ${t.border}`,
  },
  hunkCell: { display: 'flex', flexWrap: 'wrap', alignItems: 'center', columnGap: t.sp5, flex: 1, minWidth: 0 },
  hunkHeader: { margin: 0, fontSize: t.fs1, fontFamily: t.fontMono, fontWeight: t.fwRead, overflowWrap: 'anywhere' },
  controls: { marginInlineStart: 'auto', display: 'inline-flex', gap: t.sp3 },
  line: { display: 'grid', gridTemplateColumns: 'max-content max-content max-content 1fr', minWidth: 'max-content', width: '100%' },
  splitLine: { display: 'grid', gridTemplateColumns: 'max-content 1fr max-content 1fr', minWidth: 'max-content', width: '100%' },
  add: { backgroundColor: t.diffAdd },
  remove: { backgroundColor: t.diffRemove },
  context: { backgroundColor: 'transparent' },
  note: { color: t.fg2, fontStyle: 'italic' },
  num: {
    paddingInline: t.sp4,
    minWidth: '3.5ch',
    textAlign: 'end',
    color: t.fg2,
    userSelect: 'none',
    fontVariantNumeric: 'tabular-nums',
    cursor: 'pointer',
  },
  marker: { paddingInlineEnd: t.sp3, userSelect: 'none', width: '2ch', textAlign: 'center', fontWeight: t.fwEmph },
  code: { whiteSpace: 'pre', paddingInlineEnd: t.sp5, minWidth: 0 },
  hidden: { color: t.fg2, fontStyle: 'italic', paddingInlineStart: t.sp3 },
  selected: { boxShadow: `inset 3px 0 0 ${t.focus}`, outlineStyle: 'dotted', outlineWidth: '1px', outlineColor: t.fg2, outlineOffset: '-1px' },
  error: { padding: t.sp5, borderRadius: t.rMd, backgroundColor: t.dangerSoft, color: t.fg, boxShadow: `inset 0 0 0 1px ${t.danger}`, overflowWrap: 'anywhere' },
  empty: { padding: t.sp6, color: t.fg2 },
  more: { padding: t.sp4, display: 'flex', justifyContent: 'center' },
});

const MARK = { add: '+', remove: '-', context: ' ', note: '\\' } as const;

export type DiffHunkContext = { file: DiffFile; hunk: DiffHunk };

type DiffCommon = {
  /** The accessible name of the diff ("Changes to config.yaml"). */
  label: string;
  mode?: 'unified' | 'split';
  defaultMode?: 'unified' | 'split';
  onModeChange?: (mode: 'unified' | 'split') => void;
  /** The language of the code ("typescript"); with `highlight` it colors tokens. Without either the code is plain. */
  language?: string;
  highlight?: Highlighter;
  /** The anchor id of the selected line (see lineAnchor in core): it is marked, and scrolled to when it changes. */
  anchor?: string;
  /** Called with a line's anchor when a person selects it (a click on its number, or Enter on the row). */
  onAnchor?: (anchor: string) => void;
  /** A slot in each hunk header, for the product's own buttons. */
  renderHunkControls?: (context: DiffHunkContext) => ReactNode;
  /** The most characters one line shows; the rest is counted. Default 2000. */
  maxLineChars?: number;
  /** The most lines drawn before "Show more". Default 10000. */
  maxLines?: number;
  /** The level of the file and change headings. Default 3. */
  headingLevel?: 2 | 3 | 4 | 5;
  hideToolbar?: boolean;
  labels?: Partial<DiffLabels & { showMore: (count: number) => string; invalid: (code: string, message: string) => string }>;
};

export type DiffProps = DiffInput & DiffCommon;

type Words = DiffLabels & { showMore: (count: number) => string; invalid: (code: string, message: string) => string };
const defaultWords: Words = {
  ...defaultDiffLabels,
  showMore: (count) => `Show ${count} more lines`,
  invalid: (code, message) => `This change cannot be shown (${code}): ${message}`,
};

type Built = { model: DiffModel } | { error: ViewerError };
function build(input: DiffInput): Built {
  try {
    return { model: buildDiff(input) };
  } catch (error) {
    if (error instanceof ViewerError) return { error };
    throw error;
  }
}

type LineProps = {
  line: DiffLine;
  words: Words;
  tokens?: HighlightToken[];
  maxChars: number;
  selected: boolean;
  first: boolean;
  onSelect?: (anchor: string) => void;
};

const UnifiedRow = memo(function UnifiedRow({ line, words, tokens, maxChars, selected, first, onSelect }: LineProps) {
  const safe = safeLine(line.text, maxChars);
  const shown = tokens && safe.hidden === 0 && !hasHidden(line.text) ? tokens : undefined;
  return (
    <div
      role="row"
      id={line.anchor}
      data-nav=""
      data-kind={line.kind}
      tabIndex={first ? 0 : -1}
      aria-label={describeLine({ ...line, text: safe.text }, words) + (safe.hidden > 0 ? `. ${words.charactersHidden(safe.hidden)}` : '')}
      aria-current={selected ? 'location' : undefined}
      {...stylex.props(s.line, v.mono, v.focus, s[line.kind], selected && s.selected)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && e.target === e.currentTarget) onSelect?.(line.anchor);
      }}
    >
      <div role="gridcell" {...stylex.props(s.num)} onClick={() => onSelect?.(line.anchor)}>
        {line.oldLine ?? ''}
      </div>
      <div role="gridcell" {...stylex.props(s.num)} onClick={() => onSelect?.(line.anchor)}>
        {line.newLine ?? ''}
      </div>
      <div role="gridcell" {...stylex.props(s.marker)}>
        <span aria-hidden="true">{MARK[line.kind]}</span>
      </div>
      <div role="gridcell" {...stylex.props(s.code)}>
        <span translate="no">{shown ? <Tokens tokens={shown} text={safe.text} /> : safe.text}</span>
        {safe.hidden > 0 && <span {...stylex.props(s.hidden)}>{words.charactersHidden(safe.hidden)}</span>}
      </div>
    </div>
  );
});

function Side({ line, words, tokens, maxChars }: { line?: DiffLine; words: Words; tokens?: HighlightToken[]; maxChars: number }) {
  if (!line) return null;
  const safe = safeLine(line.text, maxChars);
  return (
    <>
      <div role="gridcell" {...stylex.props(s.num)}>
        {line.kind === 'remove' ? line.oldLine : line.newLine}
      </div>
      <div role="gridcell" {...stylex.props(s.code, s[line.kind])}>
        <span aria-hidden="true" {...stylex.props(s.marker)}>
          {MARK[line.kind]}
        </span>
        <span translate="no">{tokens && safe.hidden === 0 ? <Tokens tokens={tokens} text={safe.text} /> : safe.text}</span>
        {safe.hidden > 0 && <span {...stylex.props(s.hidden)}>{words.charactersHidden(safe.hidden)}</span>}
      </div>
    </>
  );
}

function SplitRow({
  row,
  words,
  tokensFor,
  maxChars,
  selected,
  first,
  onSelect,
}: {
  row: ReturnType<typeof splitRows>[number];
  words: Words;
  tokensFor: (line: DiffLine) => HighlightToken[] | undefined;
  maxChars: number;
  selected?: boolean;
  first: boolean;
  onSelect?: (anchor: string) => void;
}) {
  const lead = row.note ?? row.right ?? row.left;
  if (!lead) return null;
  const parts = row.note
    ? [row.note.text]
    : row.left === row.right
      ? [describeLine({ ...(row.left as DiffLine), text: safeLine((row.left as DiffLine).text, maxChars).text }, words)]
      : [row.left, row.right].filter((l): l is DiffLine => l !== undefined).map((l) => describeLine({ ...l, text: safeLine(l.text, maxChars).text }, words));
  return (
    <div
      role="row"
      id={lead.anchor}
      data-nav=""
      tabIndex={first ? 0 : -1}
      aria-label={parts.join('. ')}
      aria-current={selected ? 'location' : undefined}
      {...stylex.props(s.splitLine, v.mono, v.focus, selected && s.selected)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && e.target === e.currentTarget) onSelect?.(lead.anchor);
      }}
    >
      {row.note ? (
        <div role="gridcell" style={{ gridColumn: '1 / -1' }} {...stylex.props(s.code, s.note)}>
          {neutralize(row.note.text)}
        </div>
      ) : (
        <>
          <Side line={row.left} words={words} tokens={row.left ? tokensFor(row.left) : undefined} maxChars={maxChars} />
          {!row.left && (
            <>
              <div role="gridcell" {...stylex.props(s.num)} />
              <div role="gridcell" {...stylex.props(s.code)} />
            </>
          )}
          <Side line={row.right} words={words} tokens={row.right ? tokensFor(row.right) : undefined} maxChars={maxChars} />
          {!row.right && (
            <>
              <div role="gridcell" {...stylex.props(s.num)} />
              <div role="gridcell" {...stylex.props(s.code)} />
            </>
          )}
        </>
      )}
    </div>
  );
}

export function Diff(props: DiffProps) {
  const {
    label,
    mode: modeProp,
    defaultMode = 'unified',
    onModeChange,
    language,
    highlight,
    anchor,
    onAnchor,
    renderHunkControls,
    maxLineChars = DEFAULT_MAX_LINE_CHARS,
    maxLines = 10_000,
    headingLevel = 3,
    hideToolbar,
    labels,
  } = props;
  const words = useMemo<Words>(() => ({ ...defaultWords, ...labels }), [labels]);
  const input: DiffInput =
    'patch' in props
      ? { patch: props.patch, maxChars: props.maxChars }
      : { before: props.before, after: props.after, oldName: props.oldName, newName: props.newName, context: props.context, maxChars: props.maxChars };
  // The inputs themselves are the dependencies: strings compare by reference first, and by content only when they differ.
  // biome-ignore lint/correctness/useExhaustiveDependencies: the input object is rebuilt each render from these fields
  const built = useMemo(
    () => build(input),
    [
      input.maxChars,
      'patch' in input ? input.patch : input.before,
      'patch' in input ? undefined : input.after,
      'patch' in input ? undefined : input.oldName,
      'patch' in input ? undefined : input.newName,
      'patch' in input ? undefined : input.context,
    ],
  );
  const [innerMode, setInnerMode] = useState(defaultMode);
  const mode = modeProp ?? innerMode;
  const [limit, setLimit] = useState(maxLines);
  const root = useRef<HTMLDivElement>(null);
  const currentHunk = useRef(0);
  const [tokens, setTokens] = useState<Map<string, HighlightToken[]>>(() => new Map());

  const model = 'model' in built ? built.model : undefined;

  useEffect(() => {
    setTokens(new Map());
    if (!model || !highlight || !language) return;
    let cancelled = false;
    const run = async () => {
      const found = new Map<string, HighlightToken[]>();
      let hunksDone = 0;
      for (const file of model.files) {
        for (const hunk of file.hunks) {
          for (const side of ['new', 'old'] as const) {
            const lines = hunk.lines.filter((l) => (side === 'new' ? l.kind === 'add' || l.kind === 'context' : l.kind === 'remove'));
            if (lines.length === 0) continue;
            let result: HighlightToken[][] | undefined;
            try {
              result = await highlight(
                lines.map((l) => l.text),
                language,
              );
            } catch {
              result = undefined;
            }
            if (cancelled) return;
            if (!result || result.length !== lines.length) continue;
            lines.forEach((l, i) => {
              found.set(l.anchor, result?.[i] as HighlightToken[]);
              if (l.kind === 'context') found.set(`${l.anchor}:old`, result?.[i] as HighlightToken[]);
            });
          }
          if (++hunksDone % 8 === 0) {
            setTokens(new Map(found));
            await new Promise((resolve) => setTimeout(resolve, 0));
            if (cancelled) return;
          }
        }
      }
      if (!cancelled) setTokens(found);
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [model, highlight, language]);

  useEffect(() => {
    if (!anchor || !root.current) return;
    const target = root.current.querySelector<HTMLElement>(`[id="${CSS.escape(anchor)}"]`);
    target?.scrollIntoView?.({ block: 'center' });
  }, [anchor]);

  const jump = useCallback((delta: 1 | -1) => {
    const container = root.current;
    if (!container) return;
    const heads = Array.from(container.querySelectorAll<HTMLElement>('[data-hunk]'));
    const next = Math.min(heads.length - 1, Math.max(0, currentHunk.current + delta));
    currentHunk.current = next;
    focusItem(container, heads[next]);
  }, []);

  if ('error' in built) {
    return (
      <div role="alert" {...stylex.props(s.error)}>
        {words.invalid(built.error.code, built.error.message)}
      </div>
    );
  }
  const diff = built.model;
  const heading = `h${headingLevel}` as 'h3';
  const Head = heading;
  const Sub = `h${Math.min(6, headingLevel + 1)}` as 'h4';
  let budget = limit;
  let firstNav = true;
  let hunkNumber = 0;
  const shownLines = (hunk: DiffHunk) => {
    const take = Math.max(0, Math.min(hunk.lines.length, budget));
    budget -= take;
    return take;
  };
  const hiddenLines = Math.max(0, diff.lines - limit);
  const setMode = (next: 'unified' | 'split') => {
    setInnerMode(next);
    onModeChange?.(next);
  };

  return (
    <div {...stylex.props(s.root)}>
      {!hideToolbar && (
        <div role="toolbar" aria-label={label} {...stylex.props(s.toolbar)}>
          <span {...stylex.props(s.stats)}>{`${diff.files.length === 1 ? '' : `${diff.files.length} files, `}${words.stats(diff.added, diff.removed)}`}</span>
          <ActionButton small variant="ghost" onPress={() => jump(-1)} isDisabled={diff.hunks === 0}>
            {words.previousHunk}
          </ActionButton>
          <ActionButton small variant="ghost" onPress={() => jump(1)} isDisabled={diff.hunks === 0}>
            {words.nextHunk}
          </ActionButton>
          <Seg
            label={words.mode}
            options={[
              { value: 'unified', label: words.unified },
              { value: 'split', label: words.split },
            ]}
            value={mode}
            onChange={setMode}
          />
        </div>
      )}
      {diff.files.length === 0 ? (
        <div role="status" {...stylex.props(s.empty)}>
          {words.noChanges}
        </div>
      ) : (
        <div
          ref={root}
          role="grid"
          aria-label={label}
          aria-readonly="true"
          {...stylex.props(s.grid)}
          onFocus={(e) => {
            const group = (e.target as HTMLElement).closest<HTMLElement>('[data-hunk-index]');
            if (group) currentHunk.current = Number(group.dataset.hunkIndex);
          }}
          onKeyDown={(e) => {
            const container = e.currentTarget;
            const target = e.target as HTMLElement;
            if (!target.hasAttribute('data-nav')) return;
            const items = navItems(container);
            const at = items.indexOf(target);
            let next: HTMLElement | undefined;
            if (e.key === 'ArrowDown') next = items[at + 1];
            else if (e.key === 'ArrowUp') next = items[at - 1];
            else if (e.key === 'PageDown') next = items[Math.min(items.length - 1, at + 10)];
            else if (e.key === 'PageUp') next = items[Math.max(0, at - 10)];
            else if (e.key === 'Home') next = items[0];
            else if (e.key === 'End') next = items[items.length - 1];
            else if (e.key === ']' || e.key === '[') {
              jump(e.key === ']' ? 1 : -1);
              e.preventDefault();
              return;
            } else return;
            e.preventDefault();
            focusItem(container, next);
          }}
        >
          {diff.files.map((file) =>
            file.hunks.map((hunk, h) => {
              const index = hunkNumber++;
              const take = shownLines(hunk);
              if (take === 0 && index > 0) return null;
              const lines = hunk.lines.slice(0, take);
              const rows = mode === 'split' ? splitRows({ ...hunk, lines }) : undefined;
              const isFirstNav = firstNav;
              firstNav = false;
              const fileName = file.newName ?? file.oldName ?? '';
              const headNav = isFirstNav;
              return (
                <div
                  key={`${file.index}-${hunk.index}`}
                  role="rowgroup"
                  aria-label={words.hunk(index + 1, diff.hunks, hunk.header)}
                  data-hunk-index={index}
                  {...stylex.props(s.group)}
                >
                  {h === 0 && (
                    <div role="row" {...stylex.props(s.fileRow)}>
                      <div role="gridcell" style={{ display: 'contents' }}>
                        <Head style={{ margin: 0, fontSize: 'inherit' }} translate="no">
                          {words.file(neutralize(fileName))}
                        </Head>
                        <span>{words.stats(file.added, file.removed)}</span>
                      </div>
                    </div>
                  )}
                  <div role="row" data-nav="" data-hunk="" tabIndex={headNav ? 0 : -1} {...stylex.props(s.hunkRow, v.focus)}>
                    <div role="gridcell" {...stylex.props(s.hunkCell)}>
                      <Sub {...stylex.props(s.hunkHeader)}>{`${words.hunk(index + 1, diff.hunks, hunk.header)}; ${words.stats(hunk.added, hunk.removed)}`}</Sub>
                      {renderHunkControls && <span {...stylex.props(s.controls)}>{renderHunkControls({ file, hunk })}</span>}
                    </div>
                  </div>
                  {rows
                    ? rows.map((row, i) => {
                        const lead = row.note ?? row.right ?? row.left;
                        return (
                          <SplitRow
                            key={lead?.anchor ?? i}
                            row={row}
                            words={words}
                            maxChars={maxLineChars}
                            tokensFor={(l) => tokens.get(l.anchor)}
                            selected={lead?.anchor === anchor}
                            first={false}
                            onSelect={onAnchor}
                          />
                        );
                      })
                    : lines.map((line) => (
                        <UnifiedRow
                          key={line.anchor}
                          line={line}
                          words={words}
                          tokens={tokens.get(line.anchor)}
                          maxChars={maxLineChars}
                          selected={line.anchor === anchor}
                          first={false}
                          onSelect={onAnchor}
                        />
                      ))}
                </div>
              );
            }),
          )}
        </div>
      )}
      {hiddenLines > 0 && (
        <div {...stylex.props(s.more)}>
          <ActionButton onPress={() => setLimit((n) => n + maxLines)}>{words.showMore(hiddenLines)}</ActionButton>
        </div>
      )}
    </div>
  );
}
