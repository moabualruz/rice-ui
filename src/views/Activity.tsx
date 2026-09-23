import * as stylex from '@stylexjs/stylex';

import { t } from '../tokens/tokens.stylex';
import { getEvents, type ChangeEvent } from '../lib/api';
import { useLoad } from '../lib/useLoad';

const styles = stylex.create({
  list: { listStyle: 'none', margin: 0, padding: 0, fontFamily: t.fontBody, fontSize: t.fs2, color: t.fg },
  row: {
    display: 'grid',
    gridTemplateColumns: '12rem 8rem 10rem 1fr',
    gap: t.sp5,
    paddingBlock: t.sp4,
    borderBottomWidth: '1px',
    borderBottomStyle: 'solid',
    borderBottomColor: t.border,
  },
  muted: { color: t.fg2, fontFamily: t.fontMono },
});

// Activity lists the change log newest first (the server already orders it). reload bumps on each live
// /api/watch event so the list stays current. load is injectable for tests.
export function Activity({ load = getEvents, reload = 0 }: { load?: () => Promise<ChangeEvent[]>; reload?: number }) {
  const { data: events, error } = useLoad(load, [load, reload], true);

  if (error) return <p role="alert">{error}</p>;
  if (!events) return <p>Loading activity...</p>;
  if (events.length === 0) return <p {...stylex.props(styles.muted)}>No activity yet.</p>;
  return (
    <ol aria-label="Activity" {...stylex.props(styles.list)}>
      {events.map((e) => (
        <li key={e.id} {...stylex.props(styles.row)}>
          <span {...stylex.props(styles.muted)}>{e.ts}</span>
          <span {...stylex.props(styles.muted)}>{e.kind}</span>
          <span {...stylex.props(styles.muted)}>{e.actor || 'system'}</span>
          <span>{e.summary}</span>
        </li>
      ))}
    </ol>
  );
}
