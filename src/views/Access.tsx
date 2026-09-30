import * as stylex from '@stylexjs/stylex';
import { useState } from 'react';

import { t } from '../tokens/tokens.stylex';
import { getAccess, type Access as AccessReport, type Whoami } from '../lib/api';
import { useLoad } from '../lib/useLoad';
import { Icon, kindIcon } from '../ui/Icon';
import { Badge, Empty, Failed, Skeleton, ViewHead, Who, tb, x } from '../ui/kit';

// Access (J7): who you are (GET /api/whoami), then the teams and the role grants on the scopes the caller
// manages as admin or owner (GET /api/access; a caller who manages none reads a notice instead). A grant mirrored from a team source is edited there, and says so.
const s = stylex.create({
  panel: { marginTop: t.sp8 },
  // A long scope or team name breaks rather than widening the page at 390 (the Source column, a
  // secondary one, is dropped there: DESIGN.md 8).
  wrap: { overflowWrap: 'anywhere' },
  h2: { marginTop: 0, marginBottom: t.sp4, fontFamily: t.fontDisplay, fontSize: t.fs3, fontWeight: t.fwAnnounce },
  me: { display: 'grid', gridTemplateColumns: 'max-content minmax(0, 1fr)', rowGap: t.sp3, columnGap: t.sp6, fontSize: t.fs1, margin: 0 },
  dt: { color: t.fg3, fontFamily: t.fontMono },
  dd: { margin: 0, color: t.fg, display: 'flex', gap: t.sp3, flexWrap: 'wrap', alignItems: 'center' },
  cell: { display: 'flex', alignItems: 'center', gap: t.sp3 },
  icon: { color: t.fg3 },
  note: { marginTop: t.sp4, marginBottom: 0, color: t.fg2, fontSize: t.fs1 },
});

export function Access({ scope = '', scopeTitle = 'All workspaces', me, load = getAccess, reload = 0 }: { scope?: string; scopeTitle?: string; me?: Whoami | null; load?: (scope: string) => Promise<AccessReport>; reload?: number }) {
  const [rev, setRev] = useState(0);
  const { data, error } = useLoad(() => load(scope), [scope, load, rev, reload], true, [scope, load]);
  const teams = data?.teams ?? [];
  const grants = data?.grants ?? [];

  return (
    <>
      <ViewHead title="Access" sub={data?.summary || `Teams and roles in ${scopeTitle}.`} />
      <section {...stylex.props(x.frame)} aria-labelledby="h-you">
        <h2 id="h-you" {...stylex.props(s.h2)}>
          You
        </h2>
        {!me ? (
          <Skeleton rows={2} label="Loading who you are" />
        ) : (
          <dl {...stylex.props(s.me)}>
            <dt {...stylex.props(s.dt)}>person</dt>
            <dd {...stylex.props(s.dd)}>{me.person ? <Who name={me.title || me.person} /> : <span {...stylex.props(x.muted)}>anonymous</span>}</dd>
            <dt {...stylex.props(s.dt)}>via</dt>
            <dd {...stylex.props(s.dd)}>{me.via}</dd>
            <dt {...stylex.props(s.dt)}>mode</dt>
            <dd {...stylex.props(s.dd)}>{me.mode}</dd>
            <dt {...stylex.props(s.dt)}>member of</dt>
            <dd {...stylex.props(s.dd)}>
              {(me.memberships ?? []).length ? (
                (me.memberships ?? []).map((m) => (
                  <Badge key={m.scope + m.role} icon={kindIcon(m.kind)}>
                    {m.title || m.scope} · {m.role}
                  </Badge>
                ))
              ) : (
                <span {...stylex.props(x.muted)}>no team or scope membership</span>
              )}
            </dd>
          </dl>
        )}
        {me?.signIn && <p {...stylex.props(s.note)}>{me.signIn}</p>}
      </section>

      {error ? (
        <Failed what="access" error={error} retry={() => setRev((r) => r + 1)} />
      ) : !data ? (
        <Skeleton label="Loading access" />
      ) : data.restricted ? (
        // A viewer or member manages no scope, so it is shown no grant (CONTRACT.md role matrix).
        <section {...stylex.props(s.panel)}>
          <Empty title="Access is for admins">Teams and role grants are shown to the admins and owners of a scope; you manage none. Ask one of them to change a role.</Empty>
        </section>
      ) : (
        <>
          <section {...stylex.props(s.panel)} aria-labelledby="h-teams">
            <h2 id="h-teams" {...stylex.props(s.h2)}>
              Teams
            </h2>
            {teams.length === 0 ? (
              <Empty title="No teams">Teams come from a team source (Keycloak, a forge organisation) or from Team nodes in the graph.</Empty>
            ) : (
              <table {...stylex.props(tb.table)} aria-label="Teams">
                <thead>
                  <tr>
                    {['Team', 'Members', 'Source'].map((h) => (
                      <th key={h} scope="col" {...stylex.props(tb.th, h === 'Source' && tb.hideSm)}>
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {teams.map((tm) => (
                    <tr key={tm.id}>
                      <td {...stylex.props(tb.td)}>
                        <span {...stylex.props(s.cell, tb.t1)}>
                          <Icon name="k-Team" xstyle={s.icon} />
                          {tm.title}
                        </span>
                      </td>
                      <td {...stylex.props(tb.td, tb.num)}>{tm.members}</td>
                      <td {...stylex.props(tb.td, tb.hideSm)}>{tm.source || <span {...stylex.props(x.muted)}>local</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
          <section {...stylex.props(s.panel)} aria-labelledby="h-roles">
            <h2 id="h-roles" {...stylex.props(s.h2)}>
              Roles
            </h2>
            {grants.length === 0 ? (
              <Empty title="No role grants">{data.mode === 'solo' ? 'Solo mode enforces no role: everyone here acts as the owner.' : `Nobody holds a role on ${scopeTitle} yet.`}</Empty>
            ) : (
              <table {...stylex.props(tb.table)} aria-label="Roles">
                <thead>
                  <tr>
                    {['Member', 'Role', 'On', 'Source'].map((h) => (
                      <th key={h} scope="col" {...stylex.props(tb.th, h === 'Source' && tb.hideSm)}>
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {grants.map((g) => (
                    <tr key={g.member + g.role + g.scope}>
                      <td {...stylex.props(tb.td)}>
                        <span {...stylex.props(s.cell)}>
                          <Icon name={kindIcon(g.memberKind)} xstyle={s.icon} />
                          {g.memberTitle || g.member}
                        </span>
                      </td>
                      <td {...stylex.props(tb.td)}>
                        <Badge>{g.role}</Badge>
                      </td>
                      <td {...stylex.props(tb.td, s.wrap)}>{g.scopeTitle || g.scope}</td>
                      <td {...stylex.props(tb.td, tb.hideSm)}>{g.source ? `edit in ${g.source}` : <span {...stylex.props(x.muted)}>local</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        </>
      )}
    </>
  );
}
