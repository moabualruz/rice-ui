import { type Actor, type AttributionLabels, defaultAttributionLabels } from '@moabualruz/rice-ui-core/status';
import { t } from '@moabualruz/rice-ui-tokens/tokens.stylex';
import * as stylex from '@stylexjs/stylex';
import { Badge } from '../ui/kit';

// Attribution shows who is accountable and who actually did the work, as two separate lines (CB-10). A human or
// team owns an outcome; an agent or service may have executed it. The two are never merged, and a delegate the
// source did not report is shown as unknown, not as "nobody": undefined means not reported, null means the owner
// acted directly.

const s = stylex.create({
  list: { display: 'grid', gridTemplateColumns: 'max-content 1fr', columnGap: t.sp5, rowGap: t.sp3, margin: 0, alignItems: 'baseline' },
  term: { fontSize: t.fs1, color: t.fg3, letterSpacing: t.trackCaps, textTransform: 'uppercase', fontWeight: t.fwEmph },
  def: { margin: 0, display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', gap: t.sp3, minWidth: 0, overflowWrap: 'anywhere' },
  kind: { color: t.fg3, fontSize: t.fs1 },
});

export type AttributionProps = {
  /** The accountable owner; null when the source has none on record. */
  owner: Actor | null;
  /** The executing delegate. undefined: not reported (unknown). null: none, the owner acted directly. */
  delegate?: Actor | null;
  labels?: Partial<AttributionLabels>;
};

function Who({ actor, empty }: { actor: Actor | null | undefined; empty: { tone: 'unknown' | 'neutral'; word: string } }) {
  if (!actor) return <Badge tone={empty.tone}>{empty.word}</Badge>;
  return (
    <>
      <span>{actor.name}</span>
      {actor.kind && (
        <>
          {' '}
          <span {...stylex.props(s.kind)}>{actor.kind}</span>
        </>
      )}
    </>
  );
}

export function Attribution({ owner, delegate, labels }: AttributionProps) {
  const l = { ...defaultAttributionLabels, ...labels };
  return (
    <dl {...stylex.props(s.list)}>
      <dt {...stylex.props(s.term)}>{l.owner}</dt>
      <dd {...stylex.props(s.def)}>
        <Who actor={owner} empty={{ tone: 'unknown', word: l.notReported }} />
      </dd>
      <dt {...stylex.props(s.term)}>{l.delegate}</dt>
      <dd {...stylex.props(s.def)}>
        <Who actor={delegate} empty={delegate === null ? { tone: 'neutral', word: l.actedDirectly } : { tone: 'unknown', word: l.notReported }} />
      </dd>
    </dl>
  );
}
