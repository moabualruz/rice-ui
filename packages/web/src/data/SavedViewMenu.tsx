import { restoreView, type SavedView, type SavedViews, type ViewError, type ViewState } from '@moabualruz/rice-ui-core/data';
import { t } from '@moabualruz/rice-ui-tokens/tokens.stylex';
import * as stylex from '@stylexjs/stylex';
import { useCallback, useEffect, useState } from 'react';

import { ActionButton } from '../aria/ActionButton';
import { TextField } from '../forms/TextField';
import { Notice } from '../overlays/Notice';
import { Popover } from '../overlays/Popover';
import { IconGlyph } from '../ui/Icon';
import { Skeleton } from '../ui/kit';

// SavedViewMenu keeps the named views of a table (carrier for CB-13): the filters, sort, columns and density a person set,
// saved under a name and applied again later. The list lives in the storage the product passes (createSavedViews in
// @moabualruz/rice-ui-core/data); a blocked or corrupt storage is shown as a notice and the table keeps working.

const s = stylex.create({
  panel: { display: 'grid', gap: t.sp5, minWidth: '16rem' },
  list: { listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: t.sp3 },
  row: { display: 'flex', alignItems: 'center', gap: t.sp3, justifyContent: 'space-between' },
  rowName: { flex: 1, minWidth: 0, textAlign: 'start', overflowWrap: 'anywhere' },
  empty: { color: t.fg3, fontSize: t.fs1, margin: 0 },
  save: { display: 'grid', gap: t.sp4, paddingBlockStart: t.sp4, borderBlockStartWidth: '1px', borderBlockStartStyle: 'solid', borderBlockStartColor: t.border },
});

export type SavedViewLabels = {
  trigger: string;
  panel: string;
  none: string;
  apply: (name: string) => string;
  remove: (name: string) => string;
  removeShort: string;
  nameLabel: string;
  save: string;
  loading: string;
  storageUnavailable: string;
  corrupt: string;
  invalidName: string;
  notFound: string;
  dropped: (columns: string) => string;
};
export const defaultSavedViewLabels: SavedViewLabels = {
  trigger: 'Views',
  panel: 'Saved views',
  none: 'No saved views yet.',
  apply: (name) => `Apply ${name}`,
  remove: (name) => `Delete ${name}`,
  removeShort: 'Delete',
  nameLabel: 'View name',
  save: 'Save current view',
  loading: 'Loading saved views',
  storageUnavailable: 'Saved views are not available in this browser, so the view is not kept.',
  corrupt: 'The stored views could not be read.',
  invalidName: 'Give the view a name.',
  notFound: 'That view no longer exists.',
  dropped: (columns) => `Left out, no longer in the table: ${columns}.`,
};

export type SavedViewMenuProps = {
  savedViews: SavedViews;
  /** The view as it is now; Save stores it. */
  view: ViewState;
  /** The columns the table has now: a saved view is fitted to them, and the ones it lost are passed as `dropped`. */
  columnIds?: string[];
  onApply: (view: ViewState, dropped: string[]) => void;
  labels?: Partial<SavedViewLabels>;
};

type Loaded = { state: 'loading' } | { state: 'ready'; views: SavedView[] } | { state: 'failed'; error: ViewError };

export function SavedViewMenu({ savedViews, view, columnIds, onApply, labels }: SavedViewMenuProps) {
  const l = { ...defaultSavedViewLabels, ...labels };
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [loaded, setLoaded] = useState<Loaded>({ state: 'loading' });
  const [problem, setProblem] = useState<ViewError | null>(null);

  const refresh = useCallback(async () => {
    const result = await savedViews.list();
    setLoaded(result.ok ? { state: 'ready', views: result.value } : { state: 'failed', error: result });
  }, [savedViews]);

  useEffect(() => {
    if (open) void refresh();
  }, [open, refresh]);

  const message = (error: ViewError) =>
    error.code === 'storage-unavailable'
      ? l.storageUnavailable
      : error.code === 'corrupt'
        ? l.corrupt
        : error.code === 'invalid-name'
          ? l.invalidName
          : error.code === 'not-found'
            ? l.notFound
            : error.message;

  async function save() {
    const result = await savedViews.save(name, view);
    if (!result.ok) return setProblem(result);
    setProblem(null);
    setName('');
    await refresh();
  }

  async function remove(id: string) {
    const result = await savedViews.remove(id);
    if (!result.ok) return setProblem(result);
    setProblem(null);
    await refresh();
  }

  const shown = loaded.state === 'failed' ? loaded.error : problem;
  return (
    <Popover
      trigger={
        <ActionButton>
          <IconGlyph name="list" size={14} />
          <span>{l.trigger}</span>
          <IconGlyph name="chevron-down" size={14} />
        </ActionButton>
      }
      aria-label={l.panel}
      isOpen={open}
      onOpenChange={setOpen}
    >
      <div {...stylex.props(s.panel)}>
        {shown ? (
          <Notice title={message(shown)} tone="warn" live={false}>
            {null}
          </Notice>
        ) : null}
        {loaded.state === 'loading' ? (
          <Skeleton rows={2} label={l.loading} />
        ) : loaded.state === 'ready' && loaded.views.length === 0 ? (
          <p {...stylex.props(s.empty)}>{l.none}</p>
        ) : loaded.state === 'ready' ? (
          <ul {...stylex.props(s.list)}>
            {loaded.views.map((v) => (
              <li key={v.id} {...stylex.props(s.row)}>
                <ActionButton
                  variant="ghost"
                  aria-label={l.apply(v.name)}
                  onPress={() => {
                    const fit = restoreView(v.view, columnIds ?? []);
                    onApply(columnIds ? fit.view : v.view, columnIds ? fit.dropped : []);
                    setOpen(false);
                  }}
                >
                  <span {...stylex.props(s.rowName)}>{v.name}</span>
                </ActionButton>
                <ActionButton variant="danger" small aria-label={l.remove(v.name)} onPress={() => void remove(v.id)}>
                  <IconGlyph name="delete" size={14} />
                  {l.removeShort}
                </ActionButton>
              </li>
            ))}
          </ul>
        ) : null}
        <div {...stylex.props(s.save)}>
          <TextField label={l.nameLabel} value={name} onChange={setName} autoComplete="off" />
          <ActionButton variant="primary" onPress={() => void save()}>
            {l.save}
          </ActionButton>
        </div>
      </div>
    </Popover>
  );
}
