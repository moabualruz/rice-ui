import * as stylex from '@stylexjs/stylex';
import { useEffect, useState } from 'react';

import { color, space, font, text, radius } from '../tokens/tokens.stylex';
import { getReleasePlan, type ReleasePlan } from '../lib/api';

// ReleaseView is the release readiness rollup (snapshot burndown): a done/total progress bar, the
// shippable state, and the list of still-open contents. A time-series burndown needs snapshotted
// history (a follow-up); this shows the current standing straight from ReleasePlan.
const s = stylex.create({
  back: { fontFamily: font.sans, fontSize: text.bodySmSize, marginBottom: space.s4, cursor: 'pointer' },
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
});

export function ReleaseView({
  id,
  onBack,
  load = getReleasePlan,
}: {
  id: string;
  onBack: () => void;
  load?: (id: string) => Promise<ReleasePlan>;
}) {
  const [plan, setPlan] = useState<ReleasePlan | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setPlan(null);
    setError(null);
    load(id)
      .then(setPlan)
      .catch((e) => setError(String(e)));
  }, [id, load]);

  if (error) return <p role="alert">{error}</p>;
  if (plan === null) return <p {...stylex.props(s.msg)}>Loading...</p>;

  const pct = plan.total > 0 ? Math.round((plan.done / plan.total) * 100) : 0;
  return (
    <div>
      <div {...stylex.props(s.back)} role="button" onClick={onBack}>
        &larr; Back
      </div>
      <h2 {...stylex.props(s.h)}>{plan.release.title}</h2>
      <p {...stylex.props(s.meta)}>
        {plan.release.kind} &middot; {plan.status}
      </p>
      <div {...stylex.props(s.barOuter)} role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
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
    </div>
  );
}
