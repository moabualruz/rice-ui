import { render, screen } from '@testing-library/react';
import { expect, test } from 'vitest';
import { CountRows, type CountRowsProps, I18nProvider } from '../index';
import { a11yViolations } from '../test/axe';

test('localized visible values and row names agree; lengths use the maximum', async () => {
  const props: CountRowsProps = {
    rows: [
      { label: 'فتح', count: 2 },
      { label: 'غلق', count: 8 },
    ],
    format: (n) => (n === 2 ? '٢' : '٨'),
  };
  const { container, rerender } = render(
    <I18nProvider locale="ar">
      <CountRows {...props} />
    </I18nProvider>,
  );
  const rows = screen.getAllByRole('img');
  expect(rows.map((row) => row.getAttribute('aria-label'))).toEqual(['فتح: ٢', 'غلق: ٨']);
  expect(screen.getByText('فتح').closest('[dir="rtl"]')).not.toBeNull();
  expect(screen.getByText('٢')).toBeVisible();
  expect(screen.getByText('٨')).toBeVisible();
  expect(rows.map((row) => row.querySelector<HTMLElement>('[data-fill]')?.style.width)).toEqual(['25%', '100%']);
  expect(await a11yViolations()).toEqual([]);
  rerender(<CountRows rows={[{ label: 'None', count: 0 }]} />);
  expect(screen.getByRole('img', { name: 'None: 0' }).querySelector<HTMLElement>('[data-fill]')?.style.width).toBe('0%');
  rerender(<CountRows rows={[]} />);
  expect(container.firstChild).toBeNull();
});
