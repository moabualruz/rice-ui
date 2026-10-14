import {
  clockTime,
  defaultTimelineLabels,
  describeEntry,
  groupTimeline,
  neutralize,
  type TimelineEntry,
  type TimelineEvent,
  type TimelineLabels,
  type TimelineLink,
  type TimelineOptions,
} from '@moabualruz/rice-ui-core/viewers';
import { FlashList } from '@shopify/flash-list';
import { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Button } from '../Button.tsx';
import { Badge } from '../status/Badge.tsx';
import { useTheme } from '../theme.tsx';
import { isHiddenRow, useViewableRange } from './range.ts';

// The native Timeline (ticket rice-ui-v1/21): events grouped by day as a FlashList of day headings and event rows, with the
// same model as the web (core timeline.ts): time, title, who did it, which record it came from, status words and links. An
// event row is one accessibility element read as "time, title, by who, from source"; its links are separate buttons, so a link
// is reachable by a screen reader without leaving the row. A time that was not recorded is said, never guessed. The list is
// bounded: `limit` events, then a Show more button.

type Item = { type: 'day'; key: string; title: string; count: number } | { type: 'event'; key: string; entry: TimelineEntry };

export type TimelineProps = TimelineOptions & {
  label: string;
  events: readonly TimelineEvent[];
  /** Called when a link is pressed. A link carries an href and/or an opaque target; the product decides what opening means. */
  onOpen?: (link: TimelineLink, event: TimelineEvent) => void;
  limit?: number;
  labels?: Partial<TimelineLabels>;
};

export function Timeline({ label, events, timeZone, order, onOpen, limit = 100, labels }: TimelineProps) {
  const t = useTheme();
  const l = useMemo<TimelineLabels>(() => ({ ...defaultTimelineLabels, ...labels }), [labels]);
  const [shown, setShown] = useState(limit);
  const { range, onViewableItemsChanged } = useViewableRange();
  const days = useMemo(() => groupTimeline(events, { timeZone, order }), [events, timeZone, order]);
  const { items, remaining } = useMemo(() => {
    const out: Item[] = [];
    let budget = shown;
    for (const day of days) {
      if (budget <= 0) break;
      const entries = day.entries.slice(0, budget);
      budget -= entries.length;
      out.push({ type: 'day', key: `d:${day.key}`, title: day.key === 'unknown' ? l.unknownDay : day.key, count: day.entries.length });
      for (const entry of entries) out.push({ type: 'event', key: `e:${entry.event.id}`, entry });
    }
    return { items: out, remaining: Math.max(0, events.length - shown) };
  }, [days, shown, events.length, l]);

  if (days.length === 0)
    return (
      <Text role="status" style={{ color: t.fg2, fontSize: t.fs2, padding: t.sp5 }}>
        {l.empty}
      </Text>
    );

  return (
    <View accessibilityLabel={label} style={{ flex: 1, minHeight: 120 }} testID="timeline">
      <FlashList
        testID="timeline-list"
        data={items}
        keyExtractor={(item) => item.key}
        getItemType={(item) => item.type}
        extraData={range}
        onViewableItemsChanged={onViewableItemsChanged}
        ListFooterComponent={
          remaining > 0 ? (
            <View style={{ padding: t.sp4 }}>
              <Button onPress={() => setShown((n) => n + limit)}>{l.more(Math.min(limit, remaining))}</Button>
            </View>
          ) : null
        }
        renderItem={({ item, index }) => {
          const gone = isHiddenRow(range, index);
          const hide = { accessibilityElementsHidden: gone, importantForAccessibility: gone ? ('no-hide-descendants' as const) : ('auto' as const) };
          if (item.type === 'day')
            return (
              <Text
                {...hide}
                role="heading"
                accessibilityLabel={l.dayLabel(item.title, item.count)}
                style={{ color: t.fg, fontSize: t.fs3, fontWeight: '600', paddingTop: t.sp6, paddingBottom: t.sp3 }}
              >
                {item.title}
              </Text>
            );
          const { entry } = item;
          const e = entry.event;
          return (
            <View {...hide} style={{ borderStartColor: t.border, borderStartWidth: 2, paddingStart: t.sp5, paddingVertical: t.sp4, gap: t.sp3 }} testID={`timeline-event-${e.id}`}>
              <View
                accessible
                accessibilityRole="text"
                accessibilityLabel={describeEntry(entry, l, timeZone) + (e.status ? `, ${neutralize(e.status)}` : '')}
                style={{ gap: t.sp2 }}
              >
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: t.sp4 }}>
                  <Text style={{ color: t.fg2, fontSize: t.fs1, fontVariant: ['tabular-nums'] }}>{entry.ms === undefined ? l.unknownTime : clockTime(entry.ms, timeZone)}</Text>
                  <Text style={{ color: t.fg, fontSize: t.fs2, fontWeight: '600', flexShrink: 1 }}>{neutralize(e.title)}</Text>
                  {e.status ? (
                    <Badge decorative tone={e.tone}>
                      {neutralize(e.status)}
                    </Badge>
                  ) : null}
                </View>
                {e.detail ? <Text style={{ color: t.fg2, fontSize: t.fs2 }}>{neutralize(e.detail)}</Text> : null}
                {e.actor || e.source ? (
                  <Text style={{ color: t.fg2, fontSize: t.fs1 }}>
                    {[e.actor ? l.by(neutralize(e.actor.kind ? `${e.actor.name} (${e.actor.kind})` : e.actor.name)) : '', e.source ? l.from(neutralize(e.source)) : '']
                      .filter(Boolean)
                      .join(' ')}
                  </Text>
                ) : null}
              </View>
              {e.links && e.links.length > 0 ? (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.sp4 }}>
                  {e.links.map((link) => (
                    <Pressable
                      key={`${link.label}:${link.href ?? link.target}`}
                      role="link"
                      accessibilityLabel={neutralize(link.label)}
                      onPress={() => onOpen?.(link, e)}
                      style={{ minHeight: 44, justifyContent: 'center' }}
                    >
                      <Text style={{ color: t.accentText, fontSize: t.fs2 }}>{neutralize(link.label)}</Text>
                    </Pressable>
                  ))}
                </View>
              ) : null}
            </View>
          );
        }}
      />
    </View>
  );
}
