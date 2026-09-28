import * as stylex from '@stylexjs/stylex';
import { useState } from 'react';

import { t } from '../tokens/tokens.stylex';
import { getOrder, type Item, type Order as OrderResult } from '../lib/api';
import { shortId, statusOf } from '../lib/status';
import { useLoad } from '../lib/useLoad';
import { Icon, kindIcon } from '../ui/Icon';
import { Empty, Failed, Seg, Skeleton, Status, ViewHead, tb, x } from '../ui/kit';

// Order shows one kind in execution and merge order (prerequisites first), then any items stuck in a
// dependency cycle. The server's order is kept as-is; with kind Release it is the release timeline.
// onSelect opens a row in the drawer.
const s = stylex.create({
  n: { color: t.fg3, fontVariantNumeric: 'tabular-nums', width: '48px' },
  cell: { display: 'flex', alignItems: 'center', gap: t.sp3, minWidth: 0 },
  icon: { color: t.fg3 },
  h2: { marginTop: t.sp10, marginBottom: t.sp3, fontFamily: t.fontDisplay, fontSize: t.fs3, fontWeight: t.fwAnnounce, color: t.danger, display: 'flex', alignItems: 'center', gap: t.sp3 },
  p: { marginTop: 0, marginBottom: t.sp5, color: t.fg2, maxWidth: t.measure },
  seg: { marginBottom: t.sp5 },
});

const KINDS = ['Issue', 'PullRequest', 'Release'] as const;
type Kind = (typeof KINDS)[number];

function Rows({ items, label, onSelect }: { items: Item[]; label: string; onSelect?: (it: Item) => void }) {
  return (
    <table {...stylex.props(tb.table)} aria-label={label}>
      <thead>
        <tr>
          {(
            [
              ['#'],
              ['Item'],
              ['Status'],
            ] as const
          ).map(([h]) => (
            <th key={h} scope="col" {...stylex.props(tb.th)}>
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {items.map((it, i) => {
          const st = statusOf(it);
          return (
            <tr key={it.id} tabIndex={0} onClick={() => onSelect?.(it)} onKeyDown={(e) => e.key === 'Enter' && onSelect?.(it)} {...stylex.props(tb.row)}>
              <td {...stylex.props(tb.td, s.n)}>{i + 1}</td>
              <td {...stylex.props(tb.td)}>
                <div {...stylex.props(s.cell, tb.t1)}>
                  <Icon name={kindIcon(it.kind)} xstyle={s.icon} />
                  {it.title}
                </div>
                <div {...stylex.props(tb.t2)}>
                  <span {...stylex.props(x.mono)}>{shortId(it.id)}</span>
                  {it.repository && ` · ${it.repository}`}
                </div>
              </td>
              <td {...stylex.props(tb.td)}>
                <Status tone={st.tone} word={st.word} />
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

export function Order({ scope = '', load = getOrder, onSelect, reload = 0 }: { scope?: string; load?: (kind: string, scope: string) => Promise<OrderResult>; onSelect?: (it: Item) => void; reload?: number }) {
  const [kind, setKind] = useState<Kind>('Issue');
  const [rev, setRev] = useState(0);
  const { data: res, error } = useLoad(() => load(kind, scope), [kind, scope, load, rev, reload]);

  return (
    <>
      <ViewHead title="Order" sub="Execution and merge order: prerequisites first, so each row can start once the rows above it are done." />
      <div {...stylex.props(s.seg)}>
        <Seg label="Kind" value={kind} onChange={setKind} options={KINDS.map((k) => ({ value: k, label: k }))} />
      </div>
      {error ? (
        <Failed what={`the ${kind} order`} error={error} retry={() => setRev((r) => r + 1)} />
      ) : !res ? (
        <Skeleton label="Loading order" />
      ) : (
        <>
          {res.ordered.length === 0 ? <Empty title="Nothing to order">No open {kind} items in this scope.</Empty> : <Rows items={res.ordered} label="Ordered" onSelect={onSelect} />}
          {res.cyclic.length > 0 && (
            <section aria-labelledby="cyclic-h">
              <h2 id="cyclic-h" {...stylex.props(s.h2)}>
                <Icon name="i-alert" />
                In a cycle ({res.cyclic.length})
              </h2>
              <p {...stylex.props(s.p)}>These items depend on each other in a loop, so none of them can go first. Remove one of the edges between them to break it.</p>
              <Rows items={res.cyclic} label="Cyclic" onSelect={onSelect} />
            </section>
          )}
        </>
      )}
    </>
  );
}
