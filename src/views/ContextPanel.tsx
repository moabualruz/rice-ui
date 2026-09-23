import * as stylex from '@stylexjs/stylex';
import { useState } from 'react';

import { color, space, font, text, radius } from '../tokens/tokens.stylex';
import { getContext, getEvents, getKind, isDone, mutate, type ChangeEvent, type Context, type Item, type Mutation, type Relation } from '../lib/api';
import { useLoad } from '../lib/useLoad';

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
  actions: { display: 'grid', gridTemplateColumns: 'max-content 1fr', columnGap: space.s3, rowGap: space.s2, alignItems: 'center' },
  pair: { display: 'flex', gap: space.s2, alignItems: 'center' },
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
    minWidth: 0,
  },
});

// Knowledge kinds a worker should read before starting: listed as the gather checklist.
const KNOWLEDGE = new Set(['ADR', 'Research', 'Plan', 'Spec']);

// nextStep is the one-line instruction the packet leads with (DESIGN.md section 5, "Next steps").
// Blockers are transitive and include done ones (history); only unfinished ones are a next step.
function nextStep(ctx: Context): string {
  const open = ctx.blockers.filter((b) => !isDone(b.status));
  const n = open.length;
  if (n > 0) return `Resolve ${n} blocker${n === 1 ? '' : 's'} first, starting with ${open[0].title}.`;
  const u = ctx.item.unblocks;
  return u > 0 ? `Ready to start; finishing it unblocks ${u}.` : 'Ready to start.';
}

const STATUSES = ['open', 'in-progress', 'in-review', 'blocked', 'done', 'closed'];
const PRIORITIES = ['P0', 'P1', 'P2', 'P3'];
// The relations the panel offers: a subset of the vocabulary mutate writes, typed by the contract so an
// invented relation fails the type check (docs/design/od/unified/DESIGN.md section 4).
const RELATIONS: Relation[] = ['blocks', 'depends-on', 'implements', 'decides', 'supersedes', 'documents', 'references', 'part-of', 'targets', 'runs-on', 'owns', 'authored-by', 'assigned-to', 'mirrors'];

// nodeHistory is the node's own change log (who changed what on it), newest first.
const nodeHistory = (id: string) => getEvents(20, { node: id });

// assignable lists who an item can be assigned-to: every Person and Team.
const assignable = async () => (await Promise.all([getKind('Person'), getKind('Team')])).flat();

// ContextPanel shows one node's task packet: the item, everything that blocks it (transitively), and
// its linked neighbours by relation, plus write actions (each one atomic mutate batch) and the node's
// change history. load, write, history and people are injectable for tests.
export function ContextPanel({
  id,
  onBack,
  load = getContext,
  write = mutate,
  history = nodeHistory,
  people = assignable,
}: {
  id: string;
  onBack: () => void;
  load?: (id: string) => Promise<Context>;
  write?: (m: Mutation[]) => Promise<unknown>;
  history?: (id: string) => Promise<ChangeEvent[]>;
  people?: () => Promise<Item[]>;
}) {
  const [rev, setRev] = useState(0);
  const [actErr, setActErr] = useState<string | null>(null);
  const [assignee, setAssignee] = useState('');
  // Status and priority are drafts committed by an explicit Apply: a select fires change on every
  // keyboard step, which must not write a mutation per arrow press.
  const [status, setStatus] = useState<string | null>(null);
  const [priority, setPriority] = useState<string | null>(null);
  const [rel, setRel] = useState<Relation>(RELATIONS[0]);
  const [target, setTarget] = useState('');

  // keep: after a write the packet stays on screen while it reloads (no Loading flash per action); the
  // shell remounts the panel per id, so a kept packet is always this item's.
  const { data: ctx, error } = useLoad(() => load(id), [id, load, rev], true);
  const { data: known, error: peopleErr } = useLoad(people, [people]);

  // History is secondary: a failed load leaves it empty and the packet still renders.
  const events = useLoad(() => history(id).catch((): ChangeEvent[] => []), [id, history, rev], true).data ?? [];

  const act = (m: Mutation[]) => {
    setActErr(null);
    write(m)
      .then(() => {
        setStatus(null);
        setPriority(null);
        setRev((r) => r + 1);
      })
      .catch((e) => setActErr(String(e)));
  };
  // Knowledge linked either way (a Plan that documents it, an ADR it depends on), each node once.
  const gather = ctx
    ? ctx.related.filter((r, i, all) => KNOWLEDGE.has(r.item.kind) && all.findIndex((o) => o.item.id === r.item.id) === i)
    : [];
  // The typed assignee resolves to an existing Person or Team (by id, by title, or as person/<name>, the
  // authz id convention); only a name matching none creates a Person. Assign waits for the list, so an
  // existing node is never overwritten by an upsert.
  // ponytail: a Person created elsewhere after the list loaded would be overwritten; a create-if-absent
  // mutation op closes that race.
  const typed = assignee.trim();
  const match = known?.find((p) => p.id === typed || p.id === `person/${typed}` || p.title.toLowerCase() === typed.toLowerCase());
  const person = match?.id ?? `person/${typed}`;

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
          <div {...stylex.props(styles.h)}>Actions</div>
          {actErr && <p role="alert">{actErr}</p>}
          {ctx.source && (
            <p {...stylex.props(styles.muted)}>
              Status, priority and assignee are owned by {ctx.source}; edit them there and the next sync brings them in.
            </p>
          )}
          {!ctx.source && peopleErr && <p role="alert">Assign is off: the people list did not load ({peopleErr})</p>}
          <div {...stylex.props(styles.actions)}>
            {/* A mirrored item's own fields belong to its source (ADR-0018): no second editor here. */}
            {!ctx.source && (
              <>
                <label {...stylex.props(styles.dt)} htmlFor="act-status">Status</label>
                <span {...stylex.props(styles.pair)}>
                  <select
                    id="act-status"
                    {...stylex.props(styles.input)}
                    value={status ?? ctx.item.status}
                    onChange={(e) => setStatus(e.target.value)}
                  >
                    {[...new Set([ctx.item.status, ...STATUSES])].map((v) => (
                      <option key={v}>{v}</option>
                    ))}
                  </select>
                  <button
                    {...stylex.props(styles.copy)}
                    aria-label="Apply status"
                    disabled={status === null || status === ctx.item.status}
                    onClick={() => act([{ op: 'set-status', id: ctx.item.id, status: status ?? ctx.item.status }])}
                  >
                    Apply
                  </button>
                </span>
                <label {...stylex.props(styles.dt)} htmlFor="act-priority">Priority</label>
                <span {...stylex.props(styles.pair)}>
                  <select
                    id="act-priority"
                    {...stylex.props(styles.input)}
                    value={priority ?? ctx.item.priority ?? ''}
                    onChange={(e) => setPriority(e.target.value)}
                  >
                    <option value="">none</option>
                    {PRIORITIES.map((p) => (
                      <option key={p}>{p}</option>
                    ))}
                  </select>
                  <button
                    {...stylex.props(styles.copy)}
                    aria-label="Apply priority"
                    disabled={priority === null || priority === (ctx.item.priority ?? '')}
                    onClick={() =>
                      act([{ op: 'merge-payload', id: ctx.item.id, payload: JSON.stringify({ priority: priority ?? '' }) }])
                    }
                  >
                    Apply
                  </button>
                </span>
                <label {...stylex.props(styles.dt)} htmlFor="act-assignee">Assignee</label>
                <span {...stylex.props(styles.pair)}>
                  <input
                    id="act-assignee"
                    list="act-assignees"
                    {...stylex.props(styles.input)}
                    placeholder={ctx.item.assignee ?? 'person name'}
                    value={assignee}
                    onChange={(e) => setAssignee(e.target.value)}
                  />
                  <datalist id="act-assignees">
                    {known?.map((p) => (
                      <option key={p.id} value={p.title}>
                        {p.kind} {p.id}
                      </option>
                    ))}
                  </datalist>
                  <button
                    {...stylex.props(styles.copy)}
                    disabled={!typed || known === null}
                    onClick={() =>
                      act([
                        // Reassign, not add: drop the current assignee edge(s) in the same atomic batch.
                        ...ctx.related
                          .filter((r) => r.rel === 'assigned-to' && r.dir === 'out' && r.item.id !== person)
                          .map((r) => ({ op: 'remove-edge' as const, src: ctx.item.id, dst: r.item.id, rel: 'assigned-to' })),
                        ...(match ? [] : [{ op: 'upsert-node' as const, id: person, kind: 'Person', title: typed, status: 'active' }]),
                        { op: 'add-edge', src: ctx.item.id, dst: person, rel: 'assigned-to' },
                      ])
                    }
                  >
                    Assign
                  </button>
                </span>
              </>
            )}
            <label {...stylex.props(styles.dt)} htmlFor="act-rel">Relation</label>
            <select id="act-rel" {...stylex.props(styles.input)} value={rel} onChange={(e) => setRel(e.target.value as Relation)}>
              {/* The source owns a mirrored item's assignment and provenance too; the server refuses both. */}
              {RELATIONS.filter((r) => !ctx.source || (r !== 'assigned-to' && r !== 'mirrors')).map((r) => (
                <option key={r}>{r}</option>
              ))}
            </select>
            <label {...stylex.props(styles.dt)} htmlFor="act-target">Target id</label>
            <input id="act-target" {...stylex.props(styles.input)} value={target} onChange={(e) => setTarget(e.target.value)} />
          </div>
          <span {...stylex.props(styles.pair)}>
            {(['add-edge', 'remove-edge'] as const).map((op) => (
              <button
                key={op}
                {...stylex.props(styles.copy)}
                disabled={!target.trim()}
                onClick={() => act([{ op, src: ctx.item.id, dst: target.trim(), rel }])}
              >
                {op === 'add-edge' ? 'Add link' : 'Remove link'}
              </button>
            ))}
          </span>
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
            {gather.length === 0 && ctx.links.length === 0 && (
              <div {...stylex.props(styles.muted)}>no linked ADRs, research, plans, specs or docs</div>
            )}
            {gather.map((r) => (
              <div key={'g' + r.item.id} {...stylex.props(styles.row)}>
                <span>
                  {r.item.kind}: {r.item.title}
                </span>{' '}
                <span {...stylex.props(styles.muted)}>in graph</span>
              </div>
            ))}
            {ctx.links.map((l) => (
              <div key={'l' + l.url} {...stylex.props(styles.row)}>
                <a href={l.url} target="_blank" rel="noopener noreferrer">
                  {l.title || l.url}
                </a>{' '}
                <span {...stylex.props(styles.muted)}>{l.source || 'external'}</span>
              </div>
            ))}
          </div>
          <div {...stylex.props(styles.h)}>Related ({ctx.related.length})</div>
          {ctx.related.map((r) => (
            <div key={r.dir + r.rel + r.item.id} {...stylex.props(styles.row)}>
              <span {...stylex.props(styles.muted)}>{r.rel}</span>{' '}
              <span {...stylex.props(styles.muted)} aria-label={r.dir === 'in' ? 'incoming' : 'outgoing'}>
                {r.dir === 'in' ? '\u2190' : '\u2192'}
              </span>{' '}
              {r.item.kind}: {r.item.title}
            </div>
          ))}
          <div {...stylex.props(styles.h)}>History</div>
          {events.length === 0 && <div {...stylex.props(styles.muted)}>no recorded changes</div>}
          <ol aria-label="History" style={{ listStyle: 'none', margin: 0, padding: 0 }}>
            {events.map((e) => (
              <li key={e.id} {...stylex.props(styles.row)}>
                <span {...stylex.props(styles.muted)}>{e.ts}</span> <span {...stylex.props(styles.muted)}>{e.actor || 'system'}</span>{' '}
                {e.summary || e.kind}
              </li>
            ))}
          </ol>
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
