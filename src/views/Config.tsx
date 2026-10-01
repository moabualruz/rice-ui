import * as stylex from '@stylexjs/stylex';
import { useEffect, useRef, useState } from 'react';

import { t } from '../tokens/tokens.stylex';
import { addSource, getConfig, getDeps, getSources, putConfig, removeSource, sourceRepos, type DepStatus, type Settings, type SourceInfo, type SourcesReport, type WorkspaceDef } from '../lib/api';
import { subscribeLiveMessages } from '../lib/live';
import { useLoad } from '../lib/useLoad';
import { ago, sourceFreshUntil, sourceIsStale } from '../lib/status';
import { Button, Empty, Failed, Skeleton, Status, ViewHead, tb, x } from '../ui/kit';
import { useTimeLabelClock } from './useMetricFreshnessClock';

// Config is the running configuration (no secret values) as sections: the admin key every write needs,
// Runtime (mode, isolation, address, store), Sources (sync health, remove, add), Workspaces (declared,
// else the per-owner defaults; add, remove), Capabilities (which
// backend each capability uses), SLOs and Saved views. Runtime writes go through PUT /api/config, which
// patches only the keys sent; sources through POST and DELETE /api/sources. All take RICE_ADMIN_TOKEN,
// which lives in component state only, never in storage. A typed source token goes only into its add
// request: the server keeps it in OpenBao and the entry holds its bao:// reference; the field is cleared
// on submit. The server does not hot-reload, so saved runtime fields and sources apply on the next
// restart. Every loader and writer is injectable so tests make no network calls.
const s = stylex.create({
  section: { marginTop: t.sp8 },
  h2: { marginTop: 0, marginBottom: t.sp3, fontFamily: t.fontDisplay, fontSize: t.fs3, fontWeight: t.fwAnnounce },
  p: { marginTop: 0, marginBottom: t.sp5, color: t.fg2, fontSize: t.fs1, maxWidth: t.measure },
  form: { display: 'flex', flexWrap: 'wrap', gap: t.sp5, alignItems: 'flex-end' },
  field: { display: 'grid', gap: t.sp2, fontSize: t.fs1, color: t.fg2 },
  hint: { color: t.fg3, fontSize: t.fs0 },
  rates: { listStyle: 'none', padding: 0, marginTop: t.sp4, marginBottom: 0, display: 'grid', gap: t.sp2, color: t.fg2, fontSize: t.fs1 },
  ok: { color: t.success, fontSize: t.fs1, marginTop: t.sp4, marginBottom: 0 },
  bad: { color: t.danger, fontSize: t.fs1, marginTop: t.sp4, marginBottom: 0 },
});

const RUNTIME = [
  ['mode', 'Mode'],
  ['isolation', 'Isolation'],
  ['addr', 'Address'],
  ['storePath', 'Store'],
] as const;
const RETENTION = [
  ['snapshots', 'Snapshots'],
  ['events', 'Events'],
  ['metrics', 'Metrics'],
] as const;
const KINDS = ['github', 'gitlab', 'vikunja', 'declarative', 'gitea', 'forgejo'];
const blank = { name: '', kind: 'github', repo: '', endpoint: '', priority: '', releaseNotes: true, npmRegistryEndpoint: '', npmRegistryTokenEnv: '', npmRegistryRequestsPerDay: '' };
const blankWs = { name: '', repos: '', superproject: '', tenant: '' };
// wsMembers reads a workspace's members for the table: its repository globs, then its superproject.
const wsMembers = (w: WorkspaceDef) => [...(w.repos ?? []), ...(w.superproject ? [`${w.superproject} and its submodules`] : [])].join(', ');
// labelMap reads "bug=P1, needs-triage=P3" as a source's priorityLabels; the server validates the values.
const labelMap = (text: string) =>
  Object.fromEntries(
    text
      .split(',')
      .map((kv) => kv.split('=').map((x) => x.trim()))
      .filter(([k]) => k)
      .map(([k, v = '']) => [k, v]), // "bug" alone is sent as bug="" for the server to refuse, not dropped
  ) as Record<string, string>;
type Health = NonNullable<SourcesReport['sources']>[number];
type Rate = NonNullable<SourcesReport['identities']>[number];
// rateLine reads one forge identity's rate budget: what is left of its limit, and why its sources wait
// (backed off, or under 5% until the reset). One never reported by the forge says so.
const inTime = (ts: string, now: number) => {
  const sec = Math.max(0, Math.round((Date.parse(ts) - now) / 1000));
  return sec < 60 ? `${sec}s` : `${Math.ceil(sec / 60)}m`;
};
const rateLine = (r: Rate, now: number) =>
  (r.limit <= 0 ? 'not reported yet' : `${r.remaining} of ${r.limit} left${r.reset ? `, resets in ${inTime(r.reset, now)}` : ''}`) +
  (r.backoffUntil ? `; backed off for ${inTime(r.backoffUntil, now)}` : r.low ? '; low: its sources wait for the reset' : '');
// syncCell reads one source's sync health: failing, stale, when it last synced, or never.
const syncCell = (h: Health | undefined, now: number) =>
  !h ? (
    <Status tone="done" word="not synced yet" />
  ) : h.failing ? (
    <Status tone="blocked" word="failing" why={h.lastError} />
  ) : sourceIsStale(h, now) ? (
    <Status tone="review" word={`stale, last ${h.lastSuccess ? ago(h.lastSuccess, now) : 'never'}`} />
  ) : (
    <Status tone="ready" word={h.lastSuccess ? `synced ${ago(h.lastSuccess, now)}` : 'not synced yet'} />
  );

type Msg = { ok: boolean; text: string } | null;
const note = (m: Msg) =>
  m && (
    <p role={m.ok ? 'status' : 'alert'} {...stylex.props(m.ok ? s.ok : s.bad)}>
      {m.text}
    </p>
  );

export function Config({
  reload = 0,
  sourcesReload = 0,
  sourcesConfigReload = 0,
  load = getConfig,
  loadDeps = getDeps,
  save = putConfig,
  loadHealth = getSources,
  add: addSrc = addSource,
  remove: removeSrc = removeSource,
  repos: listRepos = sourceRepos,
  now: nowOverride,
}: {
  reload?: number;
  sourcesReload?: number;
  sourcesConfigReload?: number;
  load?: () => Promise<Settings>;
  loadDeps?: () => Promise<DepStatus[]>;
  save?: (patch: Partial<Settings>, token: string) => Promise<unknown>;
  loadHealth?: () => Promise<SourcesReport>;
  add?: typeof addSource;
  remove?: typeof removeSource;
  repos?: typeof sourceRepos;
  now?: number;
}) {
  const [cfg, setCfg] = useState<Settings | null>(null);
  const [draft, setDraft] = useState<Settings | null>(null);
  const [token, setToken] = useState('');
  const [runMsg, setRunMsg] = useState<Msg>(null);
  const [retMsg, setRetMsg] = useState<Msg>(null);
  const [srcMsg, setSrcMsg] = useState<Msg>(null);
  const [wsMsg, setWsMsg] = useState<Msg>(null);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const [addWs, setAddWs] = useState(blankWs);
  const [add, setAdd] = useState(blank);
  const [secret, setSecret] = useState('');
  // The account's repositories to pick from (sources repos, J1 import selection), once listed.
  const [found, setFound] = useState<{ key: string; owner: string; repos: string[] } | null>(null);
  const repoRequest = useRef(0);
  const instanceForge = add.kind === 'gitea' || add.kind === 'forgejo';
  const canListRepos = add.kind === 'github' || add.kind === 'gitlab' || instanceForge;
  const owner = add.kind === 'gitlab' ? add.repo.trim() : add.repo.trim().split('/')[0];
  const pickerKey = JSON.stringify([add.kind, owner, add.endpoint.trim()]);
  const [rev, setRev] = useState(0);
  const [depsRev, setDepsRev] = useState(0);
  const [healthRev, setHealthRev] = useState(0);
  const [viewsLive, setViewsLive] = useState(0);
  const baseline = useRef<string | null>(null);
  const saveScope = useRef(0);
  const saveRevision = useRef(0);
  const savedFields = useRef(new Map<string, { revision: number; value: unknown }>());
  const rememberSave = (patch: Partial<Settings>, submitted?: Settings) => {
    if (!baseline.current) return;
    const previous = JSON.parse(baseline.current) as Settings;
    const next = { ...previous, ...patch };
    setCfg(next);
    setDraft((current) => {
      if (!current) return next;
      const edits = Object.fromEntries(Object.entries(current).filter(
        ([key, value]) => JSON.stringify(value) !== JSON.stringify(
          (submitted && Object.hasOwn(patch, key) ? submitted : previous)[key as keyof Settings],
        ),
      ));
      return { ...next, ...edits };
    });
    const revision = ++saveRevision.current;
    for (const [key, value] of Object.entries(patch)) savedFields.current.set(key, { revision, value });
    baseline.current = JSON.stringify(next);
  };
  const depsRead = useLoad(loadDeps, [loadDeps, rev, reload, depsRev], true, [loadDeps]);
  const healthRead = useLoad(loadHealth, [loadHealth, rev, reload, sourcesReload, healthRev], true, [loadHealth]);
  const deps = depsRead.data ?? [];
  const health = healthRead.data?.sources ?? [];
  const rates = healthRead.data?.identities ?? [];
  const now = useTimeLabelClock(
    health.map((source) => source.lastSuccess),
    nowOverride,
    rates.flatMap((rate) => [rate.reset, rate.backoffUntil]),
    [],
    health.map(sourceFreshUntil),
  );

  useEffect(() => {
    repoRequest.current++;
    setFound(null);
    setSrcMsg((current) => current?.ok ? current : null);
  }, [pickerKey, secret, token]);

  useEffect(() => subscribeLiveMessages((event) => {
    if (event.kind === 'view') setViewsLive((n) => n + 1);
  }), []);

  useEffect(() => {
    const scope = ++saveScope.current;
    savingRef.current = false;
    setSaving(false);
    setRunMsg(null);
    setRetMsg(null);
    setSrcMsg(null);
    setWsMsg(null);
    return () => { if (saveScope.current === scope) saveScope.current++; };
  }, [load, save, addSrc, removeSrc]);

  useEffect(() => {
    baseline.current = null;
    savedFields.current.clear();
    setCfg(null);
    setDraft(null);
  }, [load]);

  const { data: read, error } = useLoad(() => {
    const saved = saveRevision.current;
    return load().then((settings) => ({ settings, saved }));
  }, [load, rev, reload, viewsLive, sourcesConfigReload], true, [load]);
  useEffect(() => {
    if (!read) return;
    // A config event can start its read before the save's HTTP response. Keep completed writes in
    // that snapshot, while still accepting unrelated server fields; later reads are authoritative.
    const loaded = { ...read.settings, ...Object.fromEntries(
      [...savedFields.current].filter(([, field]) => field.revision > read.saved).map(([key, field]) => [key, field.value]),
    ) };
    const previous = baseline.current;
    const previousSettings = previous ? (JSON.parse(previous) as Settings) : null;
    setCfg(loaded);
    setDraft((current) => {
      if (!current || !previousSettings) return loaded;
      const edits = Object.fromEntries(
        Object.entries(current).filter(([key, value]) => JSON.stringify(value) !== JSON.stringify(previousSettings[key as keyof Settings])),
      );
      return { ...loaded, ...edits };
    });
    baseline.current = JSON.stringify(loaded);
  }, [read]);

  const head = <ViewHead title="Config" sub="The running configuration, without secret values. Writes patch the config file." />;
  if (error && !cfg)
    return (
      <>
        {head}
        <Failed what="the configuration" error={error} retry={() => setRev((r) => r + 1)} />
      </>
    );
  if (!cfg || !draft)
    return (
      <>
        {head}
        <Skeleton label="Loading configuration" />
      </>
    );
  // A caller whose role may not read the deployment config (team: not an admin or owner of a tenant;
  // saas: no admin key) is served mode and isolation only, so the view says so instead of showing empty
  // sections it could not fill (CONTRACT.md role matrix).
  if (cfg.restricted)
    return (
      <>
        {head}
        <Empty title="Config is for admins">
          This {cfg.mode} deployment shows its configuration to admins and owners of a tenant. Ask one of them, or send the admin key.
        </Empty>
      </>
    );

  const fail = (set: (m: Msg) => void, scope = saveScope.current) => (e: unknown) => {
    if (scope === saveScope.current) set({ ok: false, text: String(e).replace(/^Error: /, '') });
  };
  // A response acknowledges a file patch, not an ordered snapshot. Keep mutations sequential so
  // a late acknowledgement cannot make an older value the editor's saved baseline.
  const beginWrite = () => {
    if (savingRef.current) return false;
    savingRef.current = true;
    setSaving(true);
    return true;
  };
  const finishWrite = (scope: number) => () => {
    if (scope !== saveScope.current) return;
    savingRef.current = false;
    setSaving(false);
  };
  // Send only what was edited: echoing the served (possibly env-overridden) values back would write them.
  const saveRuntime = (e: React.FormEvent) => {
    e.preventDefault();
    if (!beginWrite()) return;
    setRunMsg(null);
    const scope = saveScope.current;
    const patch = Object.fromEntries(RUNTIME.filter(([k]) => draft[k] !== cfg[k]).map(([k]) => [k, draft[k]]));
    save(patch, token)
      .then(() => {
        if (scope !== saveScope.current) return;
        rememberSave(patch, draft);
        setRunMsg({ ok: true, text: 'Saved; runtime fields apply on the next restart.' });
      })
      .catch(fail(setRunMsg, scope))
      .finally(finishWrite(scope));
  };
  const saveRetention = (e: React.FormEvent) => {
    e.preventDefault();
    const retention = draft.retention;
    if (!retention) return;
    if (!beginWrite()) return;
    setRetMsg(null);
    const scope = saveScope.current;
    save({ retention }, token)
      .then(() => {
        if (scope !== saveScope.current) return;
        rememberSave({ retention }, draft);
        setRetMsg({ ok: true, text: 'Saved retention.' });
      })
      .catch(fail(setRetMsg, scope))
      .finally(finishWrite(scope));
  };
  const srcDone = (text: string, update: (sources: SourceInfo[]) => SourceInfo[]) => {
    if (!baseline.current) return;
    const latest = JSON.parse(baseline.current) as Settings;
    rememberSave({ sources: update(latest.sources) });
    setSrcMsg({ ok: true, text });
  };
  const newSource: SourceInfo = {
    name: add.name.trim(),
    kind: add.kind,
    repo: instanceForge ? add.endpoint.trim() : add.repo.trim(),
    ...(instanceForge ? { repos: [add.repo.trim()] } : add.endpoint.trim() && { endpoint: add.endpoint.trim() }),
    ...(add.priority.trim() && { priorityLabels: labelMap(add.priority) }),
    ...((add.kind === 'github' || add.kind === 'gitlab') && !add.releaseNotes && { releaseNotes: false }),
    ...(add.kind === 'github' && add.npmRegistryEndpoint.trim() && {
      npmRegistry: {
        endpoint: add.npmRegistryEndpoint.trim(),
        ...(add.npmRegistryTokenEnv.trim() && { tokenEnv: add.npmRegistryTokenEnv.trim() }),
        ...(add.npmRegistryRequestsPerDay.trim() && { requestsPerDay: Number(add.npmRegistryRequestsPerDay) }),
      },
    }),
  };
  const addOne = (e: React.FormEvent) => {
    e.preventDefault();
    if (!beginWrite()) return;
    const typed = secret;
    setSecret(''); // the token is never kept past its one request, whatever the answer
    setSrcMsg(null);
    const scope = saveScope.current;
    addSrc(newSource, typed, token)
      .then((saved) => {
        if (scope !== saveScope.current) return;
        srcDone(`Added ${saved.name}${saved.token ? '; its token is kept in the vault' : ''}. It syncs on the next sync, no restart needed.`,
          (sources) => [...sources.filter((source) => source.name !== saved.name), saved]);
        setAdd((current) => current === add ? blank : current);
      })
      .catch(fail(setSrcMsg, scope))
      .finally(finishWrite(scope));
  };
  const listOne = () => {
    const request = ++repoRequest.current;
    setSrcMsg(null);
    listRepos({ kind: add.kind, owner, ...(add.endpoint.trim() && { endpoint: add.endpoint.trim() }), ...(secret && { token: secret }) }, token)
      .then((repos) => {
        if (request === repoRequest.current) setFound({ key: pickerKey, owner, repos });
      })
      .catch((e) => {
        if (request === repoRequest.current) fail(setSrcMsg)(e);
      });
  };
  const removeOne = (name: string) => {
    if (!beginWrite()) return;
    setSrcMsg(null);
    const scope = saveScope.current;
    removeSrc(name, token)
      .then((r) => {
        if (scope !== saveScope.current) return;
        srcDone(
          `Removed ${name}${r.secretDeleted ? ' and its vault token' : ''}${r.pruned.length ? `; pruned what it mirrored (${r.pruned.join(', ')})` : ''}.`,
          (sources) => sources.filter((o) => o.name !== name),
        );
      })
      .catch(fail(setSrcMsg, scope))
      .finally(finishWrite(scope));
  };
  // Workspaces are saved whole (PUT patches the workspaces key): the declared list with one added or
  // removed. The first declared one replaces the per-owner defaults.
  const saveWorkspaces = (next: WorkspaceDef[], text: string) => {
    if (!beginWrite()) return;
    setWsMsg(null);
    const scope = saveScope.current;
    save({ workspaces: next }, token)
      .then(() => {
        if (scope !== saveScope.current) return;
        rememberSave({ workspaces: next });
        setWsMsg({ ok: true, text });
      })
      .catch(fail(setWsMsg, scope))
      .finally(finishWrite(scope));
  };
  const newWs: WorkspaceDef = {
    name: addWs.name.trim(),
    ...(addWs.repos.trim() && { repos: addWs.repos.split(',').map((g) => g.trim()).filter(Boolean) }),
    ...(addWs.superproject.trim() && { superproject: addWs.superproject.trim() }),
    ...(addWs.tenant.trim() && { tenant: addWs.tenant.trim() }),
  };
  const addOneWs = (e: React.FormEvent) => {
    e.preventDefault();
    if (savingRef.current) return;
    saveWorkspaces([...cfg.workspaces, newWs], `Added workspace ${newWs.name}; its repositories joined it.`);
    setAddWs(blankWs);
  };
  const declared = cfg.workspaces.length > 0;
  const shownWs = declared ? cfg.workspaces : cfg.defaultWorkspaces;
  const locked = !token;
  const lockHint = locked ? 'Enter the admin key first' : undefined;
  const retention = draft.retention;

  return (
    <>
      {head}
      {error && <Failed what="the configuration" error={error} retry={() => setRev((r) => r + 1)} />}
      <section {...stylex.props(x.frame)} aria-labelledby="cfg-key">
        <h2 id="cfg-key" {...stylex.props(s.h2)}>
          Admin key
        </h2>
        <p {...stylex.props(s.p)}>Every write here needs the deployment's RICE_ADMIN_TOKEN. The key stays on this page only; it is never stored.</p>
        <label {...stylex.props(s.field)}>
          Admin key
          <input type="password" autoComplete="off" value={token} onChange={(e) => setToken(e.target.value)} {...stylex.props(x.input)} />
        </label>
      </section>

      <section {...stylex.props(s.section)} aria-labelledby="cfg-run">
        <h2 id="cfg-run" {...stylex.props(s.h2)}>
          Runtime
        </h2>
        <p {...stylex.props(s.p)}>Only the fields you change are sent. They apply on the next restart.</p>
        <form aria-label="Edit runtime" onSubmit={saveRuntime} {...stylex.props(s.form)}>
          {RUNTIME.map(([k, label]) => (
            <label key={k} {...stylex.props(s.field)}>
              {label}
              <input value={draft[k]} onChange={(e) => setDraft({ ...draft, [k]: e.target.value })} {...stylex.props(x.input)} />
            </label>
          ))}
          <Button type="submit" variant="primary" disabled={locked || saving} title={lockHint}>
            Save runtime
          </Button>
        </form>
        {note(runMsg)}
      </section>

      {retention && (
        <section {...stylex.props(s.section)} aria-labelledby="cfg-retention">
          <h2 id="cfg-retention" {...stylex.props(s.h2)}>
            Retention
          </h2>
          <form aria-label="Edit retention" onSubmit={saveRetention} {...stylex.props(s.form)}>
            {RETENTION.map(([key, label]) => (
              <label key={key} {...stylex.props(s.field)}>
                {label}
                <input value={retention[key]} onChange={(e) => setDraft({ ...draft, retention: { ...retention, [key]: e.target.value } })} {...stylex.props(x.input)} />
              </label>
            ))}
            <Button type="submit" variant="primary" disabled={locked || saving} title={lockHint}>
              Save retention
            </Button>
          </form>
          {note(retMsg)}
        </section>
      )}

      <section {...stylex.props(s.section)} aria-labelledby="cfg-src">
        <h2 id="cfg-src" {...stylex.props(s.h2)}>
          Sources
        </h2>
        <p {...stylex.props(s.p)}>Where rice-observe syncs work from. A token typed here is kept in the vault (OpenBao); the config holds only its reference.</p>
        {healthRead.error && <Failed what="source health" error={healthRead.error} retry={() => setHealthRev((n) => n + 1)} />}
        {cfg.sources.length === 0 ? (
          <Empty title="No sources configured">Add a forge or tracker below to start syncing its issues and pull requests.</Empty>
        ) : (
          <table {...stylex.props(tb.table)} aria-label="Sources">
            <thead>
              <tr>
                {['Name', 'Kind', 'Repository or endpoint', 'Sync', 'Token', 'Scope', ''].map((h, i) => (
                  <th key={i} scope="col" {...stylex.props(tb.th, i > 3 && i < 6 && tb.hideMd, (i === 1 || i === 2) && tb.hideSm)}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {cfg.sources.map((src) => (
                <tr key={src.name}>
                  <td {...stylex.props(tb.td, x.mono)}>{src.name}</td>
                  <td {...stylex.props(tb.td, tb.hideSm)}>{src.kind}</td>
                  <td {...stylex.props(tb.td, tb.hideSm, x.mono)}>{src.repo || src.endpoint || '-'}</td>
                  <td {...stylex.props(tb.td)}>{syncCell(health.find((h) => h.config === src.name), now)}</td>
                  <td {...stylex.props(tb.td, tb.hideMd, x.mono)}>{src.token ? 'in vault' : src.tokenEnv ? `env ${src.tokenEnv}` : 'shared'}</td>
                  <td {...stylex.props(tb.td, tb.hideMd, x.mono)}>{src.scope || '-'}</td>
                  <td {...stylex.props(tb.td, tb.r)}>
                    <Button small variant="danger" disabled={locked || saving} title={lockHint} aria-label={`Remove ${src.name}`} onClick={() => removeOne(src.name)}>
                      Remove
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {rates.length > 0 && (
          <ul aria-label="Rate budgets" {...stylex.props(s.rates)}>
            {rates.map((r) => (
              <li key={r.identity}>
                <span {...stylex.props(x.mono)}>{r.identity}</span> {rateLine(r, now)}
              </li>
            ))}
          </ul>
        )}
        <form
          aria-label="Add source"
          {...stylex.props(s.form, s.section)}
          onSubmit={addOne}
        >
          <label {...stylex.props(s.field)}>
            Name
            <input value={add.name} onChange={(e) => setAdd({ ...add, name: e.target.value })} {...stylex.props(x.input)} />
          </label>
          <label {...stylex.props(s.field)}>
            Kind
            <select
              value={add.kind}
              onChange={(e) => {
                setAdd({ ...add, kind: e.target.value });
                setFound(null);
              }}
              {...stylex.props(x.select)}
            >
              {KINDS.map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
          </label>
          <label {...stylex.props(s.field)}>
            Repository
            <input value={add.repo} placeholder={add.kind === 'gitlab' ? 'group, subgroup, or username' : instanceForge ? 'owner/name or owner/*' : 'owner/name or base URL'} onChange={(e) => setAdd({ ...add, repo: e.target.value })} {...stylex.props(x.input)} />
          </label>
          {instanceForge && (
            <label {...stylex.props(s.field)}>
              Instance URL
              <input type="url" required value={add.endpoint} placeholder="https://forge.example" onChange={(e) => setAdd({ ...add, endpoint: e.target.value })} {...stylex.props(x.input)} />
            </label>
          )}
          <Button disabled={locked || !canListRepos || !owner || (instanceForge && (!add.endpoint.trim() || !secret))} title={lockHint} onClick={listOne}>
            List repositories
          </Button>
          {found && canListRepos && found.key === pickerKey && (
            <label {...stylex.props(s.field)}>
              Pick a repository
              <select
                value=""
                onChange={(e) => {
                  const repo = e.target.value;
                  setAdd({ ...add, repo, name: add.name || repo.split('/').pop() || '' });
                }}
                {...stylex.props(x.select)}
              >
                <option value="" disabled>
                  {found.repos.length} repositories of {found.owner}
                </option>
                {found.repos.map((r) => (
                  <option key={r}>{r}</option>
                ))}
              </select>
            </label>
          )}
          {!instanceForge && (
            <label {...stylex.props(s.field)}>
              Endpoint (optional)
              <input value={add.endpoint} onChange={(e) => setAdd({ ...add, endpoint: e.target.value })} {...stylex.props(x.input)} />
            </label>
          )}
          <label {...stylex.props(s.field)}>
            Priority labels (optional)
            <input value={add.priority} placeholder="bug=P1, needs-triage=P3" onChange={(e) => setAdd({ ...add, priority: e.target.value })} {...stylex.props(x.input)} />
            <span {...stylex.props(s.hint)}>This source's labels that mean P0 to P3, for items without a P0-P3 label.</span>
          </label>
          {(add.kind === 'github' || add.kind === 'gitlab') && (
            <label {...stylex.props(s.field)}>
              <span>
                <input type="checkbox" checked={add.releaseNotes} onChange={(e) => setAdd({ ...add, releaseNotes: e.target.checked })} /> Release bodies as notes
              </span>
              <span {...stylex.props(s.hint)}>Keeps each release's body as its notes (on by default); off stores none.</span>
            </label>
          )}
          {add.kind === 'github' && (
            <>
              <label {...stylex.props(s.field)}>
                npm registry endpoint (optional)
                <input aria-label="npm registry endpoint" value={add.npmRegistryEndpoint} onChange={(e) => setAdd({ ...add, npmRegistryEndpoint: e.target.value })} {...stylex.props(x.input)} />
                <span {...stylex.props(s.hint)}>Enables version-matched npm source hints. Use a private registry to resolve private packages.</span>
              </label>
              <label {...stylex.props(s.field)}>
                npm registry token env (optional)
                <input aria-label="npm registry token env" value={add.npmRegistryTokenEnv} disabled={!add.npmRegistryEndpoint.trim()} onChange={(e) => setAdd({ ...add, npmRegistryTokenEnv: e.target.value })} {...stylex.props(x.input)} />
                <span {...stylex.props(s.hint)}>Name only, for example RICE_SOURCE_GH_NPM_REGISTRY_TOKEN. The token stays in the environment.</span>
              </label>
              <label {...stylex.props(s.field)}>
                npm registry requests per day (optional)
                <input aria-label="npm registry requests per day" type="number" min="1" max="1000" value={add.npmRegistryRequestsPerDay} disabled={!add.npmRegistryEndpoint.trim()} onChange={(e) => setAdd({ ...add, npmRegistryRequestsPerDay: e.target.value })} {...stylex.props(x.input)} />
                <span {...stylex.props(s.hint)}>Maximum 1000 per source per day; default 1000.</span>
              </label>
            </>
          )}
          <label {...stylex.props(s.field)}>
            Token (optional)
            <input type="password" autoComplete="off" value={secret} onChange={(e) => setSecret(e.target.value)} {...stylex.props(x.input)} />
            <span {...stylex.props(s.hint)}>Kept in the vault, never shown again. {instanceForge ? 'Empty syncs public repositories anonymously; listing requires a token.' : 'Empty uses the shared forge token.'}</span>
          </label>
          <Button type="submit" variant="primary" disabled={locked || saving || !newSource.name || (instanceForge && (!add.endpoint.trim() || !add.repo.trim().includes('/'))) || cfg.sources.some((o) => o.name === newSource.name)} title={lockHint}>
            Add source
          </Button>
        </form>
        {note(srcMsg)}
      </section>

      <section {...stylex.props(s.section)} aria-labelledby="cfg-ws">
        <h2 id="cfg-ws" {...stylex.props(s.h2)}>
          Workspaces
        </h2>
        <p {...stylex.props(s.p)}>
          {declared
            ? 'The workspaces the scope picker offers. Each sync places the repositories its members select in it; one removed here leaves the graph.'
            : 'None declared, so each forge owner is a workspace of its repositories (below). Declaring one replaces these defaults.'}
        </p>
        {shownWs.length === 0 ? (
          <Empty title="No workspaces">Add a github or gitlab source for its owner's workspace, or declare one below.</Empty>
        ) : (
          <table {...stylex.props(tb.table)} aria-label="Workspaces">
            <thead>
              <tr>
                {['Workspace', 'Members', 'Tenant', ''].map((h, i) => (
                  <th key={i} scope="col" {...stylex.props(tb.th, i === 2 && tb.hideSm)}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {shownWs.map((w) => (
                <tr key={w.name}>
                  <td {...stylex.props(tb.td, x.mono)}>{w.name}</td>
                  <td {...stylex.props(tb.td, x.mono)}>{wsMembers(w)}</td>
                  <td {...stylex.props(tb.td, tb.hideSm, x.mono)}>{w.tenant || '-'}</td>
                  <td {...stylex.props(tb.td, tb.r)}>
                    {declared ? (
                      <Button
                        small
                        variant="danger"
                        disabled={locked || saving}
                        title={lockHint}
                        aria-label={`Remove workspace ${w.name}`}
                        onClick={() => saveWorkspaces(cfg.workspaces.filter((o) => o.name !== w.name), `Removed workspace ${w.name}.`)}
                      >
                        Remove
                      </Button>
                    ) : (
                      <span {...stylex.props(s.hint)}>default</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <form aria-label="Add workspace" {...stylex.props(s.form, s.section)} onSubmit={addOneWs}>
          <label {...stylex.props(s.field)}>
            Name
            <input value={addWs.name} onChange={(e) => setAddWs({ ...addWs, name: e.target.value })} {...stylex.props(x.input)} />
          </label>
          <label {...stylex.props(s.field)}>
            Repositories
            <input value={addWs.repos} placeholder="Cura-OS/*, moabualruz/dotfiles" onChange={(e) => setAddWs({ ...addWs, repos: e.target.value })} {...stylex.props(x.input)} />
            <span {...stylex.props(s.hint)}>Globs over owner/name, comma separated; github: or gitlab: picks the forge.</span>
          </label>
          <label {...stylex.props(s.field)}>
            Superproject (optional)
            <input value={addWs.superproject} placeholder="Cura-OS/curaos" onChange={(e) => setAddWs({ ...addWs, superproject: e.target.value })} {...stylex.props(x.input)} />
            <span {...stylex.props(s.hint)}>It and every submodule it declares.</span>
          </label>
          <label {...stylex.props(s.field)}>
            Tenant (optional)
            <input value={addWs.tenant} placeholder="tenant:acme" onChange={(e) => setAddWs({ ...addWs, tenant: e.target.value })} {...stylex.props(x.input)} />
          </label>
          <Button
            type="submit"
            variant="primary"
            disabled={locked || saving || !newWs.name || !(newWs.repos || newWs.superproject) || cfg.workspaces.some((o) => o.name === newWs.name)}
            title={lockHint}
          >
            Add workspace
          </Button>
        </form>
        {note(wsMsg)}
      </section>

      <section {...stylex.props(s.section)} aria-labelledby="cfg-cap">
        <h2 id="cfg-cap" {...stylex.props(s.h2)}>
          Capabilities
        </h2>
        {depsRead.error && <Failed what="the capability report" error={depsRead.error} retry={() => setDepsRev((n) => n + 1)} />}
        {deps.length === 0 ? (
          <Empty title="No capability report">The dependency report (rice-observe doctor) did not load.</Empty>
        ) : (
          <table {...stylex.props(tb.table)} aria-label="Capabilities">
            <thead>
              <tr>
                {['Capability', 'Backend', 'Mode', 'Why'].map((h, i) => (
                  <th key={h} scope="col" {...stylex.props(tb.th, i > 1 && tb.hideSm)}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {deps.map((d) => (
                <tr key={d.capability}>
                  <td {...stylex.props(tb.td, x.mono)}>{d.capability}</td>
                  <td {...stylex.props(tb.td)}>{d.chosen && !d.failed ? <Status tone="ready" word={d.chosen} /> : <Status tone="blocked" word={d.chosen || 'unavailable'} />}</td>
                  <td {...stylex.props(tb.td, tb.hideSm)}>{d.mode}</td>
                  <td {...stylex.props(tb.td, tb.hideSm)}>{d.reason}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section {...stylex.props(s.section)} aria-labelledby="cfg-slo">
        <h2 id="cfg-slo" {...stylex.props(s.h2)}>
          SLOs
        </h2>
        {cfg.slos.length === 0 ? (
          <Empty title="No SLOs">Add objectives under slos: in the config file; each rolls an error budget onto its target.</Empty>
        ) : (
          <table {...stylex.props(tb.table)} aria-label="SLOs">
            <thead>
              <tr>
                {['SLO', 'Target', 'Objective', 'Window'].map((h) => (
                  <th key={h} scope="col" {...stylex.props(tb.th)}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {cfg.slos.map((o) => (
                <tr key={o.id}>
                  <td {...stylex.props(tb.td, x.mono)}>{o.id}</td>
                  <td {...stylex.props(tb.td, x.mono)}>{o.target}</td>
                  <td {...stylex.props(tb.td)}>{o.objective}</td>
                  <td {...stylex.props(tb.td)}>{o.window}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section {...stylex.props(s.section)} aria-labelledby="cfg-views">
        <h2 id="cfg-views" {...stylex.props(s.h2)}>
          Saved views
        </h2>
        {cfg.views.length === 0 ? (
          <Empty title="No saved views">Save any list with "Save as view" below it; it joins the rail under Views.</Empty>
        ) : (
          <table {...stylex.props(tb.table)} aria-label="Saved views">
            <thead>
              <tr>
                {['View', 'Op', 'Kind', 'Scope', 'Status'].map((h) => (
                  <th key={h} scope="col" {...stylex.props(tb.th)}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {cfg.views.map((v) => (
                <tr key={v.id}>
                  <td {...stylex.props(tb.td)}>{v.title}</td>
                  <td {...stylex.props(tb.td, x.mono)}>{v.op}</td>
                  <td {...stylex.props(tb.td)}>{v.kind || '-'}</td>
                  <td {...stylex.props(tb.td, x.mono)}>{v.scope || '-'}</td>
                  <td {...stylex.props(tb.td)}>{v.status || '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </>
  );
}
