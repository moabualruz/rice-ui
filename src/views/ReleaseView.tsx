import * as stylex from '@stylexjs/stylex';
import { useState } from 'react';

import { color, space, font, text, radius } from '../tokens/tokens.stylex';
import { getReleasePlan, mutate, type Mutation, type ReleasePlan } from '../lib/api';
import { useLoad } from '../lib/useLoad';

// ReleaseView is the release readiness rollup (snapshot burndown): a done/total progress bar, the
// shippable state, the still-open contents, the version history and next version, the release notes
// (shipped contents and the PullRequests that implement them) grouped Keep a Changelog style, and a
// Mark released action (one mutate set-status). A time-series burndown needs snapshotted history (a
// follow-up); this shows the current standing straight from ReleasePlan.
const s = stylex.create({
  back: {
    fontFamily: font.sans,
    fontSize: text.bodySmSize,
    color: color.accent,
    background: 'none',
    borderWidth: 0,
    paddingInline: 0,
    marginBottom: space.s4,
    cursor: 'pointer',
  },
  h: { fontFamily: font.sans, fontSize: text.h3Size, fontWeight: text.weightSemibold, margin: 0, marginBottom: space.s2 },
  meta: { fontFamily: font.sans, fontSize: text.bodySmSize, color: color.muted, marginBottom: space.s4 },
  barOuter: {
    height: '0.75rem',
    backgroundColor: color.surface,
    borderRadius: radius.sm,
    overflow: 'hidden',
    marginBottom: space.s2,
  },
  barInner: { height: '100%', backgroundColor: color.accent },
  count: { fontFamily: font.sans, fontSize: text.bodySmSize, marginBottom: space.s4 },
  ship: { color: color.accent, fontWeight: text.weightMedium },
  block: { color: color.muted },
  item: { fontFamily: font.sans, fontSize: text.bodySmSize, paddingBlock: space.s1 },
  msg: { color: color.muted, fontFamily: font.sans, fontSize: text.bodySmSize, paddingBlock: space.s3 },
  section: { fontFamily: font.sans, fontSize: text.bodySmSize, fontWeight: text.weightSemibold, marginBlock: space.s2 },
  promote: { fontFamily: font.sans, fontSize: text.bodySmSize, cursor: 'pointer', marginBottom: space.s4 },
});

export function ReleaseView({
  id,
  onBack,
  load = getReleasePlan,
  write = mutate,
}: {
  id: string;
  onBack: () => void;
  load?: (id: string) => Promise<ReleasePlan>;
  write?: (m: Mutation[]) => Promise<unknown>;
}) {
  const [rev, setRev] = useState(0);
  const [writeError, setWriteError] = useState<string | null>(null);
  // The drawer keys this view by release id, so a reload after Mark released keeps the plan on screen.
  const { data: plan, error: loadError } = useLoad(() => load(id), [id, load, rev], rev > 0);
  const error = writeError ?? loadError;

  const promote = () =>
    write([{ op: 'set-status', id, status: 'released' }])
      .then(() => setRev((r) => r + 1))
      .catch((e) => setWriteError(String(e)));

  if (error) return <p role="alert">{error}</p>;
  if (plan === null) return <p {...stylex.props(s.msg)}>Loading...</p>;

  const pct = plan.total > 0 ? Math.round((plan.done / plan.total) * 100) : 0;
  return (
    <div>
      <button {...stylex.props(s.back)} onClick={onBack}>
        &larr; Back
      </button>
      <h2 {...stylex.props(s.h)}>{plan.release.title}</h2>
      <p {...stylex.props(s.meta)}>
        {plan.release.kind} &middot; {plan.status}
        {plan.version && <> &middot; version {plan.version}</>}
        {plan.nextVersion && <> &middot; next version {plan.nextVersion}</>}
        {plan.supersedes.length > 0 && <> &middot; supersedes {plan.supersedes.map((r) => r.title).join(', ')}</>}
      </p>
      {(plan.status === 'planned' || plan.status === 'active') && (
        <button {...stylex.props(s.promote)} onClick={promote}>
          Mark released
        </button>
      )}
      <div {...stylex.props(s.barOuter)} role="progressbar" aria-label="Release progress" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
        <div {...stylex.props(s.barInner)} style={{ width: `${pct}%` }} />
      </div>
      <p {...stylex.props(s.count)}>
        {plan.done} of {plan.total} done ({pct}%){' '}
        {plan.shippable ? (
          <span {...stylex.props(s.ship)}>shippable</span>
        ) : (
          <span {...stylex.props(s.block)}>{plan.open} still open</span>
        )}
      </p>
      {plan.remaining.length > 0 && (
        <ul>
          {plan.remaining.map((it) => (
            <li key={it.id} {...stylex.props(s.item)}>
              {it.kind}: {it.title} ({it.status})
            </li>
          ))}
        </ul>
      )}
      {plan.notes.length > 0 && (
        <section aria-label="Release notes">
          {plan.notes.map((sec) => (
            <section key={sec.section}>
              <h3 {...stylex.props(s.section)}>{sec.section}</h3>
              <ul aria-label={sec.section}>
                {sec.items.map((it) => (
                  <li key={it.id} {...stylex.props(s.item)}>
                    {it.title} ({it.id})
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </section>
      )}
    </div>
  );
}
