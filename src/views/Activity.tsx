import * as stylex from '@stylexjs/stylex';
import { useEffect, useState } from 'react';

import { t } from '../tokens/tokens.stylex';
import { bp } from '../ui/media.stylex';
import { getEvents, type ChangeEvent, type Item } from '../lib/api';
import { subscribeLiveMessages } from '../lib/live';
import { ago, shortId } from '../lib/status';
import { useLoad } from '../lib/useLoad';
import { Badge, Button, Empty, Failed, Skeleton, ViewHead, Who, tb, x } from '../ui/kit';
import { useTimeLabelClock } from './useMetricFreshnessClock';

// Activity is the change log, newest first (the server orders it): who changed what, when, on which
// nodes. The actor and kind filters refetch the server's matching trail (J9: filter Activity by an
// agent); pushed events join the list only when they match both. reconcile bumps when the event stream
// needs a snapshot refresh. load is injectable.
const s = stylex.create({
  bar: { display: 'flex', flexWrap: 'wrap', gap: t.sp5, alignItems: 'center', marginBottom: t.sp5 },
  chips: { display: 'flex', flexWrap: 'wrap', gap: t.sp2 },
  chip: {
    borderWidth: 0,
    paddingBlock: '1px',
    paddingInline: t.sp3,
    borderRadius: t.rXs,
    backgroundColor: { default: t.surface2, [bp.hover]: { default: t.surface2, ':hover': t.border } },
    boxShadow: `inset 0 0 0 1px ${t.border}`,
    fontFamily: t.fontMono,
    fontSize: '11.5px',
    color: t.fg,
    cursor: 'pointer',
  },
  time: { color: t.fg3, fontSize: t.fs1, whiteSpace: 'nowrap' },
  more: { marginTop: t.sp5 },
});

const PAGE = 50;

export function Activity({
  load = getEvents,
  reconcile = 0,
  onOpen,
  now: nowOverride,
  actor: initialActor = '',
}: {
  load?: (limit?: number, filter?: { actor?: string; kind?: string }) => Promise<ChangeEvent[]>;
  reconcile?: number;
  onOpen?: (it: Item) => void;
  now?: number;
  // actor presets the actor filter (#/activity?actor=, a Person page's See activity).
  actor?: string;
}) {
  const [limit, setLimit] = useState(PAGE);
  const [actor, setActor] = useState(initialActor);
  const [kind, setKind] = useState('');
  const [rev, setRev] = useState(0);
  // Actors seen so far stay offered after filtering to one of them.
  const [actors, setActors] = useState<string[]>(initialActor ? [initialActor] : []);
  const [pushed, setPushed] = useState<{ actor: string; events: ChangeEvent[] }>({ actor: initialActor, events: [] });
  useEffect(
    () => subscribeLiveMessages((event) => {
      if (event.kind === 'bootstrap' || event.kind === 'reset') {
        setPushed({ actor, events: [] });
        return;
      }
      if (actor && event.actor !== actor) return;
      const eventActor = event.actor;
      if (eventActor) setActors((current) => [...new Set([...current, eventActor])].sort());
      setPushed((current) => {
        const previous = current.actor === actor ? current.events : [];
        if (previous.some((item) => item.id === event.id)) return current;
        return { actor, events: [event, ...previous].sort((a, b) => b.id - a.id).slice(0, limit) };
      });
    }),
    [actor, limit],
  );
  const { data: events, error } = useLoad(
    () =>
      load(limit, { ...(actor ? { actor } : {}), ...(kind ? { kind } : {}) }).then((es) => {
        setActors((a) => [...new Set([...a, ...es.map((e) => e.actor).filter((v): v is string => !!v)])].sort());
        return es;
      }),
    [load, reconcile, limit, actor, kind, rev],
    true,
    [load, limit, actor, kind],
  );
  const recent = pushed.actor === actor ? pushed.events : [];
  const currentEvents = events
    ? [...new Map([...events, ...recent].map((event) => [event.id, event])).values()]
        .sort((a, b) => b.id - a.id)
        .slice(0, limit)
    : null;
  const now = useTimeLabelClock(currentEvents?.map((event) => event.ts) ?? [], nowOverride);

  const head = <ViewHead title="Activity" sub={currentEvents ? `${currentEvents.length} changes, newest first${actor ? `, by ${actor}` : ''}.` : 'Every change to the graph, newest first.'} />;
  if (error)
    return (
      <>
        {head}
        <Failed what="activity" error={error} retry={() => setRev((r) => r + 1)} />
      </>
    );
  if (!currentEvents)
    return (
      <>
        {head}
        <Skeleton label="Loading activity" />
      </>
    );

  const kinds = [...new Set(currentEvents.map((e) => e.kind))].sort();
  const rows = kind ? currentEvents.filter((e) => e.kind === kind) : currentEvents;
  const open = (id: string) => onOpen?.({ id, kind: '', title: id, status: '', blockedBy: 0, unblocks: 0 });

  return (
    <>
      {head}
      <div {...stylex.props(s.bar)}>
        <select aria-label="Actor" value={actor} onChange={(e) => setActor(e.target.value)} {...stylex.props(x.select)}>
          <option value="">Anyone</option>
          {actors.map((a) => (
            <option key={a}>{a}</option>
          ))}
        </select>
        <select aria-label="Change kind" value={kind} onChange={(e) => setKind(e.target.value)} {...stylex.props(x.select)}>
          <option value="">All changes</option>
          {kinds.map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
      </div>
      {rows.length === 0 ? (
        <Empty title="No activity yet">Changes from syncs, agents and people show here as they happen.</Empty>
      ) : (
        <table {...stylex.props(tb.table)} aria-label="Activity">
          <thead>
            <tr>
              {(
                [
                  ['When'],
                  ['Change'],
                  ['Who', tb.hideSm],
                  ['Summary'],
                  ['Nodes', tb.hideMd],
                ] as const
              ).map(([h, hide]) => (
                <th key={h} scope="col" {...stylex.props(tb.th, hide)}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((e) => (
              <tr key={e.id}>
                <td {...stylex.props(tb.td, s.time)} title={e.ts}>
                  {ago(e.ts, now) || e.ts}
                </td>
                <td {...stylex.props(tb.td)}>
                  <Badge>{e.kind}</Badge>
                </td>
                <td {...stylex.props(tb.td, tb.hideSm)}>
                  <Who name={e.actor || 'system'} />
                </td>
                <td {...stylex.props(tb.td, tb.t1)}>{e.summary}</td>
                <td {...stylex.props(tb.td, tb.hideMd)}>
                  <span {...stylex.props(s.chips)}>
                    {(e.nodes ?? []).map((n) => (
                      <button key={n} type="button" title={n} onClick={() => open(n)} {...stylex.props(s.chip)}>
                        {shortId(n)}
                      </button>
                    ))}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {currentEvents.length >= limit && (
        <Button xstyle={s.more} onClick={() => setLimit((l) => l + PAGE)}>
          Load more
        </Button>
      )}
    </>
  );
}
