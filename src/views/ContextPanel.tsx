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
  props: { display: 'grid', gridTemplateColumns: 'max-content 1fr', columnGap: space.s3, rowGap: space.s1, margin: 0 },
  dt: { color: color.muted, fontFamily: font.mono },
  dd: { margin: 0 },
  code: { fontFamily: font.mono, fontSize: text.bodySmSize, display: 'block', paddingBlock: space.s1 },
  copy: {
    marginTop: space.s3,
    fontFamily: font.sans,
    fontSize: text.bodySmSize,
    paddingBlock: space.s1,
    paddingInline: space.s3,
    borderWidth: '1px',
    borderStyle: 'solid',
    borderColor: color.line,
    borderRadius: '6px',
    backgroundColor: 'transparent',
    color: color.fg,
    cursor: 'pointer',
  },
});

// Knowledge kinds a worker should read before starting: listed as the gather checklist.
const KNOWLEDGE = new Set(['ADR', 'Research', 'Plan', 'Spec']);

// nextStep is the one-line instruction the packet leads with (DESIGN.md section 5, "Next steps").
function nextStep(ctx: Context): string {
  const n = ctx.blockers.length;
  if (n > 0) return `Resolve ${n} blocker${n === 1 ? '' : 's'} first, starting with ${ctx.blockers[0].title}.`;
  const u = ctx.item.unblocks;
  return u > 0 ? `Ready to start; finishing it unblocks ${u}.` : 'Ready to start.';
}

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
          <dl {...stylex.props(styles.props)} aria-label="Item fields">
            {(['id', 'kind', 'title', 'status', 'blockedBy', 'unblocks'] as const).map((f) => (
              <div key={f} style={{ display: 'contents' }}>
                <dt {...stylex.props(styles.dt)}>{f}</dt>
                <dd {...stylex.props(styles.dd)}>{String(ctx.item[f])}</dd>
              </div>
            ))}
          </dl>
          <div {...stylex.props(styles.h)}>Next steps</div>
          <div>{nextStep(ctx)}</div>
          <div {...stylex.props(styles.h)}>Blocked by ({ctx.blockers.length})</div>
          {ctx.blockers.length === 0 && <div {...stylex.props(styles.muted)}>nothing - ready to start</div>}
          {ctx.blockers.map((b) => (
            <div key={b.id} {...stylex.props(styles.row)}>
              {b.kind}: {b.title} <span {...stylex.props(styles.muted)}>({b.status})</span>
            </div>
          ))}
          <div {...stylex.props(styles.h)}>Gather</div>
          <div data-gather>
            {ctx.related.filter((r) => KNOWLEDGE.has(r.item.kind)).length === 0 && (
              <div {...stylex.props(styles.muted)}>no linked ADRs, research, plans or specs</div>
            )}
            {ctx.related
              .filter((r) => KNOWLEDGE.has(r.item.kind))
              .map((r) => (
                <div key={'g' + r.item.id} {...stylex.props(styles.row)}>
                  <span>
                    {r.item.kind}: {r.item.title}
                  </span>{' '}
                  <span {...stylex.props(styles.muted)}>in graph</span>
                </div>
              ))}
          </div>
          <div {...stylex.props(styles.h)}>Related ({ctx.related.length})</div>
          {ctx.related.map((r) => (
            <div key={r.rel + r.item.id} {...stylex.props(styles.row)}>
              <span {...stylex.props(styles.muted)}>{r.rel}</span> {r.item.kind}: {r.item.title}
            </div>
          ))}
          <div {...stylex.props(styles.h)}>MCP, API and CLI</div>
          <code {...stylex.props(styles.code)}>{`context ${JSON.stringify({ id: ctx.item.id })}`}</code>
          <code {...stylex.props(styles.code)}>{`GET /api/context/${encodeURIComponent(ctx.item.id)}`}</code>
          <code {...stylex.props(styles.code)}>{`rice-observe context ${ctx.item.id}`}</code>
          <button
            {...stylex.props(styles.copy)}
            onClick={() => void navigator.clipboard?.writeText(JSON.stringify(ctx.item, ['id', 'kind', 'title', 'status', 'blockedBy', 'unblocks']))}
          >
            Copy packet JSON
          </button>
        </>
      )}
    </div>
  );
}
