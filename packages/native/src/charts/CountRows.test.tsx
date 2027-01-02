import { render, screen } from '@testing-library/react-native';
import { CountRows, type CountRowsProps, I18nProvider } from '../index';

test('RTL rows expose the same ordered counts and max-relative lengths as web', async () => {
  const props: CountRowsProps = {
    rows: [
      { label: 'فتح', count: 2 },
      { label: 'غلق', count: 8 },
    ],
    format: (n) => (n === 2 ? '٢' : '٨'),
  };
  const { rerender, toJSON } = await render(
    <I18nProvider locale="ar">
      <CountRows {...props} />
    </I18nProvider>,
  );
  expect(screen.getByTestId('count-rows')).toHaveStyle({ direction: 'rtl' });
  expect(screen.getAllByLabelText(/: /).map((row) => row.props.accessibilityLabel)).toEqual(['فتح: ٢', 'غلق: ٨']);
  for (const text of ['فتح', '٢', 'غلق', '٨']) expect(screen.getByText(text)).toBeOnTheScreen();
  const fills = screen.getAllByTestId('count-fill');
  expect(fills[0]).toHaveStyle({ width: '25%' });
  expect(fills[1]).toHaveStyle({ width: '100%' });
  await rerender(<CountRows rows={[{ label: 'None', count: 0 }]} />);
  expect(screen.getByLabelText('None: 0')).toBeOnTheScreen();
  expect(screen.getByTestId('count-fill')).toHaveStyle({ width: '0%' });
  await rerender(<CountRows rows={[]} />);
  expect(toJSON()).toBeNull();
});
