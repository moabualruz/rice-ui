import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, test, vi } from 'vitest';

import { I18nProvider } from '../i18n';
import { a11yViolations } from '../test/axe';
import { LocaleSwitcher } from './LocaleSwitcher';
import { navigation } from './shared';

afterEach(() => vi.restoreAllMocks());

const locales = [
  { tag: 'en', label: 'English', href: '/login?kc_locale=en' },
  { tag: 'de', label: 'Deutsch', href: '/login?kc_locale=de' },
  { tag: 'ar', label: 'العربية' },
];

test('choosing a language with an href navigates; one without calls onSelect; the current one does nothing', async () => {
  const user = userEvent.setup();
  const assign = vi.spyOn(navigation, 'assign').mockImplementation(() => {});
  const onSelect = vi.fn();
  render(<LocaleSwitcher locales={locales} current="en" onSelect={onSelect} testID="locale" />);
  expect(screen.getByTestId('locale')).toBeInTheDocument();
  const trigger = screen.getByRole('button', { name: /Language/ });
  expect(trigger).toHaveTextContent('English');
  await user.click(trigger);
  await user.click(screen.getByRole('option', { name: 'Deutsch' }));
  expect(assign).toHaveBeenCalledWith('/login?kc_locale=de');
  await user.click(screen.getByRole('button', { name: /Language/ }));
  await user.click(screen.getByRole('option', { name: 'العربية' }));
  expect(onSelect).toHaveBeenCalledWith('ar');
  await user.click(screen.getByRole('button', { name: /Language/ }));
  await user.click(screen.getByRole('option', { name: 'English' }));
  expect(assign).toHaveBeenCalledTimes(1);
  expect(onSelect).toHaveBeenCalledTimes(1);
  expect(await a11yViolations()).toEqual([]);
});

test('fewer than two locales render nothing', () => {
  const { container } = render(<LocaleSwitcher locales={[{ tag: 'en', label: 'English' }]} current="en" />);
  expect(container).toBeEmptyDOMElement();
});

test('the label comes from the Arabic catalog or labels and the switcher mirrors', () => {
  const { rerender } = render(
    <I18nProvider locale="ar" messages={{ 'localeSwitcher.label': 'اللغة' }}>
      <LocaleSwitcher locales={locales} current="ar" testID="locale" />
    </I18nProvider>,
  );
  expect(screen.getByRole('button', { name: /اللغة/ })).toBeInTheDocument();
  expect(screen.getByTestId('locale').closest('[dir]')).toHaveAttribute('dir', 'rtl');
  rerender(
    <I18nProvider locale="ar">
      <LocaleSwitcher locales={locales} current="ar" labels={{ label: 'لغة الواجهة' }} />
    </I18nProvider>,
  );
  expect(screen.getByRole('button', { name: /لغة الواجهة/ })).toBeInTheDocument();
});

test('navigation.assign hands the URL to the browser', () => {
  const assign = vi.fn();
  vi.spyOn(window, 'location', 'get').mockReturnValue({ ...window.location, assign } as Location);
  navigation.assign('/somewhere');
  expect(assign).toHaveBeenCalledWith('/somewhere');
});
