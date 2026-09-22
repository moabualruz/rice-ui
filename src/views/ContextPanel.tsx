import * as stylex from '@stylexjs/stylex';
import { useEffect, useState } from 'react';

import { color, space, font, text } from '../tokens/tokens.stylex';
import { getContext, type Context } from '../lib/api';

const styles = stylex.create({
  root: { fontFamily: font.sans, fontSize: text.bodySmSize, color: color.fg },
  back: {
    fontSize: text.bodySmSize,
    color: color.accent,
    background: 'none',
    borderWidth: 0,
    cursor: 'pointer',
    paddingInline: 0,
    marginBottom: space.s3,
  },
  h: { fontWeight: text.weightSemibold, marginBlock: space.s3 },
  item: { fontWeight: text.weightMedium },
  muted: { color: color.muted },
  row: { paddingBlock: space.s1, borderBottomWidth: '1px', borderBottomStyle: 'solid', borderBottomColor: color.line },
});

// ContextPanel shows one node's task packet: the item, everything that blocks it (transitively), and
// its linked neighbours by relation. load is injectable for tests.
export function ContextPanel({
  id,
  onBack,
  load = getContext,
}: {
  id: string;
  onBack: () => void;
  load?: (id: string) => Promise<Context>;
}) {
  const [ctx, setCtx] = useState<Context | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setCtx(null);
    setError(null);
    load(id)
      .then(setCtx)
      .catch((e) => setError(String(e)));
  }, [id, load]);

  return (
    <div {...stylex.props(styles.root)}>
      <button {...stylex.props(styles.back)} onClick={onBack}>
        &larr; back
      </button>
      {error && <p role="alert">{error}</p>}
      {!error && !ctx && <p {...stylex.props(styles.muted)}>Loading...</p>}
      {ctx && (
        <>
          <div {...stylex.props(styles.item)}>
            {ctx.item.kind}: {ctx.item.title} <span {...stylex.props(styles.muted)}>({ctx.item.status})</span>
          </div>
          <div {...stylex.props(styles.h)}>Blocked by ({ctx.blockers.length})</div>
          {ctx.blockers.length === 0 && <div {...stylex.props(styles.muted)}>nothing - ready to start</div>}
          {ctx.blockers.map((b) => (
            <div key={b.id} {...stylex.props(styles.row)}>
              {b.kind}: {b.title} <span {...stylex.props(styles.muted)}>({b.status})</span>
            </div>
          ))}
          <div {...stylex.props(styles.h)}>Related ({ctx.related.length})</div>
          {ctx.related.map((r) => (
            <div key={r.rel + r.item.id} {...stylex.props(styles.row)}>
              <span {...stylex.props(styles.muted)}>{r.rel}</span> {r.item.kind}: {r.item.title}
            </div>
          ))}
        </>
      )}
    </div>
  );
}
