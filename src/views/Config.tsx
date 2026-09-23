import * as stylex from '@stylexjs/stylex';
import { useEffect, useState } from 'react';

import { color, space, font, text, radius } from '../tokens/tokens.stylex';
import { getConfig, getDeps, putConfig, type DepStatus, type Settings } from '../lib/api';

const styles = stylex.create({
  root: { fontFamily: font.sans, fontSize: text.bodySmSize, color: color.fg },
  row: {
    display: 'flex',
    gap: space.s3,
    paddingBlock: space.s2,
    borderBottomWidth: '1px',
    borderBottomStyle: 'solid',
    borderBottomColor: color.line,
  },
  key: { fontWeight: text.weightMedium, minWidth: '8rem' },
  h: { fontSize: text.bodySize, fontWeight: text.weightSemibold, marginTop: space.s6, marginBottom: space.s2 },
  input: {
    fontFamily: font.sans,
    fontSize: text.bodySmSize,
    paddingBlock: space.s1,
    paddingInline: space.s2,
    borderWidth: '1px',
    borderStyle: 'solid',
    borderColor: color.line,
    borderRadius: radius.sm,
    backgroundColor: color.bg,
    color: color.fg,
  },
});

const EDITABLE = [
  ['mode', 'Mode'],
  ['isolation', 'Isolation'],
  ['addr', 'Address'],
  ['storePath', 'Store'],
] as const;

// Config shows the running configuration (no secret values) and an edit form that saves the edited keys
// through PUT /api/config, guarded by the admin key (RICE_ADMIN_TOKEN, never the ingest token); saved
// values apply on the next restart. The key lives in component state only, never in storage. load and
// save are injectable so tests make no network calls.
export function Config({
  load = getConfig,
  loadDeps = getDeps,
  save = putConfig,
}: {
  load?: () => Promise<Settings>;
  loadDeps?: () => Promise<DepStatus[]>;
  save?: (patch: Partial<Settings>, token: string) => Promise<unknown>;
}) {
  const [cfg, setCfg] = useState<Settings | null>(null);
  const [draft, setDraft] = useState<Settings | null>(null);
  const [token, setToken] = useState('');
  const [saveMsg, setSaveMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [deps, setDeps] = useState<DepStatus[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    load()
      .then((c) => {
        setCfg(c);
        setDraft(c);
      })
      .catch((e) => setError(String(e)));
    loadDeps()
      .then(setDeps)
      .catch(() => setDeps([])); // the capability report is supplementary; config still renders
  }, [load, loadDeps]);

  if (error) return <p role="alert">{error}</p>;
  if (!cfg || !draft) return <p>Loading configuration...</p>;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setSaveMsg(null);
    // Send only what was edited: PUT patches the file, and echoing the served (possibly env-overridden)
    // values back would write them into it.
    const patch = Object.fromEntries(EDITABLE.filter(([k]) => draft[k] !== cfg[k]).map(([k]) => [k, draft[k]]));
    save(patch, token)
      .then(() => setSaveMsg({ ok: true, text: 'Saved; applies on the next restart.' }))
      .catch((err) => setSaveMsg({ ok: false, text: String(err) }));
  };

  const rows: [string, string][] = [
    ['Mode', cfg.mode],
    ['Isolation', cfg.isolation],
    ['Address', cfg.addr],
    ['Store', cfg.storePath],
    ['Sources', (cfg.sources ?? []).map((s) => `${s.name} (${s.kind}: ${s.repo || s.endpoint || ''})`).join(', ') || 'none'],
  ];

  return (
    <div {...stylex.props(styles.root)}>
      <dl>
        {rows.map(([k, v]) => (
          <div key={k} {...stylex.props(styles.row)}>
            <dt {...stylex.props(styles.key)}>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      <h3 {...stylex.props(styles.h)}>Edit</h3>
      <form aria-label="Edit configuration" onSubmit={submit}>
        {EDITABLE.map(([k, label]) => (
          <label key={k} {...stylex.props(styles.row)}>
            <span {...stylex.props(styles.key)}>{label}</span>
            <input {...stylex.props(styles.input)} value={draft[k]} onChange={(e) => setDraft({ ...draft, [k]: e.target.value })} />
          </label>
        ))}
        <label {...stylex.props(styles.row)}>
          <span {...stylex.props(styles.key)}>Admin key</span>
          <input
            type="password"
            autoComplete="off"
            {...stylex.props(styles.input)}
            value={token}
            onChange={(e) => setToken(e.target.value)}
          />
        </label>
        <button type="submit" {...stylex.props(styles.input)} disabled={!token}>
          Save
        </button>
        {saveMsg && <p role={saveMsg.ok ? 'status' : 'alert'}>{saveMsg.text}</p>}
      </form>
      {deps.length > 0 && (
        <>
          <h3 {...stylex.props(styles.h)}>Capabilities</h3>
          <dl aria-label="Capabilities">
            {deps.map((d) => (
              <div key={d.capability} {...stylex.props(styles.row)}>
                <dt {...stylex.props(styles.key)}>{d.capability}</dt>
                <dd>{`${d.chosen || 'unavailable'} (${d.mode}): ${d.reason}`}</dd>
              </div>
            ))}
          </dl>
        </>
      )}
    </div>
  );
}
