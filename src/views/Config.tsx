import * as stylex from '@stylexjs/stylex';
import { useEffect, useRef, useState } from 'react';

import { t } from '../tokens/tokens.stylex';
import { addSource, getAdapters, getConfig, getDeps, getSources, putConfig, removeSource, sourceRepos, type DepStatus, type Settings, type SourceInfo, type SourcesReport, type WorkspaceDef } from '../lib/api';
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
  group: { width: '100%', borderStyle: 'none', padding: 0, margin: 0 },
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
const KINDS = ['github', 'gitlab', 'vikunja', 'declarative', 'gitea', 'forgejo', 'jenkins', 'woodpecker', 'kubernetes', 'argocd', 'flux', 'external'];
const blankExternal = { scope: '', version: '' };
const blank = { name: '', kind: 'github', repo: '', endpoint: '', priority: '', releaseNotes: true, npmRegistryEndpoint: '', npmRegistryTokenEnv: '', npmRegistryRequestsPerDay: '' };
const blankCI = { username: '', job: '', profile: 'core', stageChildLimit: '', repository: '', branch: '', scope: '', maxPages: '' };
type WatchKey = 'windowSeconds' | 'maxFrames' | 'maxFrameBytes';
type WatchDraft = Record<WatchKey, string> & { bounds: Record<WatchKey, { min: number; max: number }>; minTimeout: number };
function watchDraftFromCatalog(value: unknown): WatchDraft {
 const record = (entry: unknown): Record<string, unknown> | undefined => typeof entry === 'object' && entry !== null && !Array.isArray(entry) ? entry as Record<string, unknown> : undefined;
 const schema = record(value); const properties = record(schema?.properties);
 const keys: WatchKey[] = ['windowSeconds', 'maxFrames', 'maxFrameBytes'];
 if (schema?.type !== 'object' || schema.additionalProperties !== false || schema['x-requires-own-token'] !== true || !Array.isArray(schema.required) || schema.required.length !== keys.length || keys.some(key => !(schema.required as unknown[]).includes(key)) || !Number.isSafeInteger(schema['x-min-request-timeout-seconds']) || Number(schema['x-min-request-timeout-seconds']) < 1) throw new Error('Watch policy is unavailable in the adapter catalog.');
 const bounds = {} as WatchDraft['bounds']; const values = {} as Record<WatchKey, string>;
 for (const key of keys) {
   const field = record(properties?.[key]); const min = field?.minimum; const max = field?.maximum; const hint = field?.['x-suggested-default'];
   if (field?.type !== 'integer' || !Number.isSafeInteger(min) || !Number.isSafeInteger(max) || !Number.isSafeInteger(hint) || Number(min) < 1 || Number(max) < Number(min) || Number(hint) < Number(min) || Number(hint) > Number(max)) throw new Error('Watch bounds are unavailable in the adapter catalog.');
   bounds[key] = { min: Number(min), max: Number(max) }; values[key] = String(hint);
 }
 return { ...values, bounds, minTimeout: Number(schema['x-min-request-timeout-seconds']) };
}
const blankMapping = { itemsPath: '', itemKind: '', idField: '', titleField: '', statusField: '', statusMap: '', healthy: '', unhealthy: '', timeout: '', maxBytes: '', allowedHosts: '' };
const gitopsKind = (kind: string) => kind === 'kubernetes' || kind === 'argocd' || kind === 'flux';
const mappedKind = (kind: string) => gitopsKind(kind) || kind === 'declarative';

function requireHTTPURL(value: string, label: string, base = true) {
  // Inspect raw input before WHATWG URL can discard userinfo, controls or dot segments.
  const authority = value.match(/^https?:\/\/([^/?#]*)/i)?.[1];
  if (!authority || authority.includes('@') || /[\\\u0000-\u001f\u007f-\u009f]/u.test(value)) {
    throw new Error(`${label} must be an absolute http(s) URL without userinfo, backslashes or control characters.`);
  }
  let url: URL;
  try { url = new URL(value); } catch { throw new Error(`${label} must be an absolute http(s) URL.`); }
  let path: string;
  try { path = decodeURIComponent(value.match(/^https?:\/\/[^/?#]*(\/[^?#]*)?/i)?.[1] ?? ''); }
  catch { throw new Error(`${label} must have a valid encoded path.`); }
  if (!['http:', 'https:'].includes(url.protocol) || !url.hostname || url.username || url.password || (base && value.includes('?')) || value.includes('#') || /\/(?:\.|\.\.)(?:\/|$)/.test(path)) {
    throw new Error(`${label} must use http(s) without credentials, ${base ? 'query, ' : ''}fragment or dot path segments.`);
  }
}

function healthWords(text: string, label: string): SourceInfo['healthy'] {
  if (text.trim() === '') return undefined;
  let value: unknown;
  try { value = JSON.parse(text); } catch { throw new Error(`${label} must be a JSON array of strings.`); }
  if (!Array.isArray(value)) throw new Error(`${label} must be a JSON array of strings.`);
  const words: NonNullable<SourceInfo['healthy']> = [];
  for (const word of value) {
    if (typeof word !== 'string') throw new Error(`${label} must contain strings.`);
    if (word === '' || word.trim() !== word || /[\u0000-\u001f\u007f-\u009f]/u.test(word)) throw new Error(`${label} must contain nonempty words without surrounding whitespace or control characters.`);
    if (words.includes(word)) throw new Error(`${label} must contain distinct words; duplicate ${word}.`);
    words.push(word);
  }
  return words;
}

function statusMapping(text: string): SourceInfo['statusMap'] {
  if (!text.trim()) return undefined;
  const mapping: NonNullable<SourceInfo['statusMap']> = {};
  for (const entry of text.split(/[,\n]/)) {
    const parts = entry.split('=');
    if (parts.length !== 2) throw new Error('Status mapping uses raw=mapped entries separated by commas or newlines.');
    const [raw, mapped] = parts.map((value) => value.trim());
    if (!raw || !mapped || /[\u0000-\u001f\u007f-\u009f]/u.test(raw + mapped)) throw new Error('Status mapping requires nonempty raw and mapped words without control characters.');
    if (Object.hasOwn(mapping, raw)) throw new Error(`Duplicate raw status mapping for ${raw}.`);
    Object.defineProperty(mapping, raw, { value: mapped, enumerable: true, configurable: true, writable: true });
  }
  return mapping;
}

function allowedHost(host: string) {
  if (!host || /[\s/\\?#@\[\]\u0000-\u001f\u007f-\u009f]/u.test(host)) return false;
  if (!host.includes(':')) return true;
  // Bare IPv6 is a host; host:port entries cannot match the adapter's Hostname check.
  try { return new URL(`http://[${host}]`).hostname !== ''; } catch { return false; }
}
// Draft rows keep numeric identifiers as text until validation; the generated API owns the wire types.
type RunnerDraft = { key: number; native: string; runner: string };
type RepositoryDraft = { key: number; id: string; fullName: string; nodeID: string };
const ciIdentifier = (value: string) => value !== '' && !/[\s\u0000-\u001f\u007f-\u009f]/u.test(value);
const nativeName = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;
const positiveID = (value: string, label: string, numeric: boolean) => {
  if (!/^[1-9][0-9]*$/.test(value) || BigInt(value) > (numeric ? BigInt(Number.MAX_SAFE_INTEGER) : 9223372036854775807n)) {
    throw new Error(`${label} must be a canonical positive ${numeric ? 'safe integer (at most 9007199254740991)' : 'int64 (at most 9223372036854775807)'}.`);
  }
};
const boundedCount = (value: string, label: string, min: number, max: number) => {
  if (!/^(0|[1-9][0-9]*)$/.test(value) || !Number.isSafeInteger(Number(value)) || Number(value) < min || Number(value) > max) {
    throw new Error(`${label} must be an integer from ${min} to ${max}.`);
  }
  return Number(value);
};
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
  loadAdapters = getAdapters,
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
  loadAdapters?: typeof getAdapters;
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
  const addDraft = useRef(add);
  addDraft.current = add;
  const [native, setNative] = useState(blankCI);
  const [externalDraft, setExternalDraft] = useState(blankExternal);
  const currentExternalDraft = useRef(externalDraft);
  currentExternalDraft.current = externalDraft;
  const [mapping, setMapping] = useState(blankMapping);
  const [resourceSelection, setResourceSelection] = useState<NonNullable<SourceInfo['resources']> | null>(null);
  const [resourceChoices, setResourceChoices] = useState<string[]>([]);
  const [resourcesLoading, setResourcesLoading] = useState(false);
  const [watch, setWatch] = useState<WatchDraft | null>(null);
  const [watchLoading, setWatchLoading] = useState(false);
  const watchRequest = useRef(0);
  const resourceRequest = useRef(0);
  const [runners, setRunners] = useState<RunnerDraft[]>([]);
  const [repositories, setRepositories] = useState<RepositoryDraft[]>([]);
  const rowKey = useRef(0);
  const [secret, setSecret] = useState('');
  // The account's repositories to pick from (sources repos, J1 import selection), once listed.
  const [found, setFound] = useState<{ key: string; owner: string; repos: string[] } | null>(null);
  const repoRequest = useRef(0);
  const instanceForge = add.kind === 'gitea' || add.kind === 'forgejo';
  const external = add.kind === 'external';
  const nativeCI = add.kind === 'jenkins' || add.kind === 'woodpecker';
  const gitops = gitopsKind(add.kind);
  const mappedSource = mappedKind(add.kind);
  const eventsOnly = add.kind === 'kubernetes' && resourceSelection !== null && !resourceSelection.includes('deployments');
  const selectableResources = add.kind === 'kubernetes' || add.kind === 'flux';
  const deploymentPolicy = gitops && !eventsOnly || add.kind === 'declarative' && mapping.itemKind.trim() === 'Deployment';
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
    if (!token || savingRef.current) return false;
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
  const newSource: SourceInfo = external ? {
    name: add.name.trim(), kind: 'external', repo: '', scope: externalDraft.scope.trim(),
    ...(externalDraft.version.trim() && { version: externalDraft.version.trim() }),
  } : {
    name: add.name.trim(),
    kind: add.kind,
    repo: add.kind === 'declarative' ? '' : instanceForge ? add.endpoint.trim() : add.repo.trim(),
    ...(instanceForge ? { repos: [add.repo.trim()] } : !nativeCI && !mappedSource && add.endpoint.trim() && { endpoint: add.endpoint.trim() }),
    ...(!nativeCI && !mappedSource && add.priority.trim() && { priorityLabels: labelMap(add.priority) }),
    ...((add.kind === 'github' || add.kind === 'gitlab') && !add.releaseNotes && { releaseNotes: false }),
    ...(add.kind === 'github' && add.npmRegistryEndpoint.trim() && {
      npmRegistry: {
        endpoint: add.npmRegistryEndpoint.trim(),
        ...(add.npmRegistryTokenEnv.trim() && { tokenEnv: add.npmRegistryTokenEnv.trim() }),
        ...(add.npmRegistryRequestsPerDay.trim() && { requestsPerDay: Number(add.npmRegistryRequestsPerDay) }),
      },
    }),
  };
  const chooseResources = async () => {
    const request = ++resourceRequest.current;
    setResourcesLoading(true);
    setSrcMsg(null);
    try {
      const catalog = await loadAdapters();
      if (request !== resourceRequest.current) return;
      const manifest = catalog.find((item) => item.manifest?.kind === add.kind)?.manifest;
      const record = (value: unknown): Record<string, unknown> | undefined => typeof value === 'object' && value !== null && !Array.isArray(value) ? value as Record<string, unknown> : undefined;
      const properties = record(manifest?.configSchema.properties);
      const resources = record(properties?.resources);
      const choices = record(resources?.items)?.enum;
      if (!Array.isArray(choices) || choices.length === 0 || choices.some((choice) => typeof choice !== 'string' || !choice) || new Set(choices).size !== choices.length) throw new Error('Resource choices are unavailable in the adapter catalog.');
      setResourceChoices(choices);
      setResourceSelection([choices[0]]);
    } catch (error) { if (request === resourceRequest.current) fail(setSrcMsg)(error); }
    finally { if (request === resourceRequest.current) setResourcesLoading(false); }
  };
  const enableWatch = async () => {
    const request = ++watchRequest.current;
    setWatchLoading(true); setSrcMsg(null);
    try {
      const catalog = await loadAdapters();
      if (request !== watchRequest.current) return;
      const manifest = catalog.find(item => item.manifest?.kind === add.kind)?.manifest;
      setWatch(watchDraftFromCatalog(manifest?.configSchema.properties && (manifest.configSchema.properties as Record<string, unknown>).watch));
    } catch (error) { if (request === watchRequest.current) fail(setSrcMsg)(error); }
    finally { if (request === watchRequest.current) setWatchLoading(false); }
  };
  const mappingFields = (): Partial<SourceInfo> => {
    if (!nativeName.test(newSource.name)) throw new Error('Source name must start with a letter or number and use only letters, numbers, dots, underscores or hyphens.');
    requireHTTPURL(add.kind === 'declarative' ? add.endpoint.trim() : newSource.repo, add.kind === 'declarative' ? 'Endpoint URL' : 'Instance URL', gitops);
    const fields: Partial<SourceInfo> = {};
    if (selectableResources && resourceSelection !== null) {
      if (resourceSelection.length === 0) throw new Error('Select at least one resource or use default resources.');
      fields.resources = resourceChoices.filter((choice) => resourceSelection.includes(choice));
      if (fields.resources.length !== resourceSelection.length) throw new Error('Select resources from the adapter catalog.');
    }
    if (eventsOnly && (mapping.healthy.trim() || mapping.unhealthy.trim())) throw new Error('Deployment health options require selected deployments.');
    if (add.kind === 'declarative') {
      if (!mapping.itemKind.trim() || !mapping.idField.trim()) throw new Error('Declarative mapping requires an Item kind and ID field.');
      fields.endpoint = add.endpoint.trim();
      fields.itemKind = mapping.itemKind.trim();
      fields.idField = mapping.idField.trim();
      if (mapping.itemsPath.trim()) fields.itemsPath = mapping.itemsPath.trim();
      if (mapping.titleField.trim()) fields.titleField = mapping.titleField.trim();
      if (mapping.statusField.trim()) fields.statusField = mapping.statusField.trim();
    }
    if (eventsOnly && mapping.statusMap.trim()) throw new Error('Status mapping requires selected deployments.');
    const statuses = statusMapping(mapping.statusMap);
    if (statuses !== undefined) fields.statusMap = statuses;
    if (deploymentPolicy) {
      const healthy = healthWords(mapping.healthy, 'Healthy statuses');
      const unhealthy = healthWords(mapping.unhealthy, 'Unhealthy statuses');
      const selectedHelm = add.kind === 'flux' && resourceSelection?.includes('helmreleases');
      const mappedReady = (raw: string) => (statuses && Object.hasOwn(statuses, raw) ? statuses[raw] : statuses ? raw : raw === 'True' ? 'up' : raw === 'False' ? 'down' : 'unknown') || 'open';
      const positive = add.kind === 'argocd' ? 'Healthy' : 'True';
      const inferred = gitops ? [statuses && Object.hasOwn(statuses, positive) ? statuses[positive] : add.kind === 'argocd' || statuses ? positive : 'up'] : [];
      const effectiveHealthy = healthy ?? (selectedHelm ? [mappedReady('True')] : inferred);
      const effectiveUnhealthy = unhealthy ?? (selectedHelm ? [mappedReady('False')] : gitops ? [add.kind === 'argocd' ? 'Degraded' : 'down'] : []);
      if (selectedHelm && (effectiveHealthy.includes(mappedReady('Unknown')) || effectiveUnhealthy.includes(mappedReady('Unknown')) || effectiveHealthy.includes(mappedReady('False')) || effectiveUnhealthy.includes(mappedReady('True')))) throw new Error('HelmRelease health must preserve Unknown and cannot invert Ready.');
      if (effectiveUnhealthy.length > 0 && effectiveHealthy.length === 0) throw new Error('Nonempty Healthy statuses are required to record deploy failures.');
      if (effectiveHealthy.some((word) => effectiveUnhealthy.includes(word))) throw new Error('Healthy and Unhealthy statuses must not overlap.');
      if (add.kind === 'declarative' && effectiveUnhealthy.length > 0 && !fields.statusField) throw new Error('A Status field is required to detect Deployment failures.');
      if (add.kind === 'declarative' && effectiveUnhealthy.length > 0 && add.endpoint.includes('?')) throw new Error('Deployment endpoint URL must not contain a query while recording deploy failures.');
      if (healthy !== undefined) fields.healthy = healthy;
      if (unhealthy !== undefined) fields.unhealthy = unhealthy;
    }
    if (mapping.timeout.trim()) fields.timeout = boundedCount(mapping.timeout, 'Request timeout seconds', 0, Math.floor(Number.MAX_SAFE_INTEGER / 1_000_000_000)) * 1_000_000_000;
    if (mapping.maxBytes.trim()) fields.maxBytes = boundedCount(mapping.maxBytes, 'Response byte limit', 0, Number.MAX_SAFE_INTEGER);
    if (watch && selectableResources) {
      if (!secret.trim()) throw new Error('Watch requires its own token. Enter it in the Token field.');
      const policy: NonNullable<SourceInfo['watch']> = {
        windowSeconds: boundedCount(watch.windowSeconds, 'Watch window seconds', watch.bounds.windowSeconds.min, watch.bounds.windowSeconds.max),
        maxFrames: boundedCount(watch.maxFrames, 'Watch frame limit', watch.bounds.maxFrames.min, watch.bounds.maxFrames.max),
        maxFrameBytes: boundedCount(watch.maxFrameBytes, 'Watch frame byte limit', watch.bounds.maxFrameBytes.min, watch.bounds.maxFrameBytes.max),
      };
      if (fields.timeout && fields.timeout < watch.minTimeout * 1_000_000_000) throw new Error(`Watch request timeout must be at least ${watch.minTimeout} seconds.`);
      if (policy.maxFrameBytes > (fields.maxBytes || watch.bounds.maxFrameBytes.max)) throw new Error('Watch frame byte limit must fit the response byte limit.');
      fields.watch = policy;
    }
    if (mapping.allowedHosts.trim()) {
      const hosts = mapping.allowedHosts.split(',').map((host) => host.trim());
      if (hosts.some((host) => !allowedHost(host))) throw new Error('Allowed hosts must be nonempty host names or IP addresses, without ports, URL paths or controls.');
      if (new Set(hosts).size !== hosts.length) throw new Error('Duplicate allowed host.');
      fields.allowedHosts = hosts;
    }
    return fields;
  };
  const nativeFields = (): Pick<SourceInfo, 'jenkins' | 'woodpecker' | 'scope'> => {
    if (!nativeName.test(newSource.name)) throw new Error('Native CI name must start with a letter or number and use only letters, numbers, dots, underscores or hyphens.');
    requireHTTPURL(newSource.repo, 'Instance URL');
    if (!secret.trim()) throw new Error('Native CI requires its own token. Enter the API token in the Token field.');
    if (native.scope && !ciIdentifier(native.scope)) throw new Error('Scope node ID must not contain whitespace or control characters.');
    const bindings: Record<string, string> = {};
    for (const [index, row] of runners.entries()) {
      if (add.kind === 'woodpecker') positiveID(row.native, `Woodpecker agent ID ${index + 1}`, false);
      else if (!ciIdentifier(row.native)) throw new Error(`Jenkins execution node ${index + 1} must be nonempty without whitespace or control characters.`);
      if (!ciIdentifier(row.runner)) throw new Error(`Runner node ID ${index + 1} must be nonempty without whitespace or control characters.`);
      if (Object.hasOwn(bindings, row.native)) throw new Error(`Duplicate runner binding for ${row.native}.`);
      Object.defineProperty(bindings, row.native, { value: row.runner, enumerable: true, configurable: true, writable: true });
    }
    const scope = native.scope ? { scope: native.scope } : {};
    if (add.kind === 'jenkins') {
      if (native.profile !== 'core' && native.profile !== 'pipeline') throw new Error('Jenkins profile must be core or pipeline.');
      if (!ciIdentifier(native.username) || native.username.includes(':')) throw new Error('Jenkins username must be nonempty without colon, whitespace or control characters.');
      if (!native.job || native.job.trim() !== native.job || /[\u0000-\u001f\u007f-\u009f]/u.test(native.job) || native.job.split('/').some((part) => !part || part === '.' || part === '..')) throw new Error('Exact Jenkins leaf job must have nonempty path segments without dot segments or control characters.');
      if (native.repository && !ciIdentifier(native.repository) || native.scope && !native.repository) throw new Error('Scoped Jenkins requires a valid bound Repository node ID.');
      if (native.branch && (!ciIdentifier(native.branch) || !native.repository)) throw new Error('Branch requires a valid branch name and bound Repository node ID.');
      return { ...scope, jenkins: {
        username: native.username, job: native.job, profile: native.profile,
        ...(native.profile === 'pipeline' && { stageChildLimit: boundedCount(native.stageChildLimit, 'Pipeline stage child limit', 1, 100) }),
        ...(native.repository && { repository: native.repository }), ...(native.branch && { branch: native.branch }),
        ...(native.maxPages && { maxPages: boundedCount(native.maxPages, 'Jenkins history page limit', 0, 10000) }),
        ...(runners.length > 0 && { runners: bindings }),
      } };
    }
    if (native.scope && repositories.length === 0) throw new Error('Scoped Woodpecker requires explicit bound repositories.');
    const ids = new Set<string>(), names = new Set<string>(), nodes = new Set<string>();
    const selected: NonNullable<NonNullable<SourceInfo['woodpecker']>['repositories']> = repositories.map((row, index) => {
      positiveID(row.id, `Woodpecker repository ID ${index + 1}`, true);
      const parts = row.fullName.split('/');
      if (parts.length !== 2 || parts.some((part) => !nativeName.test(part) || part === '.' || part === '..')) throw new Error(`Repository full name ${index + 1} must be an exact owner/name.`);
      if (ids.has(row.id) || names.has(row.fullName) || row.nodeID && nodes.has(row.nodeID)) throw new Error('Duplicate Woodpecker repository ID, full name or graph binding.');
      if (row.nodeID && !ciIdentifier(row.nodeID) || native.scope && !row.nodeID) throw new Error(`Repository node ID ${index + 1} must be valid and is required for scoped Woodpecker.`);
      ids.add(row.id); names.add(row.fullName); if (row.nodeID) nodes.add(row.nodeID);
      return { id: Number(row.id), fullName: row.fullName, ...(row.nodeID && { nodeID: row.nodeID }) };
    });
    return { ...scope, woodpecker: { ...(selected.length > 0 && { repositories: selected }), ...(runners.length > 0 && { runners: bindings }) } };
  };
  const addOne = (e: React.FormEvent) => {
    e.preventDefault();
    if (external && !externalDraft.scope.trim()) {
      fail(setSrcMsg)(new Error('External publishers require an owned scope node ID.'));
      return;
    }
    let submitted = newSource;
    if (nativeCI || mappedSource) {
      try { submitted = { ...newSource, ...(nativeCI ? nativeFields() : mappingFields()) }; }
      catch (error) { fail(setSrcMsg)(error); return; }
    }
    if (!beginWrite()) return;
    const typed = external ? '' : secret;
    setSecret(''); // the token is never kept past its one request, whatever the answer
    setSrcMsg(null);
    const scope = saveScope.current;
    const resourceGeneration = resourceRequest.current;
    const watchGeneration = watchRequest.current;
    addSrc(submitted, typed, token)
      .then((saved) => {
        if (scope !== saveScope.current) return;
        // Any catalog read for a successfully reset form is obsolete, including reads begun after submit.
        // A newer edited draft keeps its own request generation.
        if (addDraft.current === add || resourceRequest.current === resourceGeneration) {
          resourceRequest.current++;
          setResourcesLoading(false);
        }
        srcDone(external ? `Declared ${saved.name}. Its publisher can register within the owned scope.` : `Added ${saved.name}${saved.token ? '; its token is kept in the vault' : ''}. It syncs on the next sync, no restart needed.`,
          (sources) => [...sources.filter((source) => source.name !== saved.name), saved]);
        if (addDraft.current === add || watchRequest.current === watchGeneration) { watchRequest.current++; setWatchLoading(false); }
        setWatch(current => current === watch ? null : current);
        setAdd((current) => current === add && (!external || currentExternalDraft.current === externalDraft) ? blank : current);
        setNative((current) => current === native ? blankCI : current);
        setExternalDraft((current) => current === externalDraft ? blankExternal : current);
        setMapping((current) => current === mapping ? blankMapping : current);
        setResourceSelection((current) => current === resourceSelection ? null : current);
        setRunners((current) => current === runners ? [] : current);
        setRepositories((current) => current === repositories ? [] : current);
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
                const kind = e.target.value;
                setAdd({ ...add, kind, ...(mappedSource || mappedKind(kind) ? { endpoint: '', priority: '' } : {}) });
                setNative(blankCI);
                setExternalDraft(blankExternal);
                if (kind === 'external') setSecret('');
                setMapping(blankMapping);
                setRunners([]);
                setRepositories([]);
                resourceRequest.current++;
                setResourcesLoading(false);
                setResourceSelection(null);
                setResourceChoices([]);
                watchRequest.current++; setWatchLoading(false); setWatch(null);
                setFound(null);
              }}
              {...stylex.props(x.select)}
            >
              {KINDS.map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
          </label>
          {add.kind !== 'declarative' && !external && <label {...stylex.props(s.field)}>
            {nativeCI || gitops ? 'Instance URL' : 'Repository'}
            <input aria-label={nativeCI || gitops ? 'Instance URL' : 'Repository'} value={add.repo} placeholder={nativeCI || gitops ? 'https://service.example/base' : add.kind === 'gitlab' ? 'group, subgroup, or username' : instanceForge ? 'owner/name or owner/*' : 'owner/name or base URL'} onChange={(e) => setAdd({ ...add, repo: e.target.value })} {...stylex.props(x.input)} />
            {gitops && <span {...stylex.props(s.hint)}>API base URL, including any path prefix. No credentials, query or fragment.</span>}
          </label>}
          {instanceForge && (
            <label {...stylex.props(s.field)}>
              Instance URL
              <input type="url" required value={add.endpoint} placeholder="https://forge.example" onChange={(e) => setAdd({ ...add, endpoint: e.target.value })} {...stylex.props(x.input)} />
            </label>
          )}
          {!nativeCI && !mappedSource && !external && <Button disabled={locked || !canListRepos || !owner || (instanceForge && (!add.endpoint.trim() || !secret))} title={lockHint} onClick={listOne}>
            List repositories
          </Button>}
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
          {!instanceForge && !nativeCI && !mappedSource && !external && (
            <label {...stylex.props(s.field)}>
              Endpoint (optional)
              <input value={add.endpoint} onChange={(e) => setAdd({ ...add, endpoint: e.target.value })} {...stylex.props(x.input)} />
            </label>
          )}
          {!nativeCI && !mappedSource && !external && <label {...stylex.props(s.field)}>
            Priority labels (optional)
            <input value={add.priority} placeholder="bug=P1, needs-triage=P3" onChange={(e) => setAdd({ ...add, priority: e.target.value })} {...stylex.props(x.input)} />
            <span {...stylex.props(s.hint)}>This source's labels that mean P0 to P3, for items without a P0-P3 label.</span>
          </label>}
          {external && <>
            <label {...stylex.props(s.field)}>Owned scope node ID<input aria-label="Owned scope node ID" value={externalDraft.scope} onChange={(e) => setExternalDraft({ ...externalDraft, scope: e.target.value })} {...stylex.props(x.input)} /><span {...stylex.props(s.hint)}>Existing workspace, repository or tenant scope for this publisher.</span></label>
            <label {...stylex.props(s.field)}>Version constraint (optional)<input aria-label="Version constraint (optional)" value={externalDraft.version} placeholder="^2" onChange={(e) => setExternalDraft({ ...externalDraft, version: e.target.value })} {...stylex.props(x.input)} /><span {...stylex.props(s.hint)}>A SemVer constraint checked against the publisher's registered version.</span></label>
          </>}
          {add.kind === 'declarative' && <>
            <label {...stylex.props(s.field)}>Endpoint<input value={add.endpoint} placeholder="https://service.example/items" onChange={(e) => setAdd({ ...add, endpoint: e.target.value })} {...stylex.props(x.input)} /></label>
            <label {...stylex.props(s.field)}>Items path (optional)<input aria-label="Items path (optional)" value={mapping.itemsPath} onChange={(e) => setMapping({ ...mapping, itemsPath: e.target.value })} {...stylex.props(x.input)} /><span {...stylex.props(s.hint)}>Dot path to the array, such as payload.items. Empty means the response itself is an array.</span></label>
            <label {...stylex.props(s.field)}>Item kind<input value={mapping.itemKind} placeholder="Issue or Deployment" onChange={(e) => setMapping({ ...mapping, itemKind: e.target.value })} {...stylex.props(x.input)} /></label>
            <label {...stylex.props(s.field)}>ID field<input value={mapping.idField} placeholder="metadata.name" onChange={(e) => setMapping({ ...mapping, idField: e.target.value })} {...stylex.props(x.input)} /></label>
            <label {...stylex.props(s.field)}>Title field (optional)<input value={mapping.titleField} onChange={(e) => setMapping({ ...mapping, titleField: e.target.value })} {...stylex.props(x.input)} /></label>
            <label {...stylex.props(s.field)}>Status field (optional)<input value={mapping.statusField} onChange={(e) => setMapping({ ...mapping, statusField: e.target.value })} {...stylex.props(x.input)} /></label>
          </>}
          {selectableResources && <fieldset {...stylex.props(s.field)}>
            <legend {...stylex.props(s.hint)}>LIST resources</legend>
            {resourceSelection === null ? <>
              <span {...stylex.props(s.hint)}>Default resource selection is unchanged. Choose resources to include other supported observations.</span>
              <Button disabled={locked || resourcesLoading} onClick={() => { void chooseResources(); }}>{resourcesLoading ? 'Loading resource choices' : 'Choose resources'}</Button>
            </> : <>
              {resourceChoices.map((choice) => <label key={choice} {...stylex.props(s.field)}><span><input type="checkbox" checked={resourceSelection.includes(choice)} onChange={(event) => setResourceSelection(event.target.checked ? [...resourceSelection, choice] : resourceSelection.filter((selected) => selected !== choice))} /> {choice}</span></label>)}
              <Button disabled={locked} onClick={() => setResourceSelection(null)}>Use default resources</Button>
              <span {...stylex.props(s.hint)}>Lists complete bounded snapshots. Event observations do not create failures. Watch support is not enabled by this selection.</span>
            </>}
          </fieldset>}
          {selectableResources && <fieldset {...stylex.props(s.field)}>
            <legend {...stylex.props(s.hint)}>Finite resource watch</legend>
            <span {...stylex.props(s.hint)}>Off by default. An enabled run seeds complete lists, then observes a bounded stream. Gaps and incomplete runs retain their previous success clock.</span>
            {watch === null ? <Button disabled={locked || watchLoading} onClick={() => { void enableWatch(); }}>{watchLoading ? 'Loading watch policy' : 'Enable finite watch'}</Button> : <>
              <label {...stylex.props(s.field)}>Watch window seconds<input aria-label="Watch window seconds" inputMode="numeric" value={watch.windowSeconds} onChange={event => setWatch({ ...watch, windowSeconds: event.target.value })} {...stylex.props(x.input)} /></label>
              <label {...stylex.props(s.field)}>Watch frame limit<input aria-label="Watch frame limit" inputMode="numeric" value={watch.maxFrames} onChange={event => setWatch({ ...watch, maxFrames: event.target.value })} {...stylex.props(x.input)} /></label>
              <label {...stylex.props(s.field)}>Watch frame byte limit<input aria-label="Watch frame byte limit" inputMode="numeric" value={watch.maxFrameBytes} onChange={event => setWatch({ ...watch, maxFrameBytes: event.target.value })} {...stylex.props(x.input)} /></label>
              <span {...stylex.props(s.hint)}>Whole integers from the served policy bounds. Watch requires its own token, enough request time and one byte budget shared by seeds and streams.</span>
              <Button disabled={locked} onClick={() => { watchRequest.current++; setWatchLoading(false); setWatch(null); }}>Disable watch</Button>
            </>}
          </fieldset>}
          {mappedSource && <>
            {!eventsOnly && <label {...stylex.props(s.field)}>Status mapping (optional)<textarea aria-label="Status mapping (optional)" value={mapping.statusMap} placeholder="True=up, False=down" onChange={(e) => setMapping({ ...mapping, statusMap: e.target.value })} {...stylex.props(x.input)} /><span {...stylex.props(s.hint)}>Raw=mapped entries separated by commas or newlines. Empty keeps the adapter mapping.</span></label>}
            {deploymentPolicy && <>
              <label {...stylex.props(s.field)}>Healthy statuses (optional)<input aria-label="Healthy statuses (optional)" value={mapping.healthy} placeholder='["green"]' onChange={(e) => setMapping({ ...mapping, healthy: e.target.value })} {...stylex.props(x.input)} /><span {...stylex.props(s.hint)}>JSON list of mapped healthy words. Empty keeps the preset positive status; generic Deployment failure detection needs an explicit list.</span></label>
              <label {...stylex.props(s.field)}>Unhealthy statuses (optional)<input aria-label="Unhealthy statuses (optional)" value={mapping.unhealthy} placeholder='["red"]' onChange={(e) => setMapping({ ...mapping, unhealthy: e.target.value })} {...stylex.props(x.input)} /><span {...stylex.props(s.hint)}>JSON list of mapped failure words. Empty keeps the preset default. Enter [] to disable recording deploy failures. Positive and negative words must be distinct.</span></label>
            </>}
            <label {...stylex.props(s.field)}>Request timeout seconds (optional)<input aria-label="Request timeout seconds (optional)" inputMode="numeric" value={mapping.timeout} onChange={(e) => setMapping({ ...mapping, timeout: e.target.value })} {...stylex.props(x.input)} /><span {...stylex.props(s.hint)}>Whole seconds; empty or 0 uses the configured request timeout.</span></label>
            <label {...stylex.props(s.field)}>Response byte limit (optional)<input aria-label="Response byte limit (optional)" inputMode="numeric" value={mapping.maxBytes} onChange={(e) => setMapping({ ...mapping, maxBytes: e.target.value })} {...stylex.props(x.input)} /><span {...stylex.props(s.hint)}>{add.kind === 'kubernetes' || add.kind === 'flux' ? 'Maximum bytes per response and across all selected paged lists; empty or 0 keeps the 16 MiB default.' : 'Maximum bytes per response; empty or 0 keeps the 16 MiB default.'}</span></label>
            <label {...stylex.props(s.field)}>Allowed hosts (optional)<input aria-label="Allowed hosts (optional)" value={mapping.allowedHosts} onChange={(e) => setMapping({ ...mapping, allowedHosts: e.target.value })} {...stylex.props(x.input)} /><span {...stylex.props(s.hint)}>Comma-separated host names or IP addresses, without ports or URLs. Empty allows only the endpoint host; redirects are refused.</span></label>
          </>}
          {nativeCI && <>
            <label {...stylex.props(s.field)}>
              Scope node ID (optional)
              <input value={native.scope} onChange={(e) => setNative({ ...native, scope: e.target.value })} {...stylex.props(x.input)} />
              <span {...stylex.props(s.hint)}>Existing workspace, repository or tenant scope. Scoped CI requires bound Repository nodes within it.</span>
            </label>
            {add.kind === 'jenkins' && <>
              <label {...stylex.props(s.field)}>Jenkins username<input value={native.username} onChange={(e) => setNative({ ...native, username: e.target.value })} {...stylex.props(x.input)} /></label>
              <label {...stylex.props(s.field)}>Exact Jenkins leaf job<input value={native.job} placeholder="folder/build" onChange={(e) => setNative({ ...native, job: e.target.value })} {...stylex.props(x.input)} /></label>
              <label {...stylex.props(s.field)}>Jenkins profile<select value={native.profile} onChange={(e) => setNative({ ...native, profile: e.target.value })} {...stylex.props(x.select)}><option value="core">core</option><option value="pipeline">pipeline</option></select></label>
              {native.profile === 'pipeline' && <label {...stylex.props(s.field)}>Pipeline stage child limit<input inputMode="numeric" value={native.stageChildLimit} onChange={(e) => setNative({ ...native, stageChildLimit: e.target.value })} {...stylex.props(x.input)} /><span {...stylex.props(s.hint)}>Required verified limit from 1 to 100.</span></label>}
              <label {...stylex.props(s.field)}>Bound Repository node ID (optional)<input value={native.repository} onChange={(e) => setNative({ ...native, repository: e.target.value })} {...stylex.props(x.input)} /></label>
              <label {...stylex.props(s.field)}>Branch (optional)<input value={native.branch} onChange={(e) => setNative({ ...native, branch: e.target.value })} {...stylex.props(x.input)} /><span {...stylex.props(s.hint)}>Requires a bound Repository. Its default branch is read from the forge.</span></label>
              <label {...stylex.props(s.field)}>Jenkins history page limit (optional)<input inputMode="numeric" value={native.maxPages} onChange={(e) => setNative({ ...native, maxPages: e.target.value })} {...stylex.props(x.input)} /><span {...stylex.props(s.hint)}>0 uses the default; maximum 10000.</span></label>
            </>}
            {add.kind === 'woodpecker' && <fieldset {...stylex.props(s.form, s.group)}>
              <legend {...stylex.props(s.hint)}>Repository selection (optional when unscoped; empty selects visible repositories)</legend>
              {repositories.map((row, index) => <fieldset key={row.key} {...stylex.props(s.form, s.group)}>
                <legend {...stylex.props(s.hint)}>Repository binding {index + 1}</legend>
                <label {...stylex.props(s.field)}>Woodpecker repository ID {index + 1}<input inputMode="numeric" value={row.id} onChange={(e) => setRepositories(repositories.map((r) => r.key === row.key ? { ...r, id: e.target.value } : r))} {...stylex.props(x.input)} /></label>
                <label {...stylex.props(s.field)}>Repository full name {index + 1}<input placeholder="owner/name" value={row.fullName} onChange={(e) => setRepositories(repositories.map((r) => r.key === row.key ? { ...r, fullName: e.target.value } : r))} {...stylex.props(x.input)} /></label>
                <label {...stylex.props(s.field)}>Repository node ID {index + 1} (optional)<input value={row.nodeID} onChange={(e) => setRepositories(repositories.map((r) => r.key === row.key ? { ...r, nodeID: e.target.value } : r))} {...stylex.props(x.input)} /></label>
                <Button aria-label={`Remove repository binding ${index + 1}`} onClick={() => setRepositories(repositories.filter((r) => r.key !== row.key))}>Remove binding</Button>
              </fieldset>)}
              <Button onClick={() => setRepositories([...repositories, { key: ++rowKey.current, id: '', fullName: '', nodeID: '' }])}>Add repository binding</Button>
            </fieldset>}
            <fieldset {...stylex.props(s.form, s.group)}>
              <legend {...stylex.props(s.hint)}>Runner bindings (optional; existing Runner nodes only)</legend>
              {runners.map((row, index) => <fieldset key={row.key} {...stylex.props(s.form, s.group)}>
                <legend {...stylex.props(s.hint)}>Runner binding {index + 1}</legend>
                <label {...stylex.props(s.field)}>{add.kind === 'jenkins' ? 'Jenkins execution node' : 'Woodpecker agent ID'} {index + 1}<input inputMode={add.kind === 'woodpecker' ? 'numeric' : undefined} value={row.native} onChange={(e) => setRunners(runners.map((r) => r.key === row.key ? { ...r, native: e.target.value } : r))} {...stylex.props(x.input)} /></label>
                <label {...stylex.props(s.field)}>Runner node ID {index + 1}<input value={row.runner} onChange={(e) => setRunners(runners.map((r) => r.key === row.key ? { ...r, runner: e.target.value } : r))} {...stylex.props(x.input)} /></label>
                <Button aria-label={`Remove runner binding ${index + 1}`} onClick={() => setRunners(runners.filter((r) => r.key !== row.key))}>Remove binding</Button>
              </fieldset>)}
              <Button onClick={() => setRunners([...runners, { key: ++rowKey.current, native: '', runner: '' }])}>Add runner binding</Button>
            </fieldset>
          </>}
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
          {!external && <label {...stylex.props(s.field)}>
            Token {nativeCI ? '(required)' : '(optional)'}
            <input type="password" autoComplete="off" value={secret} onChange={(e) => setSecret(e.target.value)} {...stylex.props(x.input)} />
            <span {...stylex.props(s.hint)}>Kept in the vault, never shown again. {nativeCI ? 'Native CI requires its own API token.' : mappedSource ? 'Empty makes anonymous requests; enter a token for a protected API.' : instanceForge ? 'Empty syncs public repositories anonymously; listing requires a token.' : 'Empty uses the shared forge token.'}</span>
          </label>}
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
