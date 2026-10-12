import { fireEvent, render, screen } from '@testing-library/react-native';

import { DataList, listColumnHelper } from './DataList';

// FlashList recycles views and positions them absolutely, so the host tree order is not the visual order.
// This file swaps in a plain ordered list to assert the order TanStack Table produces; the real FlashList
// renders in DataList.test.tsx and on the simulator and emulator.
jest.mock('@shopify/flash-list', () => ({
  FlashList: ({ data, renderItem }: { data: unknown[]; renderItem: (a: { item: unknown; index: number }) => unknown }) => {
    const { View } = require('react-native');
    const { Fragment } = require('react');
    return (
      <View>
        {data.map((item, index) => (
          <Fragment key={(item as { id: string }).id}>{renderItem({ item, index })}</Fragment>
        ))}
      </View>
    );
  },
}));

type Run = { id: string; name: string; ms: number };
const rows: Run[] = [
  { id: 'a', name: 'build', ms: 420 },
  { id: 'b', name: 'lint', ms: 90 },
  { id: 'c', name: 'deploy', ms: 1300 },
];
const h = listColumnHelper<Run>();
const columns = h.columns([h.accessor('name', { header: 'Name', sortFn: 'text' }), h.accessor('ms', { header: 'Duration' })]);
const names = () => screen.getAllByText(/^(build|lint|deploy)$/).map((n) => n.props.children);

test('pressing a sortable header sorts the rows and sets aria-sort; pressing again reverses', async () => {
  await render(<DataList accessibilityLabel="Runs" data={rows} columns={columns} getRowId={(r) => r.id} />);
  await fireEvent.press(screen.getByRole('columnheader', { name: 'Name' }));
  expect(screen.getByRole('columnheader', { name: /Name/ }).props['aria-sort']).toBe('ascending');
  expect(names()).toEqual(['build', 'deploy', 'lint']);
  await fireEvent.press(screen.getByRole('columnheader', { name: /Name/ }));
  expect(screen.getByRole('columnheader', { name: /Name/ }).props['aria-sort']).toBe('descending');
  expect(names()).toEqual(['lint', 'deploy', 'build']);
});
