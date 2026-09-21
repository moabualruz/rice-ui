import * as stylex from '@stylexjs/stylex';
import { useEffect, useState } from 'react';

import { color, space, font, text } from '../tokens/tokens.stylex';
import { getFrontier, type Item } from '../lib/api';

// Styles reference tokens only (DRY, ADR-0002); the hairline rows echo the unified design.
const styles = stylex.create({
  table: {
    fontFamily: font.sans,
    fontSize: text.bodySmSize,
    borderCollapse: 'collapse',
    width: '100%',
    color: color.fg,
  },
  th: {
    textAlign: 'left',
    fontWeight: text.weightMedium,
    paddingBlock: space.s2,
    paddingInline: space.s3,
    borderBottomWidth: '1px',
    borderBottomStyle: 'solid',
    borderBottomColor: color.line,
  },
  cell: {
    paddingBlock: space.s2,
    paddingInline: space.s3,
    borderBottomWidth: '1px',
    borderBottomStyle: 'solid',
    borderBottomColor: color.line,
  },
  num: { textAlign: 'right', fontVariantNumeric: 'tabular-nums' },
});

// Frontier renders the ready-work table with the informative columns (kind, item, status, blockers,
// unblocks). load is injectable so the component is tested without a real network call.
export function Frontier({ load = getFrontier }: { load?: () => Promise<Item[]> }) {
  const [items, setItems] = useState<Item[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    load()
      .then(setItems)
      .catch((e) => setError(String(e)));
  }, [load]);

  if (error) return <p role="alert">{error}</p>;

  return (
    <table {...stylex.props(styles.table)}>
      <thead>
        <tr>
          <th {...stylex.props(styles.th)}>Kind</th>
          <th {...stylex.props(styles.th)}>Item</th>
          <th {...stylex.props(styles.th)}>Status</th>
          <th {...stylex.props(styles.th, styles.num)}>Blockers</th>
          <th {...stylex.props(styles.th, styles.num)}>Unblocks</th>
        </tr>
      </thead>
      <tbody>
        {items.map((it) => (
          <tr key={it.id}>
            <td {...stylex.props(styles.cell)}>{it.kind}</td>
            <td {...stylex.props(styles.cell)}>{it.title}</td>
            <td {...stylex.props(styles.cell)}>{it.status}</td>
            <td {...stylex.props(styles.cell, styles.num)}>{it.blockedBy}</td>
            <td {...stylex.props(styles.cell, styles.num)}>{it.unblocks}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
