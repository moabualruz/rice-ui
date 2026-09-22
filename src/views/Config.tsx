import * as stylex from '@stylexjs/stylex';
import { useEffect, useState } from 'react';

import { color, space, font, text } from '../tokens/tokens.stylex';
import { getConfig, type Settings } from '../lib/api';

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
});

// Config shows the running configuration (no secret values). Read-only; a guarded write path is a
// later slice. load is injectable so the component is tested without a real network call.
export function Config({ load = getConfig }: { load?: () => Promise<Settings> }) {
  const [cfg, setCfg] = useState<Settings | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    load()
      .then(setCfg)
      .catch((e) => setError(String(e)));
  }, [load]);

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
    <dl {...stylex.props(styles.root)}>
      {rows.map(([k, v]) => (
        <div key={k} {...stylex.props(styles.row)}>
          <dt {...stylex.props(styles.key)}>{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  );
}
