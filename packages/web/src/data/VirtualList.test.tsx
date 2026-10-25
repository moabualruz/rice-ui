import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { expect, test } from 'vitest';

import { VirtualList } from './VirtualList';

test('a large list uses stable item keys and mounts a viewport-sized window with accessible positions', async () => {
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
      />
    </div>,
  );
  expect(screen.getByRole('list', { name: 'Synthetic inventory' })).toBeInTheDocument();
  expect(screen.getByText('Synthetic row 0')).toBeInTheDocument();
  expect(screen.getAllByRole('listitem').length).toBeLessThan(30);
  expect(screen.queryByText('Synthetic row 9999')).not.toBeInTheDocument();
  expect(screen.getAllByRole('listitem')[0]).toHaveAttribute('aria-posinset', '1');
  fireEvent.keyDown(screen.getAllByRole('listitem')[0], { key: 'ArrowDown' });
  await waitFor(() => expect(screen.getByRole('listitem', { name: /Synthetic row 1/ })).toHaveFocus());
});
