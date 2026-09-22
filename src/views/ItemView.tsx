import * as stylex from '@stylexjs/stylex';
import { useEffect, useState } from 'react';

import { color, space, font, text } from '../tokens/tokens.stylex';
import { type Item } from '../lib/api';

// Shared list-screen table for every Item[]-returning op (frontier, failures, incidents, adapters,
// releases). One component, injectable loader, so each screen is a one-liner (DRY, ADR-0004). Styles
// reference design tokens only (ADR-0002).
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
  empty: { color: color.muted, paddingBlock: space.s3 },
  clickable: { cursor: 'pointer', backgroundColor: { default: 'transparent', ':hover': color.surface } },
});

export function ItemView({
  load,
  empty = 'Nothing here.',
  onSelect,
}: {
  load: () => Promise<Item[]>;
  empty?: string;
  onSelect?: (id: string) => void;
}) {
  const [items, setItems] = useState<Item[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setItems(null);
    setError(null);
    load()
      .then(setItems)
      .catch((e) => setError(String(e)));
  }, [load]);

  if (error) return <p role="alert">{error}</p>;
  if (items === null) return <p {...stylex.props(styles.empty)}>Loading...</p>;
  if (items.length === 0) return <p {...stylex.props(styles.empty)}>{empty}</p>;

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
          <tr
            key={it.id}
            {...(onSelect ? stylex.props(styles.clickable) : {})}
            onClick={onSelect ? () => onSelect(it.id) : undefined}
          >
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
