import * as stylex from '@stylexjs/stylex';

import { color, space, font, text, radius } from '../tokens/tokens.stylex';
import { countOf, type FleetHealth, type Stats } from '../lib/api';
import { Fleet } from './Fleet';

// Dashboards draws the live graph counts natively (ADR-0008: live graph counts and structure draw
// natively), so the view has data with no metrics backend: the design's tiles (DESIGN.md section 6)
// from the stats op and the fleet rollup, bars of nodes by kind and by status, then the VictoriaMetrics
// time-series chart below. The shell loads stats and fleet (scoped, refetched on each live change) and
// shares them with the rail's counts and the fleet strip.
// ponytail: tiles show the current value only; the design's delta and sparkline need snapshotted
// history (the same follow-up as the release burndown).
const s = stylex.create({
  tiles: { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(9rem, 1fr))', gap: space.s3, margin: 0, marginBottom: space.s6 },
  tile: { borderWidth: '1px', borderStyle: 'solid', borderColor: color.line, borderRadius: radius.md, padding: space.s3 },
  dt: { color: color.muted, fontFamily: font.sans, fontSize: text.bodySmSize },
  note: { margin: 0 },
  dd: { margin: 0, fontFamily: font.display, fontSize: text.h3Size, fontWeight: text.weightSemibold, fontVariantNumeric: 'tabular-nums' },
  charts: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(18rem, 1fr))', gap: space.s6, marginBottom: space.s6 },
  figure: { margin: 0, fontFamily: font.sans, fontSize: text.bodySmSize, color: color.fg },
  caption: { fontWeight: text.weightSemibold, marginBottom: space.s2 },
  row: { display: 'grid', gridTemplateColumns: '8rem 1fr 3rem', gap: space.s2, alignItems: 'center', paddingBlock: space.s1 },
  track: { height: '0.6rem', backgroundColor: color.bgSubtle, borderRadius: radius.sm, overflow: 'hidden' },
  bar: { height: '100%', backgroundColor: color.accent },
  num: { textAlign: 'right', fontVariantNumeric: 'tabular-nums' },
  msg: { color: color.muted, fontFamily: font.sans, fontSize: text.bodySmSize },
});

// tiles maps the stats and fleet rollups onto the design's five tiles: label, value, and a note on the
// fleet tiles, which count the whole fleet while the rest follow the chosen scope.
export function tiles(st: Stats, fleet?: FleetHealth | null): [string, string, string?][] {
  const runners = (fleet?.machines ?? []).flatMap((m) => m.runners ?? []);
  const p = fleet?.pipelines;
  const finished = p ? p.passed + p.failed : 0;
  return [
    ['Ready', String(st.frontierSize)],
    ['Blocked', String(st.blocked)],
    ['Runners online', fleet ? `${runners.filter((r) => r.status !== 'offline').length} of ${runners.length}` : '-', 'fleet-wide'],
    ['Pipeline pass', finished > 0 ? `${Math.round((p!.passed / finished) * 100)}%` : 'no runs', 'latest run per workflow, fleet-wide'],
    ['Open PullRequests', String(countOf(st.openWork, 'PullRequest'))],
  ];
}

// Bars is a labelled horizontal bar chart of one breakdown; each value is also printed, so the bar
// length is never the only cue.
function Bars({ title, counts }: { title: string; counts: Stats['byKind'] }) {
  const max = Math.max(1, ...counts.map((c) => c.n));
  return (
    <figure {...stylex.props(s.figure)} aria-label={title}>
      <figcaption {...stylex.props(s.caption)}>{title}</figcaption>
      {counts.map((c) => (
        <div key={c.label} {...stylex.props(s.row)}>
          <span>{c.label}</span>
          <span {...stylex.props(s.track)}>
            <span {...stylex.props(s.bar)} style={{ display: 'block', width: `${(c.n / max) * 100}%` }} />
          </span>
          <span {...stylex.props(s.num)}>{c.n}</span>
        </div>
      ))}
    </figure>
  );
}

export function Dashboards({
  stats: st,
  error,
  fleet,
}: {
  stats: Stats | null;
  error?: string | null;
  fleet?: FleetHealth | null;
}) {
  return (
    <div>
      {error && <p role="alert">{error}</p>}
      {!st && !error && <p {...stylex.props(s.msg)}>Loading...</p>}
      {st && (
        <>
          <dl {...stylex.props(s.tiles)} aria-label="Graph counts">
            {tiles(st, fleet).map(([label, value, note]) => (
              <div key={label} {...stylex.props(s.tile)}>
                <dt {...stylex.props(s.dt)}>{label}</dt>
                <dd {...stylex.props(s.dd)}>{value}</dd>
                {note && <dd {...stylex.props(s.dt, s.note)}>{note}</dd>}
              </div>
            ))}
          </dl>
          <div {...stylex.props(s.charts)}>
            <Bars title="Nodes by kind" counts={st.byKind} />
            <Bars title="Nodes by status" counts={st.byStatus} />
          </div>
        </>
      )}
      <Fleet />
    </div>
  );
}
