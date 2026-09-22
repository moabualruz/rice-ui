import * as stylex from '@stylexjs/stylex';
import { useState } from 'react';

import { color, space, font, text, radius } from '../tokens/tokens.stylex';
import type { FleetHealth } from '../lib/api';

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
  links: { display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: space.s1, fontSize: text.bodySmSize },
  link: { color: color.accent },
});

// FleetStrip pages the cards. cards is null while the first fleet request is in flight; error reports a
// failed request so an outage never reads as an empty fleet.
// links are the configured status page and dashboards, shown beside the pager when present.
export function FleetStrip({
  cards,
  error,
  links,
}: {
  cards: FleetCard[] | null;
  error?: string | null;
  links?: FleetHealth['links'];
}) {
  const [page, setPage] = useState(0);
  if (error) return <div {...stylex.props(s.strip)}><span role="alert" {...stylex.props(s.empty)}>Fleet unavailable: {error}</span></div>;
  if (cards === null) return <div {...stylex.props(s.strip)}><span {...stylex.props(s.empty)}>Loading fleet...</span></div>;
  if (cards.length === 0) return <div {...stylex.props(s.strip)}><span {...stylex.props(s.empty)}>No fleet cards.</span></div>;

  const pageCount = Math.ceil(cards.length / PAGE_SIZE);
  // A live refresh can shrink the fleet under the current page: clamp to the last page that exists.
  const current = Math.min(page, pageCount - 1);
  const visible = cards.slice(current * PAGE_SIZE, current * PAGE_SIZE + PAGE_SIZE);

  // Advance by whole pages, wrapping past either end (requirement: wraps cleanly).
  const step = (dir: 1 | -1) => setPage((current + dir + pageCount) % pageCount);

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
        {current + 1} of {pageCount}
      </span>
      <button {...stylex.props(s.pager)} aria-label="Next fleet cards" onClick={() => step(1)}>
        &gt;
      </button>
      {(links?.status || links?.dashboards) && (
        <span {...stylex.props(s.links)}>
          {links.status && (
            <a {...stylex.props(s.link)} href={links.status} target="_blank" rel="noreferrer">
              Status page
            </a>
          )}
          {links.dashboards && (
            <a {...stylex.props(s.link)} href={links.dashboards} target="_blank" rel="noreferrer">
              Dashboards
            </a>
          )}
        </span>
      )}
    </div>
  );
}
