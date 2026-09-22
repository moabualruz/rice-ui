import * as stylex from '@stylexjs/stylex';
import { useState } from 'react';

import { color, space, font, text, radius } from '../tokens/tokens.stylex';

// FleetCard is one entry in the bottom fleet strip: a contributing machine, or the runner-queues or
// pipelines card (docs/design/requirements.md).
export type FleetCard = { id: string; label: string; detail?: string };

// PAGE_SIZE is fixed by the requirement: at most 2 cards visible, advancing 2 at a time.
const PAGE_SIZE = 2;

const s = stylex.create({
  strip: {
    display: 'flex',
    alignItems: 'stretch',
    gap: space.s2,
    borderTopWidth: '1px',
    borderTopStyle: 'solid',
    borderTopColor: color.line,
    paddingBlock: space.s3,
    fontFamily: font.sans,
  },
  pager: {
    fontFamily: font.sans,
    fontSize: text.bodySmSize,
    paddingInline: space.s3,
    borderWidth: '1px',
    borderStyle: 'solid',
    borderColor: color.line,
    borderRadius: radius.sm,
    backgroundColor: { default: color.surface, ':hover': color.bg },
    color: color.fg,
    cursor: 'pointer',
  },
  card: {
    flex: 1,
    borderWidth: '1px',
    borderStyle: 'solid',
    borderColor: color.line,
    borderRadius: radius.md,
    padding: space.s3,
  },
  label: { fontSize: text.bodySmSize, fontWeight: text.weightMedium },
  detail: { fontSize: text.bodySmSize, color: color.muted },
  pos: { alignSelf: 'center', fontSize: text.bodySmSize, color: color.muted, minWidth: '4rem', textAlign: 'center' },
  empty: { color: color.muted, fontSize: text.bodySmSize, paddingBlock: space.s3 },
});

export function FleetStrip({ cards }: { cards: FleetCard[] }) {
  const [start, setStart] = useState(0);
  if (cards.length === 0) return <div {...stylex.props(s.strip)}><span {...stylex.props(s.empty)}>No fleet cards.</span></div>;

  const pageCount = Math.ceil(cards.length / PAGE_SIZE);
  const page = Math.floor(start / PAGE_SIZE);
  const visible = cards.slice(start, start + PAGE_SIZE);

  // Advance by whole pages, wrapping past either end (requirement: wraps cleanly).
  const step = (dir: 1 | -1) => setStart(((page + dir + pageCount) % pageCount) * PAGE_SIZE);

  return (
    <div {...stylex.props(s.strip)}>
      <button {...stylex.props(s.pager)} aria-label="Previous fleet cards" onClick={() => step(-1)}>
        &lt;
      </button>
      {visible.map((c) => (
        <div key={c.id} {...stylex.props(s.card)}>
          <div {...stylex.props(s.label)}>{c.label}</div>
          {c.detail && <div {...stylex.props(s.detail)}>{c.detail}</div>}
        </div>
      ))}
      <span {...stylex.props(s.pos)} aria-label="Fleet page position">
        {page + 1} of {pageCount}
      </span>
      <button {...stylex.props(s.pager)} aria-label="Next fleet cards" onClick={() => step(1)}>
        &gt;
      </button>
    </div>
  );
}
