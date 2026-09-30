import * as stylex from '@stylexjs/stylex';
import { useState } from 'react';

import { t } from '../tokens/tokens.stylex';
import { bp } from '../ui/media.stylex';
import { getReleasePlan, mutate, type Item, type Mutation, type ReleasePlan } from '../lib/api';
import { shortId, statusOf } from '../lib/status';
import { useLoad } from '../lib/useLoad';
import { Meter } from '../ui/charts';
import { Icon, kindIcon } from '../ui/Icon';
import { Badge, Button, Failed, Skeleton, Status, x } from '../ui/kit';

// ReleaseView is a Release's packet in the drawer: the readiness rollup (snapshot burndown) as a meter
// and a Shippable or N still open mark, the version, next version and history, the still-open
// contents as buttons that open them, the shipped contents likewise, the release notes grouped Keep a
// Changelog style (a mirrored release's own body entries when its body uses those headings, else its
// body as published beside the notes of its contents, ADR-0029), and a gated
// Ship action: enabled when the plan is shippable (every target done, none blocked), otherwise saying
// why not. Opening it only reads: the release gate op writes a promote or a rollback, so it is never
// asked for a verdict here.
const s = stylex.create({
  dk: { display: 'flex', flexWrap: 'wrap', alignItems: 'center', rowGap: t.sp3, columnGap: t.sp4, fontSize: t.fs1, color: t.fg3 },
  h2: { marginTop: t.sp5, marginBottom: 0, fontFamily: t.fontDisplay, fontSize: t.fs4, lineHeight: t.lhSnug, fontWeight: t.fwAnnounce, letterSpacing: t.trackDisplay, overflowWrap: 'anywhere' },
  props: {
    display: 'grid',
    gridTemplateColumns: 'max-content minmax(0, 1fr)',
    rowGap: t.sp3,
    columnGap: t.sp6,
    marginTop: t.sp6,
    marginBottom: 0,
    paddingBlock: t.sp5,
    borderTopWidth: '1px',
    borderTopStyle: 'solid',
    borderTopColor: t.border,
    borderBottomWidth: '1px',
    borderBottomStyle: 'solid',
    borderBottomColor: t.border,
    fontSize: t.fs1,
  },
  dt: { color: t.fg3, fontFamily: t.fontMono },
  dd: { margin: 0, minWidth: 0, color: t.fg, overflowWrap: 'anywhere' },
  pk: { marginTop: t.sp8 },
  h3: { display: 'flex', alignItems: 'center', gap: t.sp4, marginTop: 0, marginBottom: t.sp4 },
  progress: { display: 'grid', gap: t.sp3, fontSize: t.fs1, color: t.fg2 },
  // minmax(0, 1fr): a grid item is as wide as its content by default, so a long title pushed the row
  // past the drawer's edge instead of truncating.
  list: { listStyle: 'none', margin: 0, padding: 0, display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: t.sp2 },
  fixed: { flexShrink: 0 },
  open: {
    display: 'flex',
    alignItems: 'center',
    gap: t.sp3,
    width: '100%',
    paddingBlock: t.sp3,
    paddingInline: t.sp2,
    borderWidth: 0,
    borderRadius: t.rSm,
    backgroundColor: { default: 'transparent', [bp.hover]: { default: 'transparent', ':hover': t.surface2 } },
    color: t.fg,
    textAlign: 'start',
    fontFamily: 'inherit',
    fontSize: 'inherit',
    cursor: 'pointer',
  },
  note: { fontSize: t.fs1, color: t.fg2, paddingBlock: t.sp1 },
  body: { margin: 0, fontSize: t.fs1, color: t.fg2, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', maxWidth: t.measure },
  dact: { display: 'flex', gap: t.sp4, marginTop: t.sp8, flexWrap: 'wrap', alignItems: 'center' },
  why: { fontSize: t.fs1, color: t.fg2, margin: 0 },
  alert: { marginTop: t.sp4, marginBottom: 0, fontSize: t.fs1, color: t.danger },
});

const TERMINAL = new Set(['released', 'deprecated', 'yanked']);

export function ReleaseView({
  id,
  onOpen,
  reload = 0,
  load = getReleasePlan,
  write = mutate,
}: {
  id: string;
  reload?: number;
  onOpen?: (it: Item) => void;
  load?: (id: string) => Promise<ReleasePlan>;
  write?: (m: Mutation[]) => Promise<unknown>;
}) {
  const [rev, setRev] = useState(0);
  const [writeError, setWriteError] = useState<string | null>(null);
  // The drawer keys this view by release id, so a reload after Ship keeps the plan on screen.
  const { data: plan, error } = useLoad(() => load(id), [id, load, rev, reload], rev > 0, [id, load]);
  const share = plan && plan.total > 0 ? plan.done / plan.total : 0;

  if (error) return <Failed what="this release" error={error} retry={() => setRev((r) => r + 1)} />;
  if (plan === null) return <Skeleton rows={8} label="Loading release" />;

  const pct = Math.round(share * 100);
  const terminal = TERMINAL.has(plan.status);
  const canShip = plan.shippable;
  const why = plan.total === 0 ? 'Nothing targets this release yet.' : `${plan.open} still open; the gate holds until every targeting item is done.`;
  const st = statusOf({ ...plan.release, status: plan.status });
  const shipped = plan.contents.filter((c) => !plan.remaining.some((r) => r.id === c.id));
  const fromBody = plan.notes.some((n) => (n.entries ?? []).length > 0);
  const itemList = (items: Item[]) => (
    <ul {...stylex.props(s.list)}>
      {items.map((it) => {
        const rs = statusOf(it);
        return (
          <li key={it.id}>
            <button type="button" onClick={() => onOpen?.(it)} {...stylex.props(s.open)}>
              <Icon name={kindIcon(it.kind)} />
              <span {...stylex.props(x.mono, s.fixed)}>{shortId(it.id)}</span>
              <span title={it.title} {...stylex.props(x.truncate)}>
                {it.title}
              </span>
              <span {...stylex.props(s.fixed)}>
                <Status tone={rs.tone} word={rs.word} />
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
  const ship = () => {
    setWriteError(null);
    write([{ op: 'set-status', id, status: 'released' }])
      .then(() => setRev((r) => r + 1))
      .catch((e) => setWriteError(String(e).replace(/^Error: /, '')));
  };

  return (
    <div>
      <div {...stylex.props(s.dk)}>
        <span {...stylex.props(x.caps)}>Release plan</span>
        <Badge icon="k-Release">Release</Badge>
        <span {...stylex.props(x.mono)} title={id}>
          {shortId(id)}
        </span>
      </div>
      <h2 {...stylex.props(s.h2)}>{plan.release.title}</h2>
      <dl {...stylex.props(s.props)} aria-label="Release fields">
        {(
          [
            ['status', <Status tone={st.tone} word={plan.status.charAt(0).toUpperCase() + plan.status.slice(1)} />],
            ['version', plan.version || '-'],
            ['next version', plan.nextVersion || '-'],
            ['supersedes', plan.supersedes.length ? plan.supersedes.map((r) => r.title).join(', ') : '-'],
          ] as [string, React.ReactNode][]
        ).map(([k, v]) => (
          <div key={k} style={{ display: 'contents' }}>
            <dt {...stylex.props(s.dt)}>{k}</dt>
            <dd {...stylex.props(s.dd)}>{v}</dd>
          </div>
        ))}
      </dl>

      <section {...stylex.props(s.pk)} aria-label="Progress">
        <h3 {...stylex.props(x.caps, s.h3)}>Progress</h3>
        <div {...stylex.props(s.progress)}>
          <Meter value={pct} label={`Release progress ${pct} percent`} flat />
          <span>
            {plan.done} of {plan.total} done ({pct}%)
          </span>
          {plan.shippable ? <Status tone="ready" word="Shippable" /> : <Status tone="blocked" word={`${plan.open} still open`} />}
        </div>
      </section>

      {plan.remaining.length > 0 && (
        <section {...stylex.props(s.pk)} aria-label="Remaining">
          <h3 {...stylex.props(x.caps, s.h3)}>
            Remaining <span {...stylex.props(x.n)}>{plan.remaining.length}</span>
          </h3>
          {itemList(plan.remaining)}
        </section>
      )}

      {shipped.length > 0 && (
        <section {...stylex.props(s.pk)} aria-label="Contents">
          <h3 {...stylex.props(x.caps, s.h3)}>
            Contents <span {...stylex.props(x.n)}>{shipped.length}</span>
          </h3>
          {itemList(shipped)}
        </section>
      )}

      {plan.notes.length > 0 && (
        <section {...stylex.props(s.pk)} aria-label="Release notes">
          {plan.notes.map((sec) => (
            <section key={sec.section}>
              <h3 {...stylex.props(x.caps, s.h3)}>{sec.section}</h3>
              <ul aria-label={sec.section} {...stylex.props(s.list)}>
                {sec.items.map((it) => (
                  <li key={it.id} {...stylex.props(s.note)}>
                    {it.title} <span {...stylex.props(x.mono, x.muted)}>{shortId(it.id)}</span>
                  </li>
                ))}
                {(sec.entries ?? []).map((e, i) => (
                  <li key={i} {...stylex.props(s.note)}>
                    {e}
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </section>
      )}

      {plan.body && !fromBody && (
        <section {...stylex.props(s.pk)} aria-label="Notes as published">
          <h3 {...stylex.props(x.caps, s.h3)}>Notes as published</h3>
          <p {...stylex.props(s.body)}>{plan.body}</p>
        </section>
      )}

      {!terminal && (
        <div {...stylex.props(s.dact)}>
          <Button variant="primary" disabled={!canShip} onClick={ship}>
            Ship release
          </Button>
          {!canShip && <p {...stylex.props(s.why)}>{why}</p>}
        </div>
      )}
      {writeError && (
        <p role="alert" {...stylex.props(s.alert)}>
          {writeError}
        </p>
      )}
    </div>
  );
}
