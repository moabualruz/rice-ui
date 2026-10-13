import {
  type AnsiSpan,
  DEFAULT_MAX_LINE_CHARS,
  defaultLogLabels,
  highlightSpans,
  isAtEnd,
  type LogLabels,
  logAnchor,
  parseLogAnchor,
  parseLogLine,
  rowWindow,
  searchLines,
} from '@moabualruz/rice-ui-core/viewers';
import { t } from '@moabualruz/rice-ui-tokens/tokens.stylex';
import * as stylex from '@stylexjs/stylex';
import { memo, useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';

import { ActionButton } from '../aria/ActionButton';
import { SearchField } from '../forms/SearchField';
import { v } from './parts';

// LogViewer is a read-only, virtualized view of log lines (ticket rice-ui-v1/21). Only the rows in view are in the DOM, so
// 100,000 lines cost the same as 100 (memory measured in docs/viewers.md). It is a `role="log"` region that is one tab
// stop; the browser scrolls it with the arrow keys, PageUp, PageDown, Home and End.
//
//  - Follow and pause. While the view is at the end, new lines keep it there ("following"). Scrolling up pauses; scrolling to
//    the end, End, or the Follow button resumes. The toolbar says which it is, in words.
//  - Announcements are off by default (`aria-live="off"`; the implicit live value of role=log is polite, which would read out
//    a busy log). The "Announce new lines" toggle turns them on, and then only while following, so scrolling back through
//    history is never read as news.
//  - Search looks at the text without terminal sequences, highlights matches and steps through them (Enter, Shift+Enter or
//    the buttons). Line numbers link to `#L<n>` anchors; `onAnchor` receives them, and the "Link to line" button makes one for
//    the current match, or the first line in view, for people who cannot click a number.
//  - Terminal text is untrusted: only color and style sequences are shown (see core logs.ts), the 16 named colors map to
//    the theme's syntax roles through the status hues, other sequences are removed, control and bidi characters are shown as
//    <U+XXXX>, and a line over `maxLineChars` is cut with the count left out. Nothing is ever parsed as markup.

const s = stylex.create({
  root: { display: 'grid', gap: t.sp4, minWidth: 0 },
  toolbar: { display: 'flex', flexWrap: 'wrap', alignItems: 'end', gap: t.sp4 },
  search: { flex: '1 1 14rem', minWidth: 0 },
  state: { color: t.fg2, fontSize: t.fs1, alignSelf: 'center' },
  count: { color: t.fg2, fontSize: t.fs1, alignSelf: 'center', fontVariantNumeric: 'tabular-nums' },
  scroller: {
    position: 'relative',
    overflow: 'auto',
    backgroundColor: t.surfaceSunk,
    color: t.fg,
    borderRadius: t.rMd,
    boxShadow: `inset 0 0 0 1px ${t.border}`,
    outlineStyle: { default: 'none', ':focus-visible': 'solid' },
    outlineWidth: '2px',
    outlineOffset: '2px',
    outlineColor: t.focus,
  },
  rows: { position: 'absolute', insetInlineStart: 0, minWidth: '100%', width: 'max-content' },
  row: { display: 'flex', alignItems: 'baseline', whiteSpace: 'pre', overflow: 'hidden', paddingInlineEnd: t.sp5 },
  num: {
    flex: 'none',
    minWidth: '6ch',
    paddingInline: t.sp4,
    textAlign: 'end',
    color: t.fg2,
    textDecorationLine: 'none',
    fontVariantNumeric: 'tabular-nums',
    userSelect: 'none',
    cursor: 'pointer',
  },
  text: { minWidth: 0 },
  numSelected: { color: t.fg },
  selected: { backgroundColor: t.selection, color: t.fg },
  error: { color: t.logStderr },
  match: { backgroundColor: t.selection, color: t.fg, textDecorationLine: 'underline', textDecorationStyle: 'dotted' },
  hidden: { color: t.fg2, fontStyle: 'italic', paddingInlineStart: t.sp3 },
  probe: { position: 'absolute', visibility: 'hidden', pointerEvents: 'none', whiteSpace: 'pre', insetInlineStart: 0, top: 0 },
  empty: { padding: t.sp6, color: t.fg2 },
  bold: { fontWeight: 700 },
  dim: { color: t.fg3 },
  italic: { fontStyle: 'italic' },
  underline: { textDecorationLine: 'underline' },
  strike: { textDecorationLine: 'line-through' },
  inverse: { backgroundColor: t.fg, color: t.surfaceSunk },
  black: { color: t.fg3 },
  red: { color: t.danger },
  green: { color: t.success },
  yellow: { color: t.warn },
  blue: { color: t.info },
  magenta: { color: t.syntaxKeyword },
  cyan: { color: t.syntaxName },
  white: { color: t.fg },
});

function Span({ span }: { span: AnsiSpan }) {
  return (
    <span
      {...stylex.props(
        span.color && s[span.color],
        span.bold && s.bold,
        span.dim && !span.color && s.dim,
        span.italic && s.italic,
        span.underline && s.underline,
        span.strike && s.strike,
        span.inverse && s.inverse,
        span.match && s.match,
      )}
    >
      {span.text}
    </span>
  );
}

type RowProps = {
  index: number;
  raw: string;
  query: string;
  caseSensitive: boolean;
  maxChars: number;
  selected: boolean;
  error: boolean;
  rowHeight: number;
  labels: LogLabels;
  onAnchor?: (anchor: string) => void;
};

const Row = memo(function Row({ index, raw, query, caseSensitive, maxChars, selected, error, rowHeight, labels, onAnchor }: RowProps) {
  const parsed = useMemo(() => parseLogLine(raw, { maxChars }), [raw, maxChars]);
  const spans = useMemo(() => (query ? highlightSpans(parsed.spans, query, { caseSensitive }) : parsed.spans), [parsed, query, caseSensitive]);
  const n = index + 1;
  return (
    <div
      data-line={n}
      id={logAnchor(n)}
      aria-current={selected ? 'location' : undefined}
      style={{ height: rowHeight }}
      {...stylex.props(s.row, v.mono, error && s.error, selected && s.selected)}
    >
      <a
        href={`#${logAnchor(n)}`}
        tabIndex={-1}
        aria-label={`${labels.copyLink} ${n}`}
        {...stylex.props(s.num, selected && s.numSelected)}
        onClick={(e) => {
          if (!onAnchor) return;
          e.preventDefault();
          onAnchor(logAnchor(n));
        }}
      >
        {n}
      </a>
      <span translate="no" {...stylex.props(s.text)}>
        {error && <span {...stylex.props(v.srOnly)}>{labels.errorPrefix}</span>}
        {spans.map((span, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: spans are positional and never reordered
          <Span key={i} span={selected ? { ...span, color: undefined, dim: undefined, inverse: undefined } : span} />
        ))}
        {parsed.hidden > 0 && <span {...stylex.props(s.hidden)}>{labels.charactersHidden(parsed.hidden)}</span>}
      </span>
    </div>
  );
});

export type LogViewerProps = {
  /** The accessible name of the log ("Build log, job 4471"). */
  label: string;
  /** The raw lines, with any terminal sequences. Pass a new array when lines are appended. */
  lines: readonly string[];
  /** The height of the viewer: a CSS length or pixels. Default 360. */
  height?: number | string;
  follow?: boolean;
  defaultFollow?: boolean;
  onFollowChange?: (following: boolean) => void;
  announce?: boolean;
  defaultAnnounce?: boolean;
  onAnnounceChange?: (announce: boolean) => void;
  defaultQuery?: string;
  /** The selected line or range: "L120" or "L5-L9". It is marked, and scrolled to when it changes. */
  anchor?: string;
  /** Called with "L120" when a person picks a line number or uses the "Link to line" button. */
  onAnchor?: (anchor: string) => void;
  /** Lines that came from an error stream (stderr): drawn in the error role and read with an "error:" prefix. */
  isError?: (index: number) => boolean;
  maxLineChars?: number;
  labels?: Partial<LogLabels>;
};

export function LogViewer({
  label,
  lines,
  height = 360,
  follow,
  defaultFollow = true,
  onFollowChange,
  announce: announceProp,
  defaultAnnounce = false,
  onAnnounceChange,
  defaultQuery = '',
  anchor,
  onAnchor,
  isError,
  maxLineChars = DEFAULT_MAX_LINE_CHARS,
  labels,
}: LogViewerProps) {
  const l = useMemo<LogLabels>(() => ({ ...defaultLogLabels, ...labels }), [labels]);
  const scroller = useRef<HTMLDivElement>(null);
  const probe = useRef<HTMLDivElement>(null);
  const [offset, setOffset] = useState(0);
  const [viewport, setViewport] = useState(typeof height === 'number' ? height : 360);
  const [rowHeight, setRowHeight] = useState(20);
  const [innerFollow, setInnerFollow] = useState(defaultFollow);
  const following = follow ?? innerFollow;
  const [innerAnnounce, setInnerAnnounce] = useState(defaultAnnounce);
  const announce = announceProp ?? innerAnnounce;
  const [query, setQuery] = useState(defaultQuery);
  const deferredQuery = useDeferredValue(query);
  const [current, setCurrent] = useState(0);
  const count = lines.length;
  const range = anchor ? parseLogAnchor(anchor) : undefined;

  const setFollowing = (next: boolean) => {
    if (next !== following) {
      setInnerFollow(next);
      onFollowChange?.(next);
    }
  };

  // The row height follows the font: a probe row with the real text style is measured, so zoom and font settings are honored.
  useLayoutEffect(() => {
    const el = probe.current;
    if (!el) return;
    const measure = () => {
      const h = el.getBoundingClientRect().height;
      if (h > 0) setRowHeight(Math.ceil(h));
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const measure = () => {
      if (el.clientHeight > 0) setViewport(el.clientHeight);
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const matches = useMemo(() => searchLines(lines, deferredQuery), [lines, deferredQuery]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new query starts again from the first match
  useEffect(() => setCurrent(0), [deferredQuery]);
  const matchIndex = matches.length === 0 ? -1 : Math.min(current, matches.length - 1);

  const scrollToLine = (index: number) => {
    const el = scroller.current;
    if (!el) return;
    el.scrollTop = Math.max(0, index * rowHeight - Math.max(0, el.clientHeight / 2 - rowHeight));
    setOffset(el.scrollTop);
  };

  const go = (delta: 1 | -1) => {
    if (matches.length === 0) return;
    const next = (matchIndex + delta + matches.length) % matches.length;
    setCurrent(next);
    setFollowing(false);
    scrollToLine(matches[next] as number);
  };

  // Keep the end in view while following.
  // biome-ignore lint/correctness/useExhaustiveDependencies: count is what changes when a line is appended
  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el || !following) return;
    el.scrollTop = el.scrollHeight;
    setOffset(el.scrollTop);
  }, [following, count, rowHeight]);

  const anchorFrom = range?.from;
  // biome-ignore lint/correctness/useExhaustiveDependencies: only a change of the anchor scrolls
  useEffect(() => {
    if (anchorFrom === undefined) return;
    setFollowing(false);
    scrollToLine(anchorFrom - 1);
  }, [anchorFrom]);

  const win = rowWindow({ count, rowHeight, offset, viewport });
  const rows = [];
  for (let i = win.start; i < win.end; i++) {
    rows.push(
      <Row
        key={i}
        index={i}
        raw={lines[i] as string}
        query={deferredQuery}
        caseSensitive={false}
        maxChars={maxLineChars}
        selected={range !== undefined && i + 1 >= range.from && i + 1 <= range.to}
        error={isError?.(i) ?? false}
        rowHeight={rowHeight}
        labels={l}
        onAnchor={onAnchor}
      />,
    );
  }
  const first = count === 0 ? 0 : Math.floor(offset / rowHeight) + 1;
  const last = Math.min(count, Math.ceil((offset + viewport) / rowHeight));
  const linkLine = matchIndex >= 0 ? (matches[matchIndex] as number) + 1 : first;

  return (
    <div {...stylex.props(s.root)}>
      <div role="toolbar" aria-label={label} {...stylex.props(s.toolbar)}>
        <div {...stylex.props(s.search)}>
          <SearchField
            label={l.search}
            value={query}
            onChange={setQuery}
            onSubmit={() => go(1)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && e.shiftKey) go(-1);
            }}
          />
        </div>
        <span aria-live="polite" {...stylex.props(s.count)}>
          {deferredQuery === '' ? '' : matches.length === 0 ? l.noMatches : l.matches(matchIndex + 1, matches.length)}
        </span>
        <ActionButton small onPress={() => go(-1)} isDisabled={matches.length === 0}>
          {l.previous}
        </ActionButton>
        <ActionButton small onPress={() => go(1)} isDisabled={matches.length === 0}>
          {l.next}
        </ActionButton>
        <ActionButton
          small
          aria-pressed={following}
          onPress={() => {
            setFollowing(!following);
            if (!following && scroller.current) scroller.current.scrollTop = scroller.current.scrollHeight;
          }}
        >
          {following ? l.pause : l.follow}
        </ActionButton>
        <ActionButton
          small
          aria-pressed={announce}
          onPress={() => {
            setInnerAnnounce(!announce);
            onAnnounceChange?.(!announce);
          }}
        >
          {l.announce}
        </ActionButton>
        {onAnchor && (
          <ActionButton small isDisabled={count === 0} onPress={() => onAnchor(logAnchor(linkLine))}>
            {`${l.copyLink} ${linkLine}`}
          </ActionButton>
        )}
        <span {...stylex.props(s.state)}>{following ? l.following : l.paused}</span>
      </div>
      <div
        ref={scroller}
        // biome-ignore lint/a11y/noNoninteractiveTabindex: a scrollable region must be reachable by keyboard
        tabIndex={0}
        role="log"
        aria-label={label}
        aria-live={announce && following ? 'polite' : 'off'}
        aria-relevant="additions"
        style={{ height }}
        {...stylex.props(s.scroller)}
        onScroll={(e) => {
          const el = e.currentTarget;
          setOffset(el.scrollTop);
          const atEnd = isAtEnd({ offset: el.scrollTop, viewport: el.clientHeight, content: el.scrollHeight }, 2);
          if (atEnd !== following && (el.scrollTop > 0 || count === 0)) setFollowing(atEnd);
        }}
      >
        <div ref={probe} aria-hidden="true" {...stylex.props(v.mono, s.probe)}>
          0
        </div>
        {count === 0 ? (
          <div {...stylex.props(s.empty)}>{l.empty}</div>
        ) : (
          <div style={{ height: count * rowHeight }}>
            <div style={{ top: win.start * rowHeight }} {...stylex.props(s.rows)}>
              {rows}
            </div>
          </div>
        )}
      </div>
      <span {...stylex.props(s.count)}>{count === 0 ? '' : l.range(first, last, count)}</span>
    </div>
  );
}
