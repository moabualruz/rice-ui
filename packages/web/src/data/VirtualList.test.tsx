import { createEvent, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { VirtualList } from './VirtualList';
import { mockVirtualListDimensions } from './VirtualList.test-utils';

afterEach(() => vi.restoreAllMocks());

test('the virtual list dimension mock preserves fallback DOM measurements', () => {
  mockVirtualListDimensions('virtual-list');
  const element = document.createElement('div');
  expect(element.offsetHeight).toBe(0);
  expect(element.clientHeight).toBe(0);
  expect(element.getBoundingClientRect()).toMatchObject({ width: 0, height: 0 });
});

test('an empty list keeps its container keyboard focusable', () => {
  const items: { id: string; label: string }[] = [];
  render(<VirtualList items={items} accessibilityLabel="Empty inventory" getItemKey={(item) => item.id} renderItem={(item) => item.label} testId="virtual-list" />);
  expect(screen.getByTestId('virtual-list')).toHaveAttribute('tabindex', '0');
  expect(screen.getByRole('list', { name: 'Empty inventory' })).toBeEmptyDOMElement();
});

test('keyboard navigation ignores other keys and clamps at the first and last row', async () => {
  mockVirtualListDimensions('virtual-list');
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

test('ArrowDown inside an editable child remains available to the editor', async () => {
  mockVirtualListDimensions('virtual-list');
  const items = [
    { id: 'row-0', label: 'Synthetic row 0' },
    { id: 'row-1', label: 'Synthetic row 1' },
  ];
  render(
    <div style={{ height: 360 }}>
      <VirtualList
        items={items}
        accessibilityLabel="Synthetic inventory"
        getItemKey={(item) => item.id}
        renderItem={(item) => <input aria-label={item.label} />}
        testId="virtual-list"
        initialRect={{ width: 0, height: 360 }}
      />
    </div>,
  );
  const editor = await screen.findByRole('textbox', { name: 'Synthetic row 0' });
  editor.focus();
  const arrowDown = createEvent.keyDown(editor, { key: 'ArrowDown', cancelable: true });
  fireEvent(editor, arrowDown);
  expect(arrowDown.defaultPrevented).toBe(false);
  expect(editor).toHaveFocus();
});

test('a child-prevented arrow key does not move list focus', async () => {
  mockVirtualListDimensions('virtual-list');
  const items = [
    { id: 'row-0', label: 'Synthetic row 0' },
    { id: 'row-1', label: 'Synthetic row 1' },
  ];
  render(
    <div style={{ height: 360 }}>
      <VirtualList
        items={items}
        accessibilityLabel="Synthetic inventory"
        getItemKey={(item) => item.id}
        renderItem={(item) => (
          <button type="button" onKeyDown={(event) => event.preventDefault()}>
            {item.label}
          </button>
        )}
        testId="virtual-list"
        initialRect={{ width: 0, height: 360 }}
      />
    </div>,
  );
  const child = await screen.findByText('Synthetic row 0');
  child.focus();
  const arrowDown = createEvent.keyDown(child, { key: 'ArrowDown', cancelable: true });
  fireEvent(child, arrowDown);
  expect(arrowDown.defaultPrevented).toBe(true);
  expect(child).toHaveFocus();
});

test('filtering out the focused item leaves the first remaining row keyboard reachable', async () => {
  mockVirtualListDimensions('virtual-list');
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
  focusedRow.focus();
  expect(focusedRow).toHaveFocus();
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
  const remainingRow = (await screen.findByRole('button', { name: 'Synthetic row 0' })).closest('li');
  expect(remainingRow).toHaveAttribute('tabindex', '0');
  await waitFor(() => expect(remainingRow).toHaveFocus());
});

test('a large list uses stable item keys and mounts a viewport-sized window with accessible positions', async () => {
  mockVirtualListDimensions('virtual-list');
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

test('a large variable-height list measures rows and keeps its mounted window bounded while scrolling', async () => {
  const heights = Array.from({ length: 10_000 }, (_, index) => [60, 84, 42][index % 3] as number);
  mockVirtualListDimensions('variable-height-list', (index) => heights[index] ?? 48);
  const items = heights.map((height, index) => ({ id: `variable-${index}`, label: `Variable row ${index}`, height }));
  render(
    <div style={{ height: 360 }}>
      <VirtualList
        items={items}
        accessibilityLabel="Variable-height inventory"
        getItemKey={(item) => item.id}
        renderItem={(item) => <div style={{ height: item.height }}>{item.label}</div>}
        estimateSize={48}
        overscan={3}
        testId="variable-height-list"
        initialRect={{ width: 600, height: 360 }}
      />
    </div>,
  );
  const list = screen.getByTestId('variable-height-list');
  expect(await screen.findByText('Variable row 0')).toBeInTheDocument();
  await waitFor(() => expect(list.querySelector('[data-index="1"]')).toHaveStyle({ transform: 'translateY(60px)' }));
  expect(list.querySelectorAll('li').length).toBeLessThan(30);
  expect(screen.queryByText('Variable row 9999')).not.toBeInTheDocument();

  list.scrollTop = 360;
  fireEvent.scroll(list);
  await waitFor(() => expect(list.querySelector('[data-index="0"]')).toBeNull());
  expect(list.querySelectorAll('li').length).toBeLessThan(30);
  expect(screen.queryByText('Variable row 9999')).not.toBeInTheDocument();
});

test('scrolling past a focused virtual row transfers focus to a mounted row', async () => {
  mockVirtualListDimensions('virtual-list');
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
  const initialRow = list.querySelector<HTMLElement>('[data-index="0"]');
  if (!initialRow) throw new Error('initial virtual row is missing');
  initialRow.focus();
  expect(initialRow).toHaveFocus();
  list.scrollTop = 360;
  fireEvent.scroll(list);
  await waitFor(() => expect(screen.queryByText('Synthetic row 0')).not.toBeInTheDocument());
  await waitFor(() => expect(list.querySelector<HTMLElement>('[tabindex="0"]')).toHaveFocus());
});
