import { createSavedViews, emptyView, type ViewState, type ViewStorage } from '@moabualruz/rice-ui-core/data';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test, vi } from 'vitest';

import { a11yViolations } from '../test/axe';
import { SavedViewMenu } from './SavedViewMenu';

const memory = (): ViewStorage & { data: Map<string, string> } => {
  const data = new Map<string, string>();
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) };
};
const current: ViewState = { ...emptyView(), search: 'lint', sort: [{ id: 'ms', desc: true }], columns: { order: [], hidden: ['status'], widths: {} }, density: 'compact' };

test('with no saved views it says so; saving the current view under a name lists it; applying hands the view back and closes', async () => {
  const user = userEvent.setup();
  const onApply = vi.fn();
  render(<SavedViewMenu savedViews={createSavedViews({ storage: memory(), key: 'runs' })} view={current} onApply={onApply} />);
  await user.click(screen.getByRole('button', { name: 'Views' }));
  const panel = await screen.findByRole('dialog', { name: 'Saved views' });
  expect(await within(panel).findByText('No saved views yet.')).toBeInTheDocument();
  await user.type(within(panel).getByRole('textbox', { name: 'View name' }), 'Slow lint');
  await user.click(within(panel).getByRole('button', { name: 'Save current view' }));
  await user.click(await within(panel).findByRole('button', { name: 'Apply Slow lint' }));
  expect(onApply).toHaveBeenCalledWith(current, []);
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
});

test('applying fits the view to the table columns and reports the ones that no longer exist', async () => {
  const user = userEvent.setup();
  const storage = memory();
  const views = createSavedViews({ storage, key: 'runs' });
  await views.save('Old', { ...current, columns: { order: ['name', 'gone'], hidden: [], widths: {} }, sort: [{ id: 'gone', desc: false }] });
  const onApply = vi.fn();
  render(<SavedViewMenu savedViews={views} view={current} columnIds={['name', 'ms']} onApply={onApply} />);
  await user.click(screen.getByRole('button', { name: 'Views' }));
  await user.click(await screen.findByRole('button', { name: 'Apply Old' }));
  const [applied, dropped] = onApply.mock.lastCall ?? [];
  expect(dropped).toEqual(['gone']);
  expect(applied.sort).toEqual([]);
  expect(applied.columns.order).toEqual(['name']);
});

test('deleting removes the view; a blank name and a blocked storage are shown as notices and nothing throws', async () => {
  const user = userEvent.setup();
  const storage = memory();
  const views = createSavedViews({ storage, key: 'runs' });
  await views.save('Mine', current);
  const { unmount } = render(<SavedViewMenu savedViews={views} view={current} onApply={() => {}} />);
  await user.click(screen.getByRole('button', { name: 'Views' }));
  const panel = await screen.findByRole('dialog', { name: 'Saved views' });
  await user.click(within(panel).getByRole('button', { name: 'Save current view' }));
  expect(await within(panel).findByText('Give the view a name.')).toBeInTheDocument();
  await user.click(await within(panel).findByRole('button', { name: 'Delete Mine' }));
  expect(await within(panel).findByText('No saved views yet.')).toBeInTheDocument();
  unmount();

  const blocked: ViewStorage = {
    getItem() {
      throw new Error('blocked');
    },
    setItem() {
      throw new Error('blocked');
    },
  };
  render(<SavedViewMenu savedViews={createSavedViews({ storage: blocked, key: 'runs' })} view={current} onApply={() => {}} />);
  await user.click(screen.getByRole('button', { name: 'Views' }));
  expect(await screen.findByText('Saved views are not available in this browser, so the view is not kept.')).toBeInTheDocument();
});

test('corrupt stored text is shown as a notice and axe finds no violations with a saved view listed', async () => {
  const user = userEvent.setup();
  const storage = memory();
  storage.data.set('runs', '{x');
  const { unmount } = render(<SavedViewMenu savedViews={createSavedViews({ storage, key: 'runs' })} view={current} onApply={() => {}} />);
  await user.click(screen.getByRole('button', { name: 'Views' }));
  expect(await screen.findByText('The stored views could not be read.')).toBeInTheDocument();
  unmount();
  const ok = memory();
  const views = createSavedViews({ storage: ok, key: 'runs' });
  await views.save('Mine', current);
  render(<SavedViewMenu savedViews={views} view={current} onApply={() => {}} />);
  await user.click(screen.getByRole('button', { name: 'Views' }));
  await screen.findByRole('button', { name: 'Apply Mine' });
  expect(await a11yViolations()).toEqual([]);
});
