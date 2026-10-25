import { createEvent, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';

import { VirtualList } from './VirtualList';

const offsetHeight = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetHeight')?.get;
const clientHeight = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'clientHeight')?.get;

function mockVirtualListDimensions() {
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (this: HTMLElement) {
    if (this.dataset.testid === 'virtual-list') return 360;
    if (this.tagName === 'LI') return 36;
    return offsetHeight?.call(this) ?? 0;
  });
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(function (this: HTMLElement) {
    return this.dataset.testid === 'virtual-list' ? 360 : (clientHeight?.call(this) ?? 0);
  });
}

afterEach(() => vi.restoreAllMocks());

test('an empty list keeps its container keyboard focusable', () => {
  const items: { id: string; label: string }[] = [];
  render(
    <VirtualList
      items={items}
      accessibilityLabel="Empty inventory"
      getItemKey={(item) => item.id}
      renderItem={(item) => item.label}
      testId="virtual-list"
    />,
  );
  expect(screen.getByTestId('virtual-list')).toHaveAttribute('tabindex', '0');
  expect(screen.getByRole('list', { name: 'Empty inventory' })).toBeEmptyDOMElement();
});

test('keyboard navigation ignores other keys and clamps at the first and last row', async () => {
  mockVirtualListDimensions();
  const items = Array.from({ length: 3 }, (_, index) => ({ id: `row-${index}`, label: `Synthetic row ${index}` }));
  render(
    <div style={{ height: 360 }}>
      <VirtualList
        items={items}
        accessibilityLabel="Synthetic inventory"
        getItemKey={(item) => item.id}
        renderItem={(item) => <button type="button">{item.label}</button>}
        testId="virtual-list"
        initialRect={{ width: 0, height: 360 }}
      />
    </div>,
  );
  const rows = await screen.findAllByRole('listitem');
  const unrelatedKey = createEvent.keyDown(rows[0], { key: 'Enter', cancelable: true });
  fireEvent(rows[0], unrelatedKey);
  expect(unrelatedKey.defaultPrevented).toBe(false);

  fireEvent.keyDown(rows[0], { key: 'ArrowUp' });
  await waitFor(() => expect(rows[0]).toHaveFocus());

  fireEvent.keyDown(rows[2], { key: 'ArrowDown' });
  await waitFor(() => expect(rows[2]).toHaveFocus());
});

test('filtering out the focused item leaves the first remaining row keyboard reachable', async () => {
  mockVirtualListDimensions();
  const items = Array.from({ length: 4 }, (_, index) => ({ id: `row-${index}`, label: `Synthetic row ${index}` }));
  const { rerender } = render(
    <div style={{ height: 360 }}>
      <VirtualList
        items={items}
        accessibilityLabel="Synthetic inventory"
        getItemKey={(item) => item.id}
        renderItem={(item) => <button type="button">{item.label}</button>}
        testId="virtual-list"
        initialRect={{ width: 0, height: 360 }}
      />
    </div>,
  );
  const focusedRow = (await screen.findByRole('button', { name: 'Synthetic row 2' })).closest('li');
  if (!focusedRow) throw new Error('focused row is missing its list item');
  fireEvent.focus(focusedRow);
  rerender(
    <div style={{ height: 360 }}>
      <VirtualList
        items={[items[0]]}
        accessibilityLabel="Synthetic inventory"
        getItemKey={(item) => item.id}
        renderItem={(item) => <button type="button">{item.label}</button>}
        testId="virtual-list"
        initialRect={{ width: 0, height: 360 }}
      />
    </div>,
  );
  expect((await screen.findByRole('button', { name: 'Synthetic row 0' })).closest('li')).toHaveAttribute('tabindex', '0');
});

test('a large list uses stable item keys and mounts a viewport-sized window with accessible positions', async () => {
  mockVirtualListDimensions();
  const items = Array.from({ length: 10_000 }, (_, index) => ({ id: `row-${index}`, label: `Synthetic row ${index}` }));
  render(
    <div style={{ height: 360 }}>
      <VirtualList
        items={items}
        accessibilityLabel="Synthetic inventory"
        getItemKey={(item) => item.id}
        renderItem={(item) => <button type="button">{item.label}</button>}
        estimateSize={36}
        overscan={3}
        testId="virtual-list"
        initialRect={{ width: 0, height: 360 }}
      />
    </div>,
  );
  expect(screen.getByRole('list', { name: 'Synthetic inventory' })).toBeInTheDocument();
  expect(await screen.findByText('Synthetic row 0')).toBeInTheDocument();
  expect(screen.getAllByRole('listitem').length).toBeLessThan(30);
  expect(screen.queryByText('Synthetic row 9999')).not.toBeInTheDocument();
  expect(screen.getAllByRole('listitem')[0]).toHaveAttribute('aria-posinset', '1');
  fireEvent.keyDown(screen.getAllByRole('listitem')[0], { key: 'ArrowDown' });
  await waitFor(() => expect(screen.getByText('Synthetic row 1').closest('li')).toHaveFocus());
});

test('scrolling past the active row makes the first visible row keyboard reachable', async () => {
  mockVirtualListDimensions();
  const items = Array.from({ length: 100 }, (_, index) => ({ id: `row-${index}`, label: `Synthetic row ${index}` }));
  render(
    <div style={{ height: 360 }}>
      <VirtualList
        items={items}
        accessibilityLabel="Synthetic inventory"
        getItemKey={(item) => item.id}
        renderItem={(item) => <button type="button">{item.label}</button>}
        estimateSize={36}
        overscan={3}
        testId="virtual-list"
        initialRect={{ width: 0, height: 360 }}
      />
    </div>,
  );
  const list = screen.getByTestId('virtual-list');
  list.scrollTop = 360;
  fireEvent.scroll(list);
  await waitFor(() => expect(screen.queryByText('Synthetic row 0')).not.toBeInTheDocument());
  await waitFor(() => expect(screen.getAllByRole('listitem')[0]).toHaveAttribute('tabindex', '0'));
});
