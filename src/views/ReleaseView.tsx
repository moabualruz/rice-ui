import * as stylex from '@stylexjs/stylex';
import { useState } from 'react';

import { t } from '../tokens/tokens.stylex';
import { getReleasePlan, mutate, type Mutation, type ReleasePlan } from '../lib/api';
import { useLoad } from '../lib/useLoad';

// ReleaseView is the release readiness rollup (snapshot burndown): a done/total progress bar, the
// shippable state, the still-open contents, the version history and next version, the release notes
// (shipped contents and the PullRequests that implement them) grouped Keep a Changelog style, and a
// Mark released action (one mutate set-status). A time-series burndown needs snapshotted history (a
// follow-up); this shows the current standing straight from ReleasePlan.
const s = stylex.create({
  back: {
    fontFamily: t.fontBody,
    fontSize: t.fs2,
    color: t.accent,
    backgroundColor: 'transparent',
    borderWidth: 0,
    paddingInline: 0,
    marginBottom: t.sp6,
    cursor: 'pointer',
  },
  h: { fontFamily: t.fontBody, fontSize: t.fs3, fontWeight: t.fwAnnounce, margin: 0, marginBottom: t.sp4 },
  meta: { fontFamily: t.fontBody, fontSize: t.fs2, color: t.fg2, marginBottom: t.sp6 },
  barOuter: {
    height: '0.75rem',
    backgroundColor: t.surface,
    borderRadius: t.rSm,
    overflow: 'hidden',
    marginBottom: t.sp4,
  },
  barInner: { height: '100%', backgroundColor: t.accent },
  count: { fontFamily: t.fontBody, fontSize: t.fs2, marginBottom: t.sp6 },
  ship: { color: t.accent, fontWeight: t.fwEmph },
  block: { color: t.fg2 },
  item: { fontFamily: t.fontBody, fontSize: t.fs2, paddingBlock: t.sp2 },
  msg: { color: t.fg2, fontFamily: t.fontBody, fontSize: t.fs2, paddingBlock: t.sp5 },
  section: { fontFamily: t.fontBody, fontSize: t.fs2, fontWeight: t.fwAnnounce, marginBlock: t.sp4 },
  promote: { fontFamily: t.fontBody, fontSize: t.fs2, cursor: 'pointer', marginBottom: t.sp6 },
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
