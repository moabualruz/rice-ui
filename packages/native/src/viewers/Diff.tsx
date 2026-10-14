import {
  buildDiff,
  type DiffFile,
  type DiffHunk,
  type DiffInput,
  type DiffLabels,
  type DiffLine,
  defaultDiffLabels,
  describeLine,
  neutralize,
  safeLine,
  ViewerError,
} from '@moabualruz/rice-ui-core/viewers';
import { FlashList, type FlashListRef } from '@shopify/flash-list';
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Button } from '../Button.tsx';
import { useTheme } from '../theme.tsx';
import { isHiddenRow, monoFamily, useViewableRange } from './range.ts';

// The native Diff is the read-only fallback of the web Diff (ticket rice-ui-v1/21): one unified list over FlashList with the
// same lines, the same numbers and the same words ("Added line 12: text"), and the same per hunk controls slot. There is no
// split layout and no syntax coloring on a phone: a line is a row of text that wraps. Rendering is bounded: `maxLines` lines at
// first and a "Show more" button, and one line shows at most `maxLineChars` characters (500 here; a phone shows little of a long
// line anyway). Text goes through neutralize, so a bidirectional control or a control character is a visible <U+XXXX> marker.

type Item =
  | { type: 'file'; key: string; file: DiffFile }
  | { type: 'hunk'; key: string; file: DiffFile; hunk: DiffHunk; number: number; total: number }
  | { type: 'line'; key: string; line: DiffLine };

type Words = DiffLabels & { showMore: (count: number) => string; invalid: (code: string, message: string) => string };
const defaultWords: Words = {
  ...defaultDiffLabels,
  showMore: (count) => `Show ${count} more lines`,
  invalid: (code, message) => `This change cannot be shown (${code}): ${message}`,
};

export type DiffProps = DiffInput & {
  /** The accessible name of the diff ("Changes to config.yaml"). */
  label: string;
  /** The anchor id of the selected line; the list scrolls to it when it changes. */
  anchor?: string;
  /** Called with a line's anchor when a line is pressed. */
  onAnchor?: (anchor: string) => void;
  renderHunkControls?: (context: { file: DiffFile; hunk: DiffHunk }) => ReactNode;
  maxLineChars?: number;
  maxLines?: number;
  labels?: Partial<Words>;
};

export function Diff(props: DiffProps) {
  const { label, anchor, onAnchor, renderHunkControls, maxLineChars = 500, maxLines = 5000, labels } = props;
  const LineRow = onAnchor ? Pressable : View;
  const t = useTheme();
  const words = useMemo<Words>(() => ({ ...defaultWords, ...labels }), [labels]);
  const input: DiffInput =
    'patch' in props
      ? { patch: props.patch, maxChars: props.maxChars }
      : { before: props.before, after: props.after, oldName: props.oldName, newName: props.newName, context: props.context, maxChars: props.maxChars };
  // The inputs themselves are the dependencies: strings compare by reference first, and by content only when they differ.
  // biome-ignore lint/correctness/useExhaustiveDependencies: the input object is rebuilt each render from these fields
  const built = useMemo(() => {
    try {
      return { model: buildDiff(input) };
    } catch (error) {
      if (error instanceof ViewerError) return { error };
      throw error;
    }
  }, [
    input.maxChars,
    'patch' in input ? input.patch : input.before,
    'patch' in input ? undefined : input.after,
    'patch' in input ? undefined : input.oldName,
    'patch' in input ? undefined : input.newName,
    'patch' in input ? undefined : input.context,
  ]);
  const [limit, setLimit] = useState(maxLines);
  const list = useRef<FlashListRef<Item>>(null);
  const { range, onViewableItemsChanged } = useViewableRange();

  const model = built.model;
  const { items, hidden } = useMemo(() => {
    const out: Item[] = [];
    if (!model) return { items: out, hidden: 0 };
    let budget = limit;
    let number = 0;
    for (const file of model.files) {
      out.push({ type: 'file', key: `f${file.index}`, file });
      for (const hunk of file.hunks) {
        number++;
        out.push({ type: 'hunk', key: `f${file.index}h${hunk.index}`, file, hunk, number, total: model.hunks });
        for (const line of hunk.lines) {
          if (budget <= 0) break;
          budget--;
          out.push({ type: 'line', key: line.anchor, line });
        }
      }
    }
    return { items: out, hidden: Math.max(0, model.lines - limit) };
  }, [model, limit]);

  const anchorIndex = anchor ? items.findIndex((i) => i.type === 'line' && i.line.anchor === anchor) : -1;
  useEffect(() => {
    if (anchorIndex >= 0) list.current?.scrollToIndex({ index: anchorIndex, animated: false, viewPosition: 0.3 });
  }, [anchorIndex]);

  if (built.error) {
    return (
      <Text role="alert" style={{ color: t.fg, backgroundColor: t.dangerSoft, borderColor: t.danger, borderWidth: 1, borderRadius: t.rMd, padding: t.sp5, fontSize: t.fs2 }}>
        {words.invalid(built.error.code, built.error.message)}
      </Text>
    );
  }
  const diff = built.model as NonNullable<typeof built.model>;
  if (diff.files.length === 0)
    return (
      <Text role="status" style={{ color: t.fg2, fontSize: t.fs2, padding: t.sp5 }}>
        {words.noChanges}
      </Text>
    );

  return (
    <View accessibilityLabel={label} style={{ flex: 1, minHeight: 120 }} testID="diff">
      <Text
        style={{ color: t.fg2, fontSize: t.fs1, paddingVertical: t.sp3 }}
      >{`${diff.files.length === 1 ? '' : `${diff.files.length} files, `}${words.stats(diff.added, diff.removed)}`}</Text>
      <FlashList
        ref={list}
        testID="diff-list"
        data={items}
        keyExtractor={(item) => item.key}
        getItemType={(item) => item.type}
        extraData={{ range, anchor }}
        onViewableItemsChanged={onViewableItemsChanged}
        ListFooterComponent={
          hidden > 0 ? (
            <View style={{ padding: t.sp4 }}>
              <Button onPress={() => setLimit((n) => n + maxLines)}>{words.showMore(hidden)}</Button>
            </View>
          ) : null
        }
        renderItem={({ item, index }) => {
          const gone = isHiddenRow(range, index);
          const hide = { accessibilityElementsHidden: gone, importantForAccessibility: gone ? ('no-hide-descendants' as const) : ('auto' as const) };
          if (item.type === 'file')
            return (
              <View {...hide} style={{ backgroundColor: t.surface2, padding: t.sp4, borderBottomColor: t.border, borderBottomWidth: 1 }}>
                <Text role="heading" style={{ color: t.fg, fontSize: t.fs2, fontWeight: '600' }}>
                  {words.file(neutralize(item.file.newName ?? item.file.oldName ?? ''))}
                </Text>
                <Text style={{ color: t.fg2, fontSize: t.fs1 }}>{words.stats(item.file.added, item.file.removed)}</Text>
              </View>
            );
          if (item.type === 'hunk')
            return (
              <View {...hide} style={{ backgroundColor: t.diffContext, padding: t.sp4, gap: t.sp3, borderBottomColor: t.border, borderBottomWidth: 1 }}>
                <Text
                  role="heading"
                  style={{ color: t.fg2, fontSize: t.fs1, fontFamily: monoFamily }}
                >{`${words.hunk(item.number, item.total, item.hunk.header)}; ${words.stats(item.hunk.added, item.hunk.removed)}`}</Text>
                {renderHunkControls ? <View style={{ flexDirection: 'row', gap: t.sp4, flexWrap: 'wrap' }}>{renderHunkControls({ file: item.file, hunk: item.hunk })}</View> : null}
              </View>
            );
          const { line } = item;
          const safe = safeLine(line.text, maxLineChars);
          const selected = line.anchor === anchor;
          const tint = line.kind === 'add' ? t.diffAdd : line.kind === 'remove' ? t.diffRemove : 'transparent';
          const mark = line.kind === 'add' ? '+' : line.kind === 'remove' ? '-' : line.kind === 'note' ? '\\' : ' ';
          return (
            <LineRow
              {...hide}
              role={onAnchor ? 'button' : undefined}
              accessibilityRole={onAnchor ? undefined : 'text'}
              accessible
              accessibilityLabel={describeLine({ ...line, text: safe.text }, words) + (safe.hidden > 0 ? `. ${words.charactersHidden(safe.hidden)}` : '')}
              accessibilityState={{ selected }}
              onPress={onAnchor ? () => onAnchor(line.anchor) : undefined}
              testID={`diff-line-${line.anchor}`}
              style={{ flexDirection: 'row', backgroundColor: selected ? t.selection : tint, minHeight: 28, alignItems: 'flex-start' }}
            >
              <Text
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
                style={{
                  color: selected ? t.fg : t.fg2,
                  fontSize: t.fs1,
                  fontFamily: monoFamily,
                  width: 44,
                  // convention-ok: line numbers are right aligned numerals in every writing direction
                  textAlign: 'right',
                  paddingStart: t.sp3,
                  paddingEnd: t.sp3,
                  paddingTop: 4,
                }}
              >
                {line.newLine ?? line.oldLine ?? ''}
              </Text>
              <Text
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
                style={{ color: t.fg, fontSize: t.fs1, fontFamily: monoFamily, width: 16, paddingTop: 4, fontWeight: '700' }}
              >
                {mark}
              </Text>
              <Text
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
                style={{ color: t.fg, fontSize: t.fs1, fontFamily: monoFamily, flex: 1, paddingTop: 4, paddingEnd: t.sp3, fontStyle: line.kind === 'note' ? 'italic' : 'normal' }}
              >
                {safe.text}
                {safe.hidden > 0 ? ` ${words.charactersHidden(safe.hidden)}` : ''}
              </Text>
            </LineRow>
          );
        }}
      />
    </View>
  );
}
