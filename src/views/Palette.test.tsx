import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { useState } from 'react';
import { expect, test, vi } from 'vitest';

import { Palette, usePaletteHotkey } from './Palette';

test('renders nothing when closed', () => {
  const { container } = render(<Palette open={false} onOpenChange={() => {}} commands={[]} />);
  expect(container.firstChild).toBeNull();
});

test('is a named modal dialog: Esc closes it and focus returns to where it was', async () => {
  function Harness() {
    const [open, setOpen] = useState(false);
    return (
      <>
        <button onClick={() => setOpen(true)}>open palette</button>
        <Palette open={open} onOpenChange={setOpen} commands={[{ id: 'c', label: 'Go to Config', run: () => {} }]} />
      </>
    );
  }
  render(<Harness />);
  const opener = screen.getByRole('button', { name: 'open palette' });
  opener.focus();
  fireEvent.click(opener);
  const dialog = await screen.findByRole('dialog', { name: 'Command palette' });
  expect(within(dialog).getByPlaceholderText(/Search items/)).toHaveFocus();
  fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  await waitFor(() => expect(opener).toHaveFocus());
});

test('lists commands and runs the selected one, then closes', () => {
  const run = vi.fn();
  const onOpenChange = vi.fn();
  render(
    <Palette
      open
      onOpenChange={onOpenChange}
      commands={[{ id: 'frontier', label: 'Go to Frontier', run }]}
    />,
  );

  const item = screen.getByText('Go to Frontier');
  fireEvent.click(item);

  expect(run).toHaveBeenCalledOnce();
  expect(onOpenChange).toHaveBeenCalledWith(false);
});

test('filters commands by typed query', () => {
  render(
    <Palette
      open
      onOpenChange={() => {}}
      commands={[
        { id: 'frontier', label: 'Go to Frontier', run: () => {} },
        { id: 'config', label: 'Go to Config', run: () => {} },
      ]}
    />,
  );

  fireEvent.change(screen.getByPlaceholderText(/Search items/), { target: { value: 'Config' } });

  expect(screen.getByText('Go to Config')).toBeInTheDocument();
  expect(screen.queryByText('Go to Frontier')).not.toBeInTheDocument();
});

test('typing searches items, and picking one opens it (ADR-0008: palette wired to search)', async () => {
  const search = vi.fn(async (q: string) => [
    { id: 'iss:138', kind: 'Issue', title: `Webhook receiver (${q})`, status: 'open', blockedBy: 0, unblocks: 1 },
  ]);
  const onPick = vi.fn();
  const onOpenChange = vi.fn();
  render(<Palette open onOpenChange={onOpenChange} commands={[]} search={search} onPick={onPick} />);

  fireEvent.change(screen.getByPlaceholderText(/Search items/), { target: { value: 'webhook' } });
  await waitFor(() => expect(search).toHaveBeenCalledWith('webhook'));
  fireEvent.click(await screen.findByText('Webhook receiver (webhook)'));

  expect(onPick).toHaveBeenCalledWith(expect.objectContaining({ id: 'iss:138' }));
  expect(onOpenChange).toHaveBeenCalledWith(false);
});

test('a failing search clears the earlier results instead of leaving them listed', async () => {
  let down = false;
  const search = vi.fn(async (q: string) => {
    if (down) throw new Error('search request failed: 503');
    return [{ id: 'iss:1', kind: 'Issue', title: `hit for ${q}`, status: 'open', blockedBy: 0, unblocks: 0 }];
  });
  render(<Palette open onOpenChange={() => {}} commands={[]} search={search} />);
  const input = screen.getByPlaceholderText(/Search items/);
  fireEvent.change(input, { target: { value: 'web' } });
  await screen.findByText('hit for web');

  // Backspacing to a query the earlier hit still matches: a stale list would keep showing it.
  down = true;
  fireEvent.change(input, { target: { value: 'we' } });
  await screen.findByText(/No match\. Try an id/);
  expect(screen.queryByText(/hit for/)).toBeNull();
});

test('groups items, scopes and people; picking a scope re-scopes; the selected row and the footer hints show', async () => {
  const search = vi.fn(async () => [
    { id: 'iss:1', kind: 'Issue', title: 'hooks work', status: 'open', blockedBy: 0, unblocks: 0, repository: 'acme/web' },
    { id: 'person/ana', kind: 'Person', title: 'Ana', status: 'active', blockedBy: 0, unblocks: 0 },
  ]);
  const onScope = vi.fn();
  const onPick = vi.fn();
  const onOpenChange = vi.fn();
  render(
    <Palette
      open
      onOpenChange={onOpenChange}
      commands={[{ id: 'c', label: 'Go to Config', run: () => {} }]}
      search={search}
      onPick={onPick}
      scopes={[
        { id: '', title: 'All workspaces', kind: '' },
        { id: 'ws:1', title: 'curaos', kind: 'Workspace' },
      ]}
      onScope={onScope}
    />,
  );
  const dialog = screen.getByRole('dialog', { name: 'Command palette' });
  expect(dialog).toHaveTextContent('Enter open');
  expect(within(dialog).getByText('All workspaces').closest('[cmdk-item]')).toHaveTextContent('Everything');
  fireEvent.change(screen.getByPlaceholderText(/Search items/), { target: { value: 'a' } });
  expect(await within(dialog).findByText('hooks work')).toBeInTheDocument();
  expect(within(dialog).getByText('hooks work').closest('[cmdk-item]')).toHaveTextContent('Issue · iss:1 · acme/web');
  for (const g of ['Items', 'Scopes', 'People', 'Go to']) expect(within(dialog).getByText(g)).toBeInTheDocument();
  expect(dialog.querySelector('[cmdk-item][aria-selected="true"]')).not.toBeNull();
  fireEvent.click(within(dialog).getByText('Ana'));
  expect(onPick).toHaveBeenCalledWith(expect.objectContaining({ id: 'person/ana' }));
  fireEvent.click(within(dialog).getByText('curaos'));
  expect(onScope).toHaveBeenCalledWith('ws:1');
  expect(onOpenChange).toHaveBeenCalledWith(false);
});

test('Cmd or Ctrl+K toggles the palette', () => {
  function Harness() {
    const [open, setOpen] = useState(false);
    usePaletteHotkey(setOpen);
    return <span>{open ? 'open' : 'closed'}</span>;
  }
  render(<Harness />);
  fireEvent.keyDown(window, { key: 'k', metaKey: true });
  expect(screen.getByText('open')).toBeInTheDocument();
  fireEvent.keyDown(window, { key: 'K', ctrlKey: true });
  expect(screen.getByText('closed')).toBeInTheDocument();
  fireEvent.keyDown(window, { key: 'k' });
  expect(screen.getByText('closed')).toBeInTheDocument();
});

test('before anything is typed it lists the suggested ready items, with the first row marked', async () => {
  const suggest = vi.fn(async () => [
    { id: 'iss:1', kind: 'Issue', title: 'first ready', status: 'open', blockedBy: 0, unblocks: 0, repository: 'web' },
    { id: 'iss:2', kind: 'Issue', title: 'second ready', status: 'open', blockedBy: 0, unblocks: 0 },
  ]);
  const onPick = vi.fn();
  render(<Palette open onOpenChange={() => {}} commands={[{ id: 'c', label: 'Go to Config', run: () => {} }]} suggest={suggest} onPick={onPick} />);
  const first = await screen.findByRole('option', { name: /first ready/ });
  expect(first).toHaveTextContent('Issue · iss:1 · web');
  expect(first.className).not.toBe(screen.getByRole('option', { name: /second ready/ }).className);
  fireEvent.click(first);
  expect(onPick).toHaveBeenCalledWith(expect.objectContaining({ id: 'iss:1' }));
});

test('with a query typed, the last Items row opens every result on the search page', async () => {
  const onSeeAll = vi.fn();
  const onOpenChange = vi.fn();
  render(<Palette open onOpenChange={onOpenChange} commands={[]} search={async () => []} onSeeAll={onSeeAll} />);
  fireEvent.change(screen.getByPlaceholderText(/Search items/), { target: { value: ' webhook ' } });
  fireEvent.click(await screen.findByText('See all results for "webhook"'));
  expect(onSeeAll).toHaveBeenCalledWith('webhook');
  expect(onOpenChange).toHaveBeenCalledWith(false);
});

test('a suggested item the search finds again is listed and opens on Enter', async () => {
  // The item is first shown as a suggestion (empty query), then returned by the server search for a
  // query its id does not contain: it must stay listed (the server matched it) and Enter must open it.
  const it = { id: 'iss:142', kind: 'Issue', title: 'Add GitLab forge adapter', status: 'open', blockedBy: 0, unblocks: 0 };
  const onPick = vi.fn();
  render(<Palette open onOpenChange={() => {}} commands={[]} suggest={async () => [it]} search={async () => [it]} onPick={onPick} />);
  await screen.findByText('Add GitLab forge adapter');
  const input = screen.getByPlaceholderText(/Search items/);
  fireEvent.change(input, { target: { value: 'GitLab' } });
  await waitFor(() => expect(screen.getByRole('option', { name: /Add GitLab forge adapter/ })).toHaveAttribute('aria-selected', 'true'));
  fireEvent.keyDown(input, { key: 'Enter' });
  expect(onPick).toHaveBeenCalledWith(it);
});

test('with no item hit the marked row is the selection Enter runs', async () => {
  const onSeeAll = vi.fn();
  render(<Palette open onOpenChange={() => {}} commands={[]} search={async () => []} onSeeAll={onSeeAll} />);
  fireEvent.change(screen.getByPlaceholderText(/Search items/), { target: { value: 'zzz' } });
  await waitFor(() => expect(screen.getByRole('option', { name: /See all results for "zzz"/ })).toHaveAttribute('aria-selected', 'true'));
  fireEvent.keyDown(screen.getByPlaceholderText(/Search items/), { key: 'Enter' });
  expect(onSeeAll).toHaveBeenCalledWith('zzz');
});

test('reload repeats the typed search and preserves the palette query', async () => {
  const search = vi.fn(async (q: string) => [{ id: 'iss:1', kind: 'Issue', title: `hit for ${q}`, status: 'open', blockedBy: 0, unblocks: 0 }]);
  const props = { open: true, onOpenChange: () => {}, commands: [], search };
  const { rerender } = render(<Palette {...props} reload={0} />);
  const input = screen.getByPlaceholderText(/Search items/);
  fireEvent.change(input, { target: { value: 'webhook' } });
  await screen.findByText('hit for webhook');

  rerender(<Palette {...props} reload={1} />);

  await waitFor(() => expect(search).toHaveBeenCalledTimes(2));
  expect(screen.getByPlaceholderText(/Search items/)).toHaveValue('webhook');
});
