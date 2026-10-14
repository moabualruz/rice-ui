import {
  type AnsiColor,
  type AnsiSpan,
  DEFAULT_MAX_LINE_CHARS,
  defaultLogLabels,
  highlightSpans,
  isAtEnd,
  type LogLabels,
  logAnchor,
  parseLogAnchor,
  parseLogLine,
  searchLines,
} from '@moabualruz/rice-ui-core/viewers';
import { FlashList, type FlashListRef } from '@shopify/flash-list';
import { memo, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, type NativeScrollEvent, type NativeSyntheticEvent, Pressable, Text, TextInput, View } from 'react-native';

import { Button } from '../Button.tsx';
import { Switch } from '../forms/Switch.tsx';
import { type useTheme as UseTheme, useTheme } from '../theme.tsx';
import { isHiddenRow, monoFamily, useViewableRange } from './range.ts';

// The native LogViewer is the phone version of the web LogViewer (ticket rice-ui-v1/21): the same lines, the same sequence
// handling (core logs.ts: only color and style sequences, every other terminal sequence removed, control and bidi characters
// as <U+XXXX>, lines bounded), search with next and previous, line numbers that report `L<n>` anchors, follow and pause, and an
// announce toggle that is off by default. The list is a FlashList, which recycles rows, so memory does not grow with the log.
//
// Announcements: neither platform has a live region that suits an appended list row, so the toggle uses one coalesced
// AccessibilityInfo.announceForAccessibility ("12 new lines", at most one per 2 seconds) and only while following.

type Theme = ReturnType<typeof UseTheme>;
type NativeLogLabels = LogLabels & { newLines: (count: number) => string; line: (number: number, text: string) => string };

const ANNOUNCE_EVERY_MS = 2000;

function colorOf(t: Theme, color: AnsiColor | undefined): string {
  switch (color) {
    case 'red':
      return t.danger;
    case 'green':
      return t.success;
    case 'yellow':
      return t.warn;
    case 'blue':
      return t.info;
    case 'magenta':
      return t.syntaxKeyword;
    case 'cyan':
      return t.syntaxName;
    case 'black':
      return t.fg3;
    default:
      return t.fg;
  }
}

function SpanText({ span, theme, selected }: { span: AnsiSpan; theme: Theme; selected: boolean }) {
  const colored = !selected && span.color !== undefined;
  const inverse = !selected && span.inverse === true;
  return (
    <Text
      style={{
        color: inverse ? theme.surfaceSunk : colored ? colorOf(theme, span.color) : span.dim && !selected ? theme.fg3 : theme.fg,
        backgroundColor: inverse ? theme.fg : span.match ? theme.selection : undefined,
        fontWeight: span.bold ? '700' : undefined,
        fontStyle: span.italic ? 'italic' : undefined,
        textDecorationLine:
          span.underline && span.strike ? 'underline line-through' : span.underline ? 'underline' : span.strike ? 'line-through' : span.match ? 'underline' : undefined,
      }}
    >
      {span.text}
    </Text>
  );
}

type RowProps = {
  index: number;
  raw: string;
  query: string;
  maxChars: number;
  selected: boolean;
  error: boolean;
  hidden: boolean;
  labels: NativeLogLabels;
  onAnchor?: (anchor: string) => void;
};

const Row = memo(function Row({ index, raw, query, maxChars, selected, error, hidden, labels, onAnchor }: RowProps) {
  const t = useTheme();
  const LineNumber = onAnchor ? Pressable : View;
  const parsed = useMemo(() => parseLogLine(raw, { maxChars }), [raw, maxChars]);
  const spans = useMemo(() => (query ? highlightSpans(parsed.spans, query) : parsed.spans), [parsed, query]);
  const n = index + 1;
  return (
    <View
      accessibilityElementsHidden={hidden}
      importantForAccessibility={hidden ? 'no-hide-descendants' : 'auto'}
      style={{ flexDirection: 'row', backgroundColor: selected ? t.selection : undefined }}
      testID={`log-line-${n}`}
    >
      <LineNumber
        role={onAnchor ? 'link' : undefined}
        accessible={Boolean(onAnchor)}
        accessibilityElementsHidden={!onAnchor}
        importantForAccessibility={onAnchor ? 'auto' : 'no-hide-descendants'}
        accessibilityLabel={onAnchor ? `${labels.copyLink} ${n}` : undefined}
        onPress={onAnchor ? () => onAnchor(logAnchor(n)) : undefined}
        style={{ minWidth: 52, minHeight: 28, paddingHorizontal: t.sp3, justifyContent: 'center', alignItems: 'flex-end' }}
      >
        <Text style={{ color: selected ? t.fg : t.fg2, fontSize: t.fs1, fontFamily: monoFamily }}>{n}</Text>
      </LineNumber>
      <Text
        accessible
        accessibilityRole="text"
        accessibilityLabel={labels.line(n, `${error ? labels.errorPrefix : ''}${parsed.plain}`)}
        style={{ flex: 1, color: error && !selected ? t.logStderr : t.fg, fontSize: t.fs1, fontFamily: monoFamily, paddingVertical: 4, paddingEnd: t.sp3 }}
      >
        {spans.map((span, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: spans are positional and never reordered
          <SpanText key={i} span={span} theme={t} selected={selected} />
        ))}
        {parsed.hidden > 0 ? <Text style={{ color: t.fg2, fontStyle: 'italic' }}>{` ${labels.charactersHidden(parsed.hidden)}`}</Text> : null}
      </Text>
    </View>
  );
});

export type LogViewerProps = {
  label: string;
  lines: readonly string[];
  height?: number;
  follow?: boolean;
  defaultFollow?: boolean;
  onFollowChange?: (following: boolean) => void;
  announce?: boolean;
  defaultAnnounce?: boolean;
  onAnnounceChange?: (announce: boolean) => void;
  defaultQuery?: string;
  anchor?: string;
  onAnchor?: (anchor: string) => void;
  isError?: (index: number) => boolean;
  maxLineChars?: number;
  labels?: Partial<NativeLogLabels>;
};

export function LogViewer({
  label,
  lines,
  height = 320,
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
  maxLineChars = Math.min(DEFAULT_MAX_LINE_CHARS, 1000),
  labels,
}: LogViewerProps) {
  const t = useTheme();
  const l = useMemo<NativeLogLabels>(
    () => ({ ...defaultLogLabels, newLines: (count) => `${count} new lines`, line: (number, text) => `Line ${number}: ${text}`, ...labels }),
    [labels],
  );
  const list = useRef<FlashListRef<string>>(null);
  const [innerFollow, setInnerFollow] = useState(defaultFollow);
  const following = follow ?? innerFollow;
  const [innerAnnounce, setInnerAnnounce] = useState(defaultAnnounce);
  const announce = announceProp ?? innerAnnounce;
  const [query, setQuery] = useState(defaultQuery);
  const deferred = useDeferredValue(query);
  const [current, setCurrent] = useState(0);
  const [first, setFirst] = useState(1);
  const [last, setLast] = useState(1);
  const { range, onViewableItemsChanged } = useViewableRange();
  const count = lines.length;
  const marked = anchor ? parseLogAnchor(anchor) : undefined;

  const setFollowing = (next: boolean) => {
    if (next !== following) {
      setInnerFollow(next);
      onFollowChange?.(next);
    }
  };

  const matches = useMemo(() => searchLines(lines, deferred), [lines, deferred]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new query starts again from the first match
  useEffect(() => setCurrent(0), [deferred]);
  const matchIndex = matches.length === 0 ? -1 : Math.min(current, matches.length - 1);

  const go = (delta: 1 | -1) => {
    if (matches.length === 0) return;
    const next = (matchIndex + delta + matches.length) % matches.length;
    setCurrent(next);
    setFollowing(false);
    list.current?.scrollToIndex({ index: matches[next] as number, animated: false, viewPosition: 0.4 });
  };

  // Keep the end in view while following.
  useEffect(() => {
    if (following && count > 0) list.current?.scrollToEnd({ animated: false });
  }, [following, count]);

  const anchorFrom = marked?.from;
  // biome-ignore lint/correctness/useExhaustiveDependencies: only a change of the anchor scrolls
  useEffect(() => {
    if (anchorFrom === undefined) return;
    setFollowing(false);
    list.current?.scrollToIndex({ index: anchorFrom - 1, animated: false, viewPosition: 0.3 });
  }, [anchorFrom]);

  // One coalesced announcement of the lines that arrived while following.
  const announced = useRef({ at: 0, count });
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  // biome-ignore lint/correctness/useExhaustiveDependencies: only growth of the log while announcing and following matters
  useEffect(() => {
    if (!announce || !following) {
      announced.current.count = count;
      return;
    }
    const pending = count - announced.current.count;
    if (pending <= 0) return;
    const wait = Math.max(0, announced.current.at + ANNOUNCE_EVERY_MS - Date.now());
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      announced.current = { at: Date.now(), count };
      AccessibilityInfo.announceForAccessibility(l.newLines(pending));
    }, wait);
    return () => clearTimeout(timer.current);
  }, [count, announce, following]);

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, layoutMeasurement, contentSize } = e.nativeEvent;
    const atEnd = isAtEnd({ offset: contentOffset.y, viewport: layoutMeasurement.height, content: contentSize.height }, 4);
    if (atEnd !== following && contentOffset.y > 0) setFollowing(atEnd);
  };

  const linkLine = matchIndex >= 0 ? (matches[matchIndex] as number) + 1 : Math.max(1, first);
  return (
    <View accessibilityLabel={label} style={{ gap: t.sp4 }} testID="log-viewer">
      <TextInput
        accessibilityLabel={l.search}
        placeholder={l.search}
        placeholderTextColor={t.fg3}
        value={query}
        onChangeText={setQuery}
        returnKeyType="search"
        onSubmitEditing={() => go(1)}
        autoCapitalize="none"
        autoCorrect={false}
        style={{
          minHeight: 44,
          color: t.fg,
          fontSize: t.fs2,
          backgroundColor: t.surfaceSunk,
          borderColor: t.borderStrong,
          borderWidth: 1,
          borderRadius: t.rMd,
          paddingHorizontal: t.sp5,
        }}
        testID="log-search"
      />
      <Text role="status" accessibilityLiveRegion="polite" style={{ color: t.fg2, fontSize: t.fs1 }}>
        {deferred === '' ? ' ' : matches.length === 0 ? l.noMatches : l.matches(matchIndex + 1, matches.length)}
      </Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.sp4 }}>
        <Button disabled={matches.length === 0} onPress={() => go(-1)}>
          {l.previous}
        </Button>
        <Button disabled={matches.length === 0} onPress={() => go(1)}>
          {l.next}
        </Button>
        <Button
          accessibilityState={{ selected: following }}
          onPress={() => {
            setFollowing(!following);
            if (!following) list.current?.scrollToEnd({ animated: false });
          }}
        >
          {following ? l.pause : l.follow}
        </Button>
        {onAnchor ? <Button disabled={count === 0} onPress={() => onAnchor(logAnchor(linkLine))}>{`${l.copyLink} ${linkLine}`}</Button> : null}
      </View>
      <Switch
        label={l.announce}
        value={announce}
        onValueChange={(next) => {
          setInnerAnnounce(next);
          onAnnounceChange?.(next);
        }}
      />
      <Text style={{ color: t.fg2, fontSize: t.fs1 }}>{following ? l.following : l.paused}</Text>
      <View
        style={{ height, backgroundColor: t.surfaceSunk, borderColor: t.border, borderWidth: 1, borderRadius: t.rMd, overflow: 'hidden' }}
        role="list"
        accessibilityLabel={label}
      >
        {count === 0 ? (
          <Text style={{ color: t.fg2, fontSize: t.fs2, padding: t.sp5 }}>{l.empty}</Text>
        ) : (
          <FlashList
            ref={list}
            testID="log-list"
            data={lines as string[]}
            keyExtractor={(_, i) => String(i)}
            extraData={{ deferred, anchor, range }}
            onScroll={onScroll}
            scrollEventThrottle={64}
            onViewableItemsChanged={(info) => {
              onViewableItemsChanged(info);
              const indexes = info.viewableItems.map((v) => v.index).filter((n): n is number => typeof n === 'number');
              if (indexes.length > 0) {
                setFirst(Math.min(...indexes) + 1);
                setLast(Math.max(...indexes) + 1);
              }
            }}
            renderItem={({ item, index }) => (
              <Row
                index={index}
                raw={item}
                query={deferred}
                maxChars={maxLineChars}
                selected={marked !== undefined && index + 1 >= marked.from && index + 1 <= marked.to}
                error={isError?.(index) ?? false}
                hidden={isHiddenRow(range, index)}
                labels={l}
                onAnchor={onAnchor}
              />
            )}
          />
        )}
      </View>
      <Text style={{ color: t.fg2, fontSize: t.fs1 }}>{count === 0 ? ' ' : l.range(first, Math.min(count, last), count)}</Text>
    </View>
  );
}
