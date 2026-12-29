import type { PaletteSection } from '@moabualruz/rice-ui-core/shell';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { StrictMode, useState } from 'react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

import { a11yViolations } from '../test/axe';
import { CommandPalette, type CommandPaletteProps } from './CommandPalette';
import { useCommandPalette, useShortcut, useShortcutRegistry } from './useShortcuts';

const sections: PaletteSection[] = [
  {
    id: 'go',
    title: 'Go to',
    items: [
      { id: 'go-frontier', label: 'Frontier', section: 'go', hint: 'G F' },
      { id: 'go-reports', label: 'Reports', section: 'go', hint: 'G R' },
    ],
  },
  { id: 'cmd', title: 'Commands', items: [{ id: 'reload', label: 'Reload data', section: 'cmd', keywords: ['refresh'], hint: 'Mod+R' }] },
];

function Host(props: Partial<CommandPaletteProps> & { onPick?: (id: string) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Open palette
      </button>
      <CommandPalette isOpen={open} onOpenChange={setOpen} sections={sections} onSelect={(i) => props.onPick?.(i.id)} {...props} />
    </>
  );
}

const open = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(screen.getByRole('button', { name: 'Open palette' }));
  return screen.findByRole('dialog', { name: 'Command palette' });
};

test('it opens with the input focused and the sections listed with the product keyboard hints', async () => {
  const user = userEvent.setup();
  render(<Host platform="apple" />);
  const dialog = await open(user);
  expect(within(dialog).getByRole('searchbox', { name: 'Command palette' })).toHaveFocus();
  const list = within(dialog).getByRole('listbox', { name: 'Command palette' });
  expect(
    within(list)
      .getAllByRole('option')
      .map((o) => o.textContent),
  ).toEqual(['FrontierG then F', 'ReportsG then R', 'Reload data⌘R']);
  expect(within(list).getByText('Go to')).toBeInTheDocument();
});

test('typing filters the rows (a keyword matches), arrows move the marked row without leaving the input, Enter runs it and closes', async () => {
  const user = userEvent.setup();
  const pick = vi.fn();
  render(<Host onPick={pick} />);
  const dialog = await open(user);
  const input = within(dialog).getByRole('searchbox');
  await user.type(input, 'refresh');
  expect(
    within(dialog)
      .getAllByRole('option')
      .map((o) => o.textContent),
  ).toEqual(['Reload dataCtrl+R']);
  expect(within(dialog).getByRole('status')).toHaveTextContent('1 result');
  await user.clear(input);
  await user.type(input, 'r');
  const options = () =>
    within(dialog)
      .getAllByRole('option')
      .map((o) => o.textContent?.replace(/G then .|Ctrl\+R/, ''));
  expect(options()).toEqual(['Reports', 'Frontier', 'Reload data']);
  await user.keyboard('{ArrowDown}{ArrowDown}');
  expect(input).toHaveFocus();
  expect(input.getAttribute('aria-activedescendant')).toBeTruthy();
  await user.keyboard('{Enter}');
  expect(pick).toHaveBeenCalledTimes(1);
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
});

test('Escape closes, focus returns to what opened the palette, and the next open starts with an empty query', async () => {
  const user = userEvent.setup();
  render(<Host />);
  const dialog = await open(user);
  await user.type(within(dialog).getByRole('searchbox'), 'rep');
  await user.keyboard('{Escape}');
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  await waitFor(() => expect(screen.getByRole('button', { name: 'Open palette' })).toHaveFocus());
  const again = await open(user);
  expect(within(again).getByRole('searchbox')).toHaveValue('');
});

test('with no query recent items come first, and a query with no match says so', async () => {
  const user = userEvent.setup();
  render(<Host recent={[{ id: 'items-42', label: 'Fix the build', section: 'items', description: 'Issue in repo-a' }]} />);
  const dialog = await open(user);
  const first = within(dialog).getAllByRole('option')[0];
  expect(first).toHaveTextContent('Fix the build');
  expect(first).toHaveTextContent('Issue in repo-a');
  expect(within(dialog).getByText('Recent')).toBeInTheDocument();
  await user.type(within(dialog).getByRole('searchbox'), 'zzzz');
  expect(within(dialog).queryAllByRole('option')).toHaveLength(0);
  expect(within(dialog).getByRole('status')).toHaveTextContent('No match');
});

test('a server search shows Searching, then its sections after the local rows; a failure is an alert; the words are replaceable', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
  const search = vi.fn(async (q: string): Promise<PaletteSection[]> => {
    if (q === 'boom') throw new Error('offline');
    return [{ id: 'items', title: 'Items', items: [{ id: `i-${q}`, label: `Item about ${q}`, section: 'items' }] }];
  });
  render(<Host search={search} debounceMs={50} labels={{ searching: 'Suche laeuft' }} />);
  const dialog = await open(user);
  const input = within(dialog).getByRole('searchbox');
  await user.type(input, 'fron');
  expect(within(dialog).getByRole('status')).toHaveTextContent('Suche laeuft');
  await act(async () => {
    await vi.advanceTimersByTimeAsync(60);
  });
  await waitFor(() => expect(within(dialog).getByText('Items')).toBeInTheDocument());
  expect(
    within(dialog)
      .getAllByRole('option')
      .map((o) => o.textContent),
  ).toEqual(['FrontierG then F', 'Item about fron']);
  expect(search).toHaveBeenCalledTimes(1);
  await user.clear(input);
  await user.type(input, 'boom');
  await act(async () => {
    await vi.advanceTimersByTimeAsync(60);
  });
  await waitFor(() => expect(within(dialog).getByRole('alert')).toHaveTextContent('Search failed: offline'));
  vi.useRealTimers();
});

test('axe finds no violations with the palette open, with results and with the empty state', async () => {
  const user = userEvent.setup();
  render(<Host />);
  const dialog = await open(user);
  expect(await a11yViolations()).toEqual([]);
  await user.type(within(dialog).getByRole('searchbox'), 'zzz');
  expect(await a11yViolations()).toEqual([]);
});

function Bindings({ onOpenChange }: { onOpenChange?: (o: boolean) => void }) {
  const registry = useShortcutRegistry('other');
  const palette = useCommandPalette(registry);
  useShortcut(registry, { id: 'frontier', keys: 'G F', label: 'Go to frontier', run: () => onOpenChange?.(false) });
  return <output aria-label="state">{palette.isOpen ? 'open' : 'closed'}</output>;
}

beforeEach(() => document.body.replaceChildren());
afterEach(() => vi.useRealTimers());

test('Mod+K toggles the palette from anywhere, including inside a text field; a plain key does not fire while typing', async () => {
  const user = userEvent.setup();
  const typed = vi.fn();
  render(
    <>
      <Bindings onOpenChange={typed} />
      <input aria-label="Notes" />
    </>,
  );
  expect(screen.getByLabelText('state')).toHaveTextContent('closed');
  await user.keyboard('{Control>}k{/Control}');
  expect(screen.getByLabelText('state')).toHaveTextContent('open');
  await user.keyboard('{Control>}k{/Control}');
  expect(screen.getByLabelText('state')).toHaveTextContent('closed');
  await user.click(screen.getByLabelText('Notes'));
  await user.keyboard('{Control>}k{/Control}');
  expect(screen.getByLabelText('state')).toHaveTextContent('open');
  await user.keyboard('{Control>}k{/Control}');
  await user.keyboard('gf');
  expect(typed).not.toHaveBeenCalled();
  (document.activeElement as HTMLElement).blur();
  await user.keyboard('gf');
  expect(typed).toHaveBeenCalledTimes(1);
});

test('a second registration of the same keys throws a shortcut-conflict', () => {
  function Twice() {
    const registry = useShortcutRegistry('other');
    useShortcut(registry, { id: 'a', keys: 'Mod+K', label: 'A', run: () => {} });
    useShortcut(registry, { id: 'b', keys: 'Ctrl+K', label: 'B', run: () => {} });
    return null;
  }
  const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
  expect(() => render(<Twice />)).toThrow(/conflicts/);
  spy.mockRestore();
});

const answer = async (q: string): Promise<PaletteSection[]> => [{ id: 'items', title: 'Items', items: [{ id: `x-${q}`, label: `Item about ${q}`, section: 'items' }] }];

test('a render with a new search function neither loses the running search nor its rows', async () => {
  const user = userEvent.setup();
  const { rerender } = render(<Host search={(q) => answer(q)} debounceMs={50} />);
  const dialog = await open(user);
  await user.type(within(dialog).getByRole('searchbox'), 'zz');
  rerender(<Host search={(q) => answer(q)} debounceMs={50} />);
  expect(await within(dialog).findByRole('option', { name: /Item about zz/ })).toBeInTheDocument();
  rerender(<Host search={(q) => answer(q)} debounceMs={50} />);
  expect(within(dialog).getByRole('option', { name: /Item about zz/ })).toBeInTheDocument();
});

test('the newest search function answers the next key', async () => {
  const user = userEvent.setup();
  const first = vi.fn(answer);
  const second = vi.fn(answer);
  const { rerender } = render(<Host search={first} debounceMs={0} />);
  const dialog = await open(user);
  await user.type(within(dialog).getByRole('searchbox'), 'a');
  await within(dialog).findByRole('option', { name: /Item about a/ });
  rerender(<Host search={second} debounceMs={0} />);
  await user.type(within(dialog).getByRole('searchbox'), 'b');
  await within(dialog).findByRole('option', { name: /Item about ab/ });
  expect(second).toHaveBeenCalledWith('ab', expect.any(AbortSignal));
  expect(first).toHaveBeenCalledTimes(1);
});

test('a server search works in StrictMode', async () => {
  const user = userEvent.setup();
  render(
    <StrictMode>
      <Host search={answer} debounceMs={0} />
    </StrictMode>,
  );
  const dialog = await open(user);
  await user.type(within(dialog).getByRole('searchbox'), 'zz');
  expect(await within(dialog).findByRole('option', { name: /Item about zz/ })).toBeInTheDocument();
});

test('a palette that goes away aborts its search', async () => {
  const user = userEvent.setup();
  let signal: AbortSignal | undefined;
  const { unmount } = render(
    <Host
      search={(_q, s) => {
        signal = s;
        return new Promise(() => {});
      }}
      debounceMs={0}
    />,
  );
  const dialog = await open(user);
  await user.type(within(dialog).getByRole('searchbox'), 'z');
  await waitFor(() => expect(signal).toBeDefined());
  unmount();
  expect(signal?.aborted).toBe(true);
});

test('the status never says No match for a search that has not answered', async () => {
  const user = userEvent.setup();
  render(<Host sections={[]} search={answer} debounceMs={20} />);
  const status = within(await open(user)).getByRole('status');
  const said: string[] = [];
  const observer = new MutationObserver((records) => {
    for (const record of records) {
      if (record.oldValue) said.push(record.oldValue);
      for (const node of record.addedNodes) said.push(node.textContent ?? '');
    }
    said.push(status.textContent ?? '');
  });
  observer.observe(status, { childList: true, characterData: true, characterDataOldValue: true, subtree: true });
  await user.type(screen.getByRole('searchbox'), 'z');
  await screen.findByRole('option', { name: /Item about z/ });
  observer.disconnect();
  expect(said).toContain('Searching');
  expect(said).not.toContain('No match');
});

test.each([{ isComposing: true }, { keyCode: 229 }])('Escape during composition leaves the query intact (%o)', async (composition) => {
  const user = userEvent.setup();
  render(<Host />);
  const dialog = await open(user);
  const input = within(dialog).getByRole('searchbox');
  await user.type(input, 're');
  const escapeKey = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true, ...composition });
  await act(async () => {
    input.dispatchEvent(escapeKey);
  });
  expect(escapeKey.defaultPrevented).toBe(false);
  expect(dialog).toBeInTheDocument();
  expect(input).toHaveValue('re');
});
