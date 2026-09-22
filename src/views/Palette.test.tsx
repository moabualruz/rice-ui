import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { expect, test, vi } from 'vitest';

import { Palette } from './Palette';

test('renders nothing when closed', () => {
  const { container } = render(<Palette open={false} onOpenChange={() => {}} commands={[]} />);
  expect(container.firstChild).toBeNull();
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
