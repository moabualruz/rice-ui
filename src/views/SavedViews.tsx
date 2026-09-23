import * as stylex from '@stylexjs/stylex';
import { useState } from 'react';

import { color, space, font, text, radius } from '../tokens/tokens.stylex';
import { getConfig, getKind, listOp, putConfig, type Item, type ListOp, type SavedView, type Settings } from '../lib/api';

// Saved views are config (`views:`, research 22; a board is a saved View, ADR-0006): each runs one list
// op, optionally pinned to a scope and kind, and opens with its status filter preset. The rail lists
// them under Views after the built-ins; SaveView saves the open list as one.
const styles = stylex.create({
  root: { marginTop: space.s6, fontFamily: font.sans, fontSize: text.bodySmSize, color: color.muted },
  form: { display: 'flex', gap: space.s2, alignItems: 'center', flexWrap: 'wrap', marginTop: space.s2 },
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

export const loadViews = async (): Promise<SavedView[]> => (await getConfig()).views ?? [];

// viewNav turns a saved view into a rail entry: its loader reruns the op (a pinned scope wins over the
// rail's), and filter is the status word ItemView opens with.
export function viewNav(v: SavedView) {
  return {
    id: `view:${v.id}`,
    label: v.title,
    group: 'Views',
    filter: v.status || undefined,
    view: v,
    load: (scope: string): Promise<Item[]> =>
      // config.Validate admits only ViewOps, so every op but order is a list op.
      v.op === 'order' ? getKind(v.kind ?? '', v.scope || scope) : listOp(v.op as ListOp, v.scope || scope),
  };
}

// baseOf maps a list screen onto the op a saved view reruns: op screens by id, entity and fleet
// screens (whose id is the kind) through order, and a saved view through its own op.
const LIST_OPS = ['frontier', 'releases', 'failures', 'incidents', 'adapters'];
export function baseOf(navId: string, view?: SavedView): { op: string; kind?: string } {
  if (view) return { op: view.op, kind: view.kind };
  return LIST_OPS.includes(navId) ? { op: navId } : { op: 'order', kind: navId };
}

const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

// SaveView saves the open list (op, kind, scope, status filter) as a view through the bearer-guarded
// PUT /api/config, sending only the new view: the server upserts it by id into the file, so views this
// page never saw survive. The token lives in component state only; the saved view applies to the rail
// at once and to the server on restart.
export function SaveView({
  base,
  scope,
  filter,
  onSaved,
  save = putConfig,
}: {
  base: { op: string; kind?: string };
  scope: string;
  filter: string | null;
  onSaved: (v: SavedView) => void;
  save?: (patch: Partial<Settings>, token: string) => Promise<unknown>;
}) {
  const [title, setTitle] = useState('');
  const [token, setToken] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const v: SavedView = {
      id: slug(title),
      title: title.trim(),
      op: base.op,
      ...(base.kind && { kind: base.kind }),
      ...(scope && { scope }),
      ...(filter && { status: filter }),
    };
    save({ views: [v] }, token)
      .then(() => {
        onSaved(v);
        setMsg({ ok: true, text: 'Saved; listed under Views.' });
      })
      .catch((err) => setMsg({ ok: false, text: String(err) }));
  };

  return (
    <details {...stylex.props(styles.root)}>
      <summary>Save as view</summary>
      <form aria-label="Save view" onSubmit={submit} {...stylex.props(styles.form)}>
        <label>
          View name{' '}
          <input {...stylex.props(styles.input)} value={title} onChange={(e) => setTitle(e.target.value)} />
        </label>
        <label>
          Token{' '}
          <input
            type="password"
            autoComplete="off"
            {...stylex.props(styles.input)}
            value={token}
            onChange={(e) => setToken(e.target.value)}
          />
        </label>
        <button type="submit" {...stylex.props(styles.input)} disabled={!token || !slug(title)}>
          Save view
        </button>
        {msg && <p role={msg.ok ? 'status' : 'alert'}>{msg.text}</p>}
      </form>
    </details>
  );
}
