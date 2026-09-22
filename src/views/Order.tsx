import * as stylex from '@stylexjs/stylex';
import { useEffect, useState } from 'react';

import { color, space, font, text, radius } from '../tokens/tokens.stylex';
import { getOrder, type Item, type Order as OrderResult } from '../lib/api';

const styles = stylex.create({
  root: { fontFamily: font.sans, fontSize: text.bodySmSize, color: color.fg },
  select: {
    fontFamily: font.sans,
    fontSize: text.bodySmSize,
    paddingBlock: space.s1,
    paddingInline: space.s2,
    borderWidth: '1px',
    borderStyle: 'solid',
    borderColor: color.line,
    borderRadius: radius.sm,
    backgroundColor: color.bg,
    color: color.fg,
    marginInlineStart: space.s2,
  },
  row: { paddingBlock: space.s1, borderBottomWidth: '1px', borderBottomStyle: 'solid', borderBottomColor: color.line },
  h: { fontWeight: text.weightSemibold, marginTop: space.s4, marginBottom: space.s2 },
  muted: { color: color.muted },
  open: {
    fontFamily: font.sans,
    fontSize: text.bodySmSize,
    color: color.fg,
    background: 'none',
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
  const [res, setRes] = useState<OrderResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setRes(null);
    setError(null);
    load(kind, scope)
      .then(setRes)
      .catch((e) => setError(String(e)));
  }, [kind, scope, load]);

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
