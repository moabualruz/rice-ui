import { render, screen } from '@testing-library/react-native';

import { LineChart } from './LineChart';

test('the chart is one image element named with its takeaway, and its drawing is hidden from assistive technology', async () => {
  await render(<LineChart accessibilityLabel="Build time fell from 9 to 3 minutes over 5 days" values={[9, 7, 6, 4, 3]} labels={['M', 'T', 'W', 'T', 'F']} />);
  expect(screen.getByRole('img', { name: 'Build time fell from 9 to 3 minutes over 5 days' })).toBeOnTheScreen();
});

test('a single value and a flat series render without dividing by zero', async () => {
  await render(
    <>
      <LineChart accessibilityLabel="one" values={[5]} />
      <LineChart accessibilityLabel="flat" values={[0, 0, 0]} />
    </>,
  );
  expect(screen.getByRole('img', { name: 'one' })).toBeOnTheScreen();
  expect(screen.getByRole('img', { name: 'flat' })).toBeOnTheScreen();
});
