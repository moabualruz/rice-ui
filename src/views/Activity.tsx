import * as stylex from '@stylexjs/stylex';
import { useEffect, useState } from 'react';

import { color, space, font, text } from '../tokens/tokens.stylex';
import { getEvents, type ChangeEvent } from '../lib/api';

const styles = stylex.create({
  list: { listStyle: 'none', margin: 0, padding: 0, fontFamily: font.sans, fontSize: text.bodySmSize, color: color.fg },
  row: {
    display: 'grid',
    gridTemplateColumns: '12rem 8rem 10rem 1fr',
    gap: space.s3,
    paddingBlock: space.s2,
    borderBottomWidth: '1px',
    borderBottomStyle: 'solid',
    borderBottomColor: color.line,
  },
  muted: { color: color.muted, fontFamily: font.mono },
});

// Activity lists the change log newest first (the server already orders it). reload bumps on each live
// /api/watch event so the list stays current. load is injectable for tests.
export function Activity({ load = getEvents, reload = 0 }: { load?: () => Promise<ChangeEvent[]>; reload?: number }) {
  const [events, setEvents] = useState<ChangeEvent[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    load()
      .then(setEvents)
      .catch((e) => setError(String(e)));
  }, [load, reload]);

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
