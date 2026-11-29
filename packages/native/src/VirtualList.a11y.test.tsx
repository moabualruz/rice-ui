import { act, render, screen } from '@testing-library/react-native';
import { Text, View } from 'react-native';

import { VirtualList } from './VirtualList';

type Reported = { onViewableItemsChanged?: (info: { viewableItems: { index: number | null }[] }) => void };
const mockReported: Reported = {};
let mockWindowStart = 0;
const mockWindowSize = 12;
jest.mock('@shopify/flash-list', () => ({
  FlashList: (props: { data: unknown[]; renderItem: (args: { item: unknown; index: number }) => unknown; onViewableItemsChanged: Reported['onViewableItemsChanged'] }) => {
    const { View } = require('react-native');
    const { Fragment } = require('react');
    mockReported.onViewableItemsChanged = props.onViewableItemsChanged;
    return (
      <View testID="paged-list-window">
        {props.data.slice(mockWindowStart, mockWindowStart + mockWindowSize).map((item, offset) => {
          const index = mockWindowStart + offset;
          return <Fragment key={(item as { id: string }).id}>{props.renderItem({ item, index })}</Fragment>;
        })}
      </View>
    );
  },
}));

type Host = { props: Record<string, unknown>; parent: Host | null };
const row = (index: number) => {
  let node = screen.getByTestId(`paged-row-asset-${index}`, { includeHiddenElements: true }) as unknown as Host;
  while (node && node.props.accessibilityElementsHidden === undefined) node = node.parent as Host;
  if (!node) throw new Error(`no accessible row wrapper for asset ${index}`);
  return node;
};

beforeEach(() => {
  mockWindowStart = 0;
});

test('bounds a large variable-height window and hides recycled rows outside the viewable range', async () => {
  const items = Array.from({ length: 10_000 }, (_, index) => ({ id: `asset-${index}`, height: index % 2 === 0 ? 36 : 80 }));
  const view = await render(
    <VirtualList
      items={items}
      accessibilityLabel="Inventory"
      getItemId={(item) => item.id}
      renderItem={(item) => (
        <View testID={`paged-row-${item.id}`} style={{ height: item.height }}>
          <Text>{item.id}</Text>
        </View>
      )}
      hasNextPage
      autoLoadNextPage={false}
      onLoadNextPage={() => {}}
    />,
  );

  expect(screen.getAllByTestId(/^paged-row-/)).toHaveLength(mockWindowSize);
  expect(screen.queryByText('asset-9999')).toBeNull();
  expect(screen.getByTestId('paged-row-asset-0')).toHaveStyle({ height: 36 });
  expect(screen.getByTestId('paged-row-asset-1')).toHaveStyle({ height: 80 });
  await act(async () => mockReported.onViewableItemsChanged?.({ viewableItems: [{ index: 4 }, { index: 5 }, { index: 6 }] }));
  expect(row(0).props.accessibilityElementsHidden).toBe(true);
  expect(row(3).props.accessibilityElementsHidden).toBe(false);
  expect(row(8).props.importantForAccessibility).toBe('no-hide-descendants');
  expect(row(5).props.importantForAccessibility).toBe('auto');

  mockWindowStart = 1_000;
  await view.rerender(
    <VirtualList
      items={items}
      accessibilityLabel="Inventory"
      getItemId={(item) => item.id}
      renderItem={(item) => (
        <View testID={`paged-row-${item.id}`} style={{ height: item.height }}>
          <Text>{item.id}</Text>
        </View>
      )}
      hasNextPage
      autoLoadNextPage={false}
      onLoadNextPage={() => {}}
    />,
  );
  await act(async () => mockReported.onViewableItemsChanged?.({ viewableItems: [{ index: 1_004 }, { index: 1_005 }, { index: 1_006 }] }));
  expect(screen.getAllByTestId(/^paged-row-/, { includeHiddenElements: true })).toHaveLength(mockWindowSize);
  expect(screen.getByText('asset-1000', { includeHiddenElements: true })).toBeTruthy();
  expect(screen.queryByText('asset-0', { includeHiddenElements: true })).toBeNull();
  expect(row(1_000).props.accessibilityElementsHidden).toBe(true);
  expect(row(1_003).props.accessibilityElementsHidden).toBe(false);
});
