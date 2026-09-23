import * as stylex from '@stylexjs/stylex';
import { useState } from 'react';

import { t } from '../tokens/tokens.stylex';
import type { FleetHealth } from '../lib/api';

// FleetCard is one entry in the bottom fleet strip: a contributing machine (with its contribution kinds
// and health, which the strip filters and groups on), or the runner-queues or pipelines card
// (docs/design/requirements.md).
export type FleetCard = { id: string; label: string; detail?: string; capabilities?: string[]; healthy?: boolean };

// PAGE_SIZE is fixed by the requirement: at most 2 cards visible, advancing 2 at a time.
const PAGE_SIZE = 2;

const s = stylex.create({
  strip: {
    display: 'flex',
    alignItems: 'stretch',
    gap: t.sp4,
    borderTopWidth: '1px',
    borderTopStyle: 'solid',
    borderTopColor: t.border,
    paddingBlock: t.sp5,
    fontFamily: t.fontBody,
  },
  pager: {
    fontFamily: t.fontBody,
    fontSize: t.fs2,
    paddingInline: t.sp5,
    borderWidth: '1px',
    borderStyle: 'solid',
    borderColor: t.border,
    borderRadius: t.rSm,
    backgroundColor: { default: t.surface, ':hover': t.bg },
    color: t.fg,
    cursor: 'pointer',
  },
  card: {
    flex: 1,
    borderWidth: '1px',
    borderStyle: 'solid',
    borderColor: t.border,
    borderRadius: t.rMd,
    padding: t.sp5,
  },
  label: { fontSize: t.fs2, fontWeight: t.fwEmph },
  detail: { fontSize: t.fs2, color: t.fg2 },
  pos: { alignSelf: 'center', fontSize: t.fs2, color: t.fg2, minWidth: '4rem', textAlign: 'center' },
  empty: { color: t.fg2, fontSize: t.fs2, paddingBlock: t.sp5 },
  filter: {
    alignSelf: 'center',
    fontFamily: t.fontBody,
    fontSize: t.fs2,
    paddingBlock: t.sp2,
    borderWidth: '1px',
    borderStyle: 'solid',
    borderColor: t.border,
    borderRadius: t.rSm,
    backgroundColor: t.bg,
    color: t.fg,
  },
  links: { display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: t.sp2, fontSize: t.fs2 },
  link: { color: t.accent },
});

// FleetStrip pages the cards. cards is null while the first fleet request is in flight; error reports a
// failed request so an outage never reads as an empty fleet.
// links are the configured fleet.links (name to URL, e.g. a Gatus status page and Grafana dashboards),
// shown beside the pager by name when present.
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
  const [kind, setKind] = useState('all');
  const [health, setHealth] = useState('all');
  if (error) return <div {...stylex.props(s.strip)}><span role="alert" {...stylex.props(s.empty)}>Fleet unavailable: {error}</span></div>;
  if (cards === null) return <div {...stylex.props(s.strip)}><span {...stylex.props(s.empty)}>Loading fleet...</span></div>;
  if (cards.length === 0) return <div {...stylex.props(s.strip)}><span {...stylex.props(s.empty)}>No fleet cards.</span></div>;

  // Machines are filtered by contribution kind and health and grouped by their primary contribution
  // kind; the runner-queues and pipelines summaries always follow.
  const machines = cards.filter((c) => c.capabilities);
  const kinds = [...new Set(machines.flatMap((c) => c.capabilities ?? []))].sort();
  const shown = [
    ...machines
      .filter((c) => (kind === 'all' || c.capabilities?.includes(kind)) && (health === 'all' || c.healthy === (health === 'up')))
      .sort((a, b) => (a.capabilities?.[0] ?? '').localeCompare(b.capabilities?.[0] ?? '')),
    ...cards.filter((c) => !c.capabilities),
  ];
  const refilter = (set: (v: string) => void) => (e: React.ChangeEvent<HTMLSelectElement>) => {
    set(e.target.value);
    setPage(0);
  };

  const pageCount = Math.max(1, Math.ceil(shown.length / PAGE_SIZE));
  // A live refresh can shrink the fleet under the current page: clamp to the last page that exists.
  const current = Math.min(page, pageCount - 1);
  const visible = shown.slice(current * PAGE_SIZE, current * PAGE_SIZE + PAGE_SIZE);

  // Advance by whole pages, wrapping past either end (requirement: wraps cleanly).
  const step = (dir: 1 | -1) => setPage((current + dir + pageCount) % pageCount);

  return (
    <div {...stylex.props(s.strip)}>
      <select aria-label="Contribution" {...stylex.props(s.filter)} value={kind} onChange={refilter(setKind)}>
        <option value="all">all contributions</option>
        {kinds.map((k) => (
          <option key={k}>{k}</option>
        ))}
      </select>
      <select aria-label="Health" {...stylex.props(s.filter)} value={health} onChange={refilter(setHealth)}>
        <option value="all">any health</option>
        <option value="up">up</option>
        <option value="down">down</option>
      </select>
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
      {links && Object.keys(links).length > 0 && (
        <span {...stylex.props(s.links)}>
          {Object.entries(links)
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([name, url]) => (
              <a key={name} {...stylex.props(s.link)} href={url} target="_blank" rel="noreferrer">
                {name}
              </a>
            ))}
        </span>
      )}
    </div>
  );
}
