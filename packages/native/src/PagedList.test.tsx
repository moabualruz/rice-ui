import { fireEvent, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

import { PagedList } from './PagedList';

test('shows rows and loads the next page only from the accessible footer action', async () => {
  const loadNextPage = jest.fn();
  const items = [
    { id: 'one', label: 'One' },
    { id: 'two', label: 'Two' },
  ];
  await render(
    <PagedList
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

test('shows retry and end states without triggering an automatic retry', async () => {
  const loadNextPage = jest.fn();
  await render(
    <PagedList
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
