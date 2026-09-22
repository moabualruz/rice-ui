import * as stylex from '@stylexjs/stylex';
import { useEffect, useState } from 'react';

import { color, space, font, text } from '../tokens/tokens.stylex';
import { getConfig, getDeps, type DepStatus, type Settings } from '../lib/api';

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
});

// Config shows the running configuration (no secret values). Read-only; a guarded write path is a
// later slice. load is injectable so the component is tested without a real network call.
export function Config({
  load = getConfig,
  loadDeps = getDeps,
}: {
  load?: () => Promise<Settings>;
  loadDeps?: () => Promise<DepStatus[]>;
}) {
  const [cfg, setCfg] = useState<Settings | null>(null);
  const [deps, setDeps] = useState<DepStatus[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    load()
      .then(setCfg)
      .catch((e) => setError(String(e)));
    loadDeps()
      .then(setDeps)
      .catch(() => setDeps([])); // the capability report is supplementary; config still renders
  }, [load, loadDeps]);

  if (error) return <p role="alert">{error}</p>;
  if (!cfg) return <p>Loading configuration...</p>;

  const rows: [string, string][] = [
    ['Mode', cfg.mode],
    ['Isolation', cfg.isolation],
    ['Address', cfg.addr],
    ['Store', cfg.storePath],
    ['Sources', cfg.sources.map((s) => `${s.name} (${s.kind}: ${s.repo})`).join(', ') || 'none'],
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
      {deps.length > 0 && (
        <>
          <h3 {...stylex.props(styles.h)}>Capabilities</h3>
          <dl aria-label="Capabilities">
            {deps.map((d) => (
              <div key={d.capability} {...stylex.props(styles.row)}>
                <dt {...stylex.props(styles.key)}>{d.capability}</dt>
                <dd>{`${d.chosen || 'disabled'} (${d.mode})`}</dd>
              </div>
            ))}
          </dl>
        </>
      )}
    </div>
  );
}
