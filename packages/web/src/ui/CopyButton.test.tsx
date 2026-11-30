import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test, vi } from 'vitest';

import { a11yViolations } from '../test/axe';
import { CopyButton } from './CopyButton';

test('a named button copies the value, says Copied and resets after the delay', async () => {
  const user = userEvent.setup();
  const writeText = vi.fn().mockResolvedValue(undefined);
  const onCopy = vi.fn();
  render(<CopyButton value="sk-1" label="Copy key" clipboard={{ writeText }} onCopy={onCopy} resetAfter={400} />);
  await user.click(screen.getByRole('button', { name: 'Copy key' }));
  expect(await screen.findByRole('button', { name: 'Copied' })).toBeInTheDocument();
  expect(writeText).toHaveBeenCalledWith('sk-1');
  expect(onCopy).toHaveBeenCalledWith('copied');
  expect(screen.getByRole('status')).toHaveTextContent('Copied');
  await waitFor(() => expect(screen.getByRole('button', { name: 'Copy key' })).toBeInTheDocument(), { timeout: 3000 });
  expect(screen.getByRole('status')).toHaveTextContent('');
});

test('Enter and Space copy from the keyboard; a refused write and a missing clipboard announce the failure', async () => {
  const user = userEvent.setup();
  const writeText = vi.fn().mockRejectedValue(new Error('denied'));
  const { rerender } = render(<CopyButton value="v" clipboard={{ writeText }} labels={{ failed: 'Nope' }} />);
  screen.getByRole('button', { name: 'Copy' }).focus();
  await user.keyboard('{Enter}');
  expect(writeText).toHaveBeenCalledTimes(1);
  expect(screen.getByRole('status')).toHaveTextContent('Nope');
  await user.keyboard(' ');
  expect(writeText).toHaveBeenCalledTimes(2);
  rerender(<CopyButton value="v" clipboard={null} />);
  await user.click(screen.getByRole('button', { name: 'Copy' }));
  expect(screen.getByRole('status')).toHaveTextContent('Copy failed');
});

test('visible text names the button, the default clipboard is navigator.clipboard, and a disabled button does nothing', async () => {
  const user = userEvent.setup();
  const writeText = vi.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
  const { unmount } = render(<CopyButton value="abc">Copy id</CopyButton>);
  await user.click(screen.getByRole('button', { name: 'Copy id' }));
  expect(writeText).toHaveBeenCalledWith('abc');
  unmount();
  render(<CopyButton value="abc" isDisabled label="Copy off" />);
  await user.click(screen.getByRole('button', { name: 'Copy off' }));
  expect(writeText).toHaveBeenCalledTimes(1);
});

test('axe finds no violations', async () => {
  render(
    <>
      <CopyButton value="a" label="Copy a" clipboard={{ writeText: () => Promise.resolve() }} />
      <CopyButton value="b">Copy b</CopyButton>
    </>,
  );
  expect(await a11yViolations()).toEqual([]);
});
