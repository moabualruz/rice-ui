import * as stylex from '@stylexjs/stylex';
import { useState } from 'react';

import { t } from '../tokens/tokens.stylex';
import { getConfig, getContext, getKind, listOp, saveView, type Item, type ListOp, type SavedView } from '../lib/api';
import { Button, x } from '../ui/kit';

// Saved views are config (`views:`, research 22; a board is a saved View, ADR-0006): each runs one list
// op, optionally pinned to a scope and kind, and opens with its status filter preset. The rail lists
// them under Views after the built-ins; SaveView saves the open list as one.
const styles = stylex.create({
  root: { marginTop: t.sp8, color: t.fg2, borderTopWidth: '1px', borderTopStyle: 'solid', borderTopColor: t.border, paddingTop: t.sp5 },
  summary: { cursor: 'pointer' },
  form: { display: 'flex', gap: t.sp4, alignItems: 'center', flexWrap: 'wrap', marginTop: t.sp5 },
  label: { display: 'flex', alignItems: 'center', gap: t.sp4, fontSize: t.fs1 },
  msg: { margin: 0, fontSize: t.fs1, color: t.success },
  bad: { color: t.danger },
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

// Mirrored tracker boards are View nodes part-of their Project (ADR-0006): the rail lists the caller's
// visible ones (the order op is read-scoped) after the config views, and each opens its project's
// issues. The project is read from the board's context packet when it opens (one request), not for
// every board at startup. A board with no readable project opens empty, never on every issue.
// Live-event reconciliation reruns this loader, so remotely synced boards appear without a page
// reload. Exact board invalidation remains part of issue 80; events currently use the shared refresh.
export const loadBoards = () => getKind('View');

export function boardNav(b: Item) {
  return {
    id: `board:${b.id}`,
    label: b.title,
    group: 'Views',
    board: true,
    load: async (): Promise<Item[]> => {
      const project = (await getContext(b.id)).related.find((r) => r.rel === 'part-of' && r.dir === 'out')?.item.id;
      return project ? getKind('Issue', project) : [];
    },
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

// SaveView saves the open list (op, kind, scope, status filter) as a new view through POST /api/views
// as the signed-in user: a saved view is not configuration, so it takes no admin key. The server adds
// it to the file (an existing id is refused), so views this page never saw survive; the saved view
// applies to the rail at once, and the server lists it from then on (a reload keeps it).
export function SaveView({
  base,
  scope,
  filter,
  onSaved,
  save = saveView,
}: {
  base: { op: string; kind?: string };
  scope: string;
  filter: string | null;
  onSaved: (v: SavedView) => void;
  save?: (v: SavedView) => Promise<unknown>;
}) {
  const [title, setTitle] = useState('');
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
    save(v)
      .then(() => {
        onSaved(v);
        setMsg({ ok: true, text: 'Saved; listed under Views.' });
      })
      .catch((err) => setMsg({ ok: false, text: String(err) }));
  };

  return (
    <details {...stylex.props(styles.root)}>
      <summary {...stylex.props(x.caps, styles.summary)}>Save as view</summary>
      <form aria-label="Save view" onSubmit={submit} {...stylex.props(styles.form)}>
        <label {...stylex.props(styles.label)}>
          View name
          <input {...stylex.props(x.input)} value={title} onChange={(e) => setTitle(e.target.value)} />
        </label>
        <Button type="submit" variant="primary" disabled={!slug(title)}>
          Save view
        </Button>
        {msg && (
          <p role={msg.ok ? 'status' : 'alert'} {...stylex.props(styles.msg, !msg.ok && styles.bad)}>
            {msg.text.replace(/^Error: /, '')}
          </p>
        )}
      </form>
    </details>
  );
}
