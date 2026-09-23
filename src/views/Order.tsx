import * as stylex from '@stylexjs/stylex';
import { useState } from 'react';

import { t } from '../tokens/tokens.stylex';
import { getOrder, type Item, type Order as OrderResult } from '../lib/api';
import { useLoad } from '../lib/useLoad';

const styles = stylex.create({
  root: { fontFamily: t.fontBody, fontSize: t.fs2, color: t.fg },
  select: {
    fontFamily: t.fontBody,
    fontSize: t.fs2,
    paddingBlock: t.sp2,
    paddingInline: t.sp4,
    borderWidth: '1px',
    borderStyle: 'solid',
    borderColor: t.border,
    borderRadius: t.rSm,
    backgroundColor: t.bg,
    color: t.fg,
    marginInlineStart: t.sp4,
  },
  row: { paddingBlock: t.sp2, borderBottomWidth: '1px', borderBottomStyle: 'solid', borderBottomColor: t.border },
  h: { fontWeight: t.fwAnnounce, marginTop: t.sp6, marginBottom: t.sp4 },
  muted: { color: t.fg2 },
  open: {
    fontFamily: t.fontBody,
    fontSize: t.fs2,
    color: t.fg,
    backgroundColor: 'transparent',
    borderWidth: 0,
    padding: 0,
    textAlign: 'left',
    cursor: 'pointer',
    textDecoration: { default: 'none', ':hover': 'underline' },
  },
});

const KINDS = ['Issue', 'PullRequest', 'Release'];

// Order shows one kind in execution/merge order (prerequisites first) and any items stuck in a cycle.
// The server's order is kept as-is, so this is a plain numbered list, not the sorting ItemView table.
// With kind Release it is the release timeline; onSelect opens a row in the drawer.
export function Order({
  scope = '',
  load = getOrder,
  onSelect,
}: {
  scope?: string;
  load?: (kind: string, scope: string) => Promise<OrderResult>;
  onSelect?: (it: Item) => void;
}) {
  const [kind, setKind] = useState(KINDS[0]);
  const { data: res, error } = useLoad(() => load(kind, scope), [kind, scope, load]);

  return (
    <div {...stylex.props(styles.root)}>
      <label>
        Kind
        <select {...stylex.props(styles.select)} value={kind} onChange={(e) => setKind(e.target.value)}>
          {KINDS.map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
      </label>
      {error && <p role="alert">{error}</p>}
      {res && (
        <>
          {res.ordered.length === 0 && <p {...stylex.props(styles.muted)}>Nothing to order.</p>}
          <ol aria-label="Ordered">
            {res.ordered.map((it) => (
              <li key={it.id} {...stylex.props(styles.row)}>
                <button {...stylex.props(styles.open)} onClick={() => onSelect?.(it)}>
                  {it.title}
                </button>{' '}
                <span {...stylex.props(styles.muted)}>({it.status})</span>
              </li>
            ))}
          </ol>
          {res.cyclic.length > 0 && (
            <>
              <div {...stylex.props(styles.h)}>In a cycle ({res.cyclic.length})</div>
              <ul aria-label="Cyclic">
                {res.cyclic.map((it) => (
                  <li key={it.id} {...stylex.props(styles.row)}>
                    {it.title}
                  </li>
                ))}
              </ul>
            </>
          )}
        </>
      )}
    </div>
  );
}
