import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { useState } from 'react';
import { expect, test, vi } from 'vitest';

import { Palette } from './Palette';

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
  expect(within(dialog).getByPlaceholderText(/Jump to a screen/)).toHaveFocus();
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

  fireEvent.change(screen.getByPlaceholderText(/Jump to a screen/i), { target: { value: 'Config' } });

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

  fireEvent.change(screen.getByPlaceholderText(/Jump to a screen/), { target: { value: 'webhook' } });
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
  const input = screen.getByPlaceholderText(/Jump to a screen/);
  fireEvent.change(input, { target: { value: 'web' } });
  await screen.findByText('hit for web');

  // Backspacing to a query the earlier hit still matches: a stale list would keep showing it.
  down = true;
  fireEvent.change(input, { target: { value: 'we' } });
  await screen.findByText('No matching commands or items.');
  expect(screen.queryByText(/hit for/)).toBeNull();
});
