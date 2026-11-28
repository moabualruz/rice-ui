import { fireEvent, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

import { PagedList, VirtualList } from './VirtualList';

test('shows rows and loads the next page only from the accessible footer action', async () => {
  const loadNextPage = jest.fn();
  const items = [
    { id: 'one', label: 'One' },
    { id: 'two', label: 'Two' },
  ];
  await render(
    <VirtualList
      items={items}
      accessibilityLabel="Inventory"
      getItemId={(item) => item.id}
      renderItem={(item) => <Text>{item.label}</Text>}
      hasNextPage
      autoLoadNextPage={false}
      onLoadNextPage={loadNextPage}
    />,
  );
  expect(screen.getByText('One')).toBeOnTheScreen();
  expect(screen.getByText('Two')).toBeOnTheScreen();
  fireEvent.press(screen.getByRole('button', { name: 'Load more' }));
  expect(loadNextPage).toHaveBeenCalledTimes(1);
});

test('announces the terminal state only after a successful initial load', async () => {
  const props = {
    items: [] as { id: string; label: string }[],
    accessibilityLabel: 'Inventory',
    getItemId: (item: { id: string }) => item.id,
    renderItem: (item: { label: string }) => <Text>{item.label}</Text>,
    hasNextPage: false,
    onLoadNextPage: jest.fn(),
  };
  const view = await render(<VirtualList {...props} />);
  expect(screen.queryByText('All results loaded')).toBeNull();

  await view.rerender(<VirtualList {...props} hasLoadedSuccessfully />);
  expect(screen.getByText('All results loaded')).toBeOnTheScreen();

  await view.rerender(<VirtualList {...props} hasLoadedSuccessfully nextPageError="Page failed" />);
  expect(screen.queryByText('All results loaded')).toBeNull();

  await view.rerender(<VirtualList {...props} />);
  expect(screen.queryByText('All results loaded')).toBeNull();
});

test('shows retry and end states without triggering an automatic retry', async () => {
  const loadNextPage = jest.fn();
  await render(
    <VirtualList
      items={[{ id: 'one', label: 'One' }]}
      accessibilityLabel="Inventory"
      getItemId={(item) => item.id}
      renderItem={(item) => <Text>{item.label}</Text>}
      hasNextPage
      nextPageError="Page failed"
      onLoadNextPage={loadNextPage}
    />,
  );
  expect(screen.getByRole('alert')).toHaveTextContent('Page failed');
  expect(loadNextPage).not.toHaveBeenCalled();
  fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
  expect(loadNextPage).toHaveBeenCalledTimes(1);
});

test('PagedList is the deprecated alias of VirtualList, kept for a product that pins it', () => {
  expect(PagedList).toBe(VirtualList);
});
