import * as stylex from '@stylexjs/stylex';
import { useState } from 'react';

import { t } from '../tokens/tokens.stylex';
import { declareIncident, getKind, isDone, scaffold, type Item } from '../lib/api';
import { useLoad } from '../lib/useLoad';
import { Icon } from '../ui/Icon';
import { Button, x } from '../ui/kit';

// The list views' create flows: New <kind> (POST /api/scaffold, part-of the scope when one is chosen)
// and Declare incident (POST /api/incidents, action declare, occurring in the scope). Each opens from a
// head button into an inline panel, shows the server's reason on a refusal, and reports the new id.
const s = stylex.create({
  panel: { position: 'absolute', insetInlineEnd: 0, top: 'calc(100% + 8px)', zIndex: 5, width: 'min(420px, 90vw)', boxShadow: t.shadow3 },
  wrap: { position: 'relative' },
  form: { display: 'grid', gap: t.sp4 },
  field: { display: 'grid', gap: t.sp2, fontSize: t.fs1, color: t.fg2 },
  row: { display: 'flex', gap: t.sp4, flexWrap: 'wrap' },
  alert: { color: t.danger, fontSize: t.fs1, margin: 0 },
  multi: { minHeight: '96px' },
});

const slug = (v: string) =>
  v
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48);

function Panel({ label, open, onOpen, onClose, children }: { label: string; open: boolean; onOpen: () => void; onClose: () => void; children: (close: () => void) => React.ReactNode }) {
  return (
    <div {...stylex.props(s.wrap)}>
      <Button onClick={open ? onClose : onOpen} aria-expanded={open}>
        <Icon name="i-plus" />
        {label}
      </Button>
      {open && (
        <section aria-label={label} {...stylex.props(x.frame, s.panel)}>
          {children(onClose)}
        </section>
      )}
    </div>
  );
}

// openWork is what a new Release may target: the open Issues and PullRequests in scope.
const openWork = async (scope: string) => (await Promise.all([getKind('Issue', scope), getKind('PullRequest', scope)])).flat();

// Targets picks a new Release's contents from the open work in scope (J5); they target it in the same write.
function Targets({ scope, work, value, onChange, reload }: { scope: string; work: (scope: string) => Promise<Item[]>; value: string[]; onChange: (ids: string[]) => void; reload: number }) {
  const { data: items } = useLoad(() => work(scope), [work, scope, reload]);
  return (
    <label {...stylex.props(s.field)}>
      Targets (the work it ships)
      <select multiple value={value} onChange={(e) => onChange([...e.target.selectedOptions].map((o) => o.value))} {...stylex.props(x.select, s.multi)}>
        {(items ?? []).filter((it) => !isDone(it.status)).map((it) => (
          <option key={it.id} value={it.id}>
            {it.kind}: {it.title}
          </option>
        ))}
      </select>
    </label>
  );
}

// NewItem creates one node of kind; its id defaults to the kind's prefix plus a slug of the title.
export function NewItem({
  kind,
  scope = '',
  onCreated,
  create = scaffold,
  work = openWork,
  reload = 0,
}: {
  kind: string;
  scope?: string;
  onCreated?: (id: string) => void;
  create?: typeof scaffold;
  work?: (scope: string) => Promise<Item[]>;
  reload?: number;
}) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [id, setId] = useState('');
  const [err, setErr] = useState<string | null>(null);
  // A Release is named by its version; its title defaults to the version.
  const [version, setVersion] = useState('');
  const [targets, setTargets] = useState<string[]>([]);
  const release = kind === 'Release';
  const name = release ? title.trim() || version.trim() : title.trim();
  const autoId = `${kind.toLowerCase()}:${slug(release ? version : title)}`;
  const finalId = id.trim() || autoId;
  return (
    <Panel label={`New ${kind}`} open={open} onOpen={() => setOpen(true)} onClose={() => setOpen(false)}>
      {(close) => (
        <form
          {...stylex.props(s.form)}
          onSubmit={(e) => {
            e.preventDefault();
            setErr(null);
            create({ id: finalId, kind, title: name, ...(scope ? { project: scope } : {}), ...(targets.length ? { targets } : {}) })
              .then(() => {
                onCreated?.(finalId);
                setTitle('');
                setVersion('');
                setTargets([]);
                setId('');
                close();
              })
              .catch((er) => setErr(String(er).replace(/^Error: /, '')));
          }}
        >
          {release && (
            <label {...stylex.props(s.field)}>
              Version
              <input autoFocus value={version} placeholder="v1.2.0" onChange={(e) => setVersion(e.target.value)} {...stylex.props(x.input, x.mono)} />
            </label>
          )}
          <label {...stylex.props(s.field)}>
            {release ? 'Title (defaults to the version)' : 'Title'}
            <input autoFocus={!release} value={title} onChange={(e) => setTitle(e.target.value)} {...stylex.props(x.input)} />
          </label>
          {release && <Targets scope={scope} work={work} value={targets} onChange={setTargets} reload={reload} />}
          <label {...stylex.props(s.field)}>
            Id
            <input value={id} placeholder={autoId} onChange={(e) => setId(e.target.value)} {...stylex.props(x.input, x.mono)} />
          </label>
          <div {...stylex.props(s.row)}>
            <Button type="submit" variant="primary" disabled={!name}>
              Create {kind}
            </Button>
            <Button variant="ghost" onClick={close}>
              Cancel
            </Button>
          </div>
          {err && (
            <p role="alert" {...stylex.props(s.alert)}>
              {err}
            </p>
          )}
        </form>
      )}
    </Panel>
  );
}

// DeclareIncident opens an Incident: what is degraded, how loud (page or ticket), and where it occurs.
export function DeclareIncident({ scope = '', onDeclared, declare = declareIncident }: { scope?: string; onDeclared?: (id: string) => void; declare?: typeof declareIncident }) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [severity, setSeverity] = useState('page');
  const [occurs, setOccurs] = useState(scope);
  const [err, setErr] = useState<string | null>(null);
  return (
    <Panel label="Declare incident" open={open} onOpen={() => setOpen(true)} onClose={() => setOpen(false)}>
      {(close) => (
        <form
          {...stylex.props(s.form)}
          onSubmit={(e) => {
            e.preventDefault();
            setErr(null);
            const id = `incident:${slug(title)}`;
            const occursIn = occurs.split(',').map((v) => v.trim()).filter(Boolean);
            declare({ id, title: title.trim(), severity, ...(occursIn.length ? { occursIn } : {}) })
              .then((it) => {
                onDeclared?.(it.id || id);
                setTitle('');
                close();
              })
              .catch((er) => setErr(String(er).replace(/^Error: /, '')));
          }}
        >
          <label {...stylex.props(s.field)}>
            What is degraded
            <input autoFocus value={title} onChange={(e) => setTitle(e.target.value)} {...stylex.props(x.input)} />
          </label>
          <label {...stylex.props(s.field)}>
            Severity
            <select value={severity} onChange={(e) => setSeverity(e.target.value)} {...stylex.props(x.select)}>
              <option value="page">page</option>
              <option value="ticket">ticket</option>
            </select>
          </label>
          <label {...stylex.props(s.field)}>
            Occurs in (ids, comma separated)
            <input value={occurs} onChange={(e) => setOccurs(e.target.value)} {...stylex.props(x.input, x.mono)} />
          </label>
          <div {...stylex.props(s.row)}>
            <Button type="submit" variant="danger" disabled={!title.trim()}>
              Declare
            </Button>
            <Button variant="ghost" onClick={close}>
              Cancel
            </Button>
          </div>
          {err && (
            <p role="alert" {...stylex.props(s.alert)}>
              {err}
            </p>
          )}
        </form>
      )}
    </Panel>
  );
}
