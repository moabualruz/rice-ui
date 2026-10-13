import {
  clockTime,
  defaultTimelineLabels,
  groupTimeline,
  neutralize,
  type TimelineEntry,
  type TimelineEvent,
  type TimelineLabels,
  type TimelineLink,
  type TimelineOptions,
} from '@moabualruz/rice-ui-core/viewers';
import { t } from '@moabualruz/rice-ui-tokens/tokens.stylex';
import * as stylex from '@stylexjs/stylex';
import { useMemo, useState } from 'react';

import { ActionButton } from '../aria/ActionButton';
import { Badge } from '../ui/kit';

// Timeline is an ordered list of events grouped by day (ticket rice-ui-v1/21): claim history, document revisions, plan
// lineage, resolution history, session lineage. Each event shows its time, a title, who did it and which record it came
// from, and links into a diff or a lineage view. A day is a heading with a list under it, so a screen reader can jump by
// heading and read "n of m" for the list. An event whose time is not recorded is listed last under its own heading, and
// shows "time not recorded", never a guessed time. The list is bounded: `limit` events, then a button that shows more.

const s = stylex.create({
  root: { display: 'grid', gap: t.sp7, minWidth: 0 },
  day: { display: 'grid', gap: t.sp4 },
  dayHead: { margin: 0, fontSize: t.fs2, fontWeight: t.fwEmph, color: t.fg, fontVariantNumeric: 'tabular-nums' },
  list: { listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 0, borderInlineStart: `2px solid ${t.border}`, marginInlineStart: t.sp3 },
  item: { display: 'grid', gap: t.sp2, paddingBlock: t.sp4, paddingInlineStart: t.sp6, position: 'relative', minWidth: 0 },
  head: { display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', columnGap: t.sp5, rowGap: t.sp2 },
  time: { color: t.fg2, fontVariantNumeric: 'tabular-nums', fontSize: t.fs1, fontFamily: t.fontMono },
  title: { fontWeight: t.fwEmph, color: t.fg, overflowWrap: 'anywhere' },
  detail: { margin: 0, color: t.fg2, overflowWrap: 'anywhere' },
  meta: { display: 'flex', flexWrap: 'wrap', columnGap: t.sp5, rowGap: t.sp1, color: t.fg2, fontSize: t.fs1, overflowWrap: 'anywhere' },
  links: { display: 'flex', flexWrap: 'wrap', gap: t.sp4 },
  link: {
    display: 'inline-flex',
    alignItems: 'center',
    minHeight: '28px',
    color: t.accentText,
    overflowWrap: 'anywhere',
    outlineStyle: { default: 'none', ':focus-visible': 'solid' },
    outlineWidth: '2px',
    outlineOffset: '2px',
    outlineColor: t.focus,
  },
  empty: { color: t.fg2 },
  more: { display: 'flex', justifyContent: 'center' },
});

export type TimelineProps = TimelineOptions & {
  /** The accessible name of the list ("Claim history"). */
  label: string;
  events: readonly TimelineEvent[];
  /** Called when a link without an href (a target) is chosen; an href link is a normal anchor. */
  onOpen?: (link: TimelineLink, event: TimelineEvent) => void;
  /** The most events drawn before "Show more". Default 200. */
  limit?: number;
  /** The level of the day headings. Default 3. */
  headingLevel?: 2 | 3 | 4 | 5;
  labels?: Partial<TimelineLabels>;
};

function EventItem({ entry, timeZone, labels, onOpen }: { entry: TimelineEntry; timeZone?: string; labels: TimelineLabels; onOpen?: TimelineProps['onOpen'] }) {
  const e = entry.event;
  return (
    <li {...stylex.props(s.item)}>
      <div {...stylex.props(s.head)}>
        {entry.ms === undefined ? (
          <span {...stylex.props(s.time)}>{labels.unknownTime}</span>
        ) : (
          <time dateTime={new Date(entry.ms).toISOString()} {...stylex.props(s.time)}>
            {clockTime(entry.ms, timeZone)}
          </time>
        )}
        <span {...stylex.props(s.title)}>{neutralize(e.title)}</span>
        {e.status && <Badge tone={e.tone}>{neutralize(e.status)}</Badge>}
      </div>
      {e.detail && <p {...stylex.props(s.detail)}>{neutralize(e.detail)}</p>}
      {(e.actor || e.source) && (
        <div {...stylex.props(s.meta)}>
          {e.actor && <span>{labels.by(neutralize(e.actor.kind ? `${e.actor.name} (${e.actor.kind})` : e.actor.name))}</span>}
          {e.source && <span>{labels.from(neutralize(e.source))}</span>}
        </div>
      )}
      {e.links && e.links.length > 0 && (
        <div {...stylex.props(s.links)}>
          {e.links.map((link) =>
            link.href ? (
              <a key={`${link.label}:${link.href}`} href={link.href} {...stylex.props(s.link)}>
                {neutralize(link.label)}
              </a>
            ) : (
              <ActionButton key={`${link.label}:${link.target}`} small variant="ghost" onPress={() => onOpen?.(link, e)}>
                {neutralize(link.label)}
              </ActionButton>
            ),
          )}
        </div>
      )}
    </li>
  );
}

export function Timeline({ label, events, timeZone, order, onOpen, limit = 200, headingLevel = 3, labels }: TimelineProps) {
  const l = useMemo<TimelineLabels>(() => ({ ...defaultTimelineLabels, ...labels }), [labels]);
  const [shown, setShown] = useState(limit);
  const days = useMemo(() => groupTimeline(events, { timeZone, order }), [events, timeZone, order]);
  const Head = `h${headingLevel}` as 'h3';
  if (days.length === 0)
    return (
      <p role="status" {...stylex.props(s.empty)}>
        {l.empty}
      </p>
    );
  let budget = shown;
  const total = events.length;
  return (
    <section aria-label={label} {...stylex.props(s.root)}>
      {days.map((day) => {
        if (budget <= 0) return null;
        const entries = day.entries.slice(0, budget);
        budget -= entries.length;
        const title = day.key === 'unknown' ? l.unknownDay : day.key;
        return (
          <section key={day.key} aria-label={l.dayLabel(title, day.entries.length)} {...stylex.props(s.day)}>
            <Head {...stylex.props(s.dayHead)}>{title}</Head>
            <ol {...stylex.props(s.list)}>
              {entries.map((entry) => (
                <EventItem key={entry.event.id} entry={entry} timeZone={timeZone} labels={l} onOpen={onOpen} />
              ))}
            </ol>
          </section>
        );
      })}
      {total > shown && (
        <div {...stylex.props(s.more)}>
          <ActionButton onPress={() => setShown((n) => n + limit)}>{l.more(Math.min(limit, total - shown))}</ActionButton>
        </div>
      )}
    </section>
  );
}
