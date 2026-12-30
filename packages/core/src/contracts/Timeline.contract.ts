import type { TimelineEvent, TimelineLabels, TimelineLink, TimelineOptions } from '../timeline.js';

// The Timeline contract: the one props type the web (packages/web/src/viewers/Timeline.tsx) and native
// (packages/native/src/viewers/Timeline.tsx) renderers both take (docs/STANDARD.md). The English words are
// defaultTimelineLabels in @moabualruz/rice-ui-core/viewers.

export type TimelineProps = TimelineOptions & {
  /** The accessible name of the list ("Claim history"). */
  label: string;
  events: readonly TimelineEvent[];
  /** Called when a link is chosen. On web an href link is a normal anchor and this runs for a link without an href (a target). */
  onOpen?: (link: TimelineLink, event: TimelineEvent) => void;
  /** The most events drawn before "Show more", at least 1. Default 200 on web, 100 on native. */
  limit?: number;
  /** Web only: the level of the day headings. Default 3. Ignored on native. */
  headingLevel?: 2 | 3 | 4 | 5;
  labels?: Partial<TimelineLabels>;
};
