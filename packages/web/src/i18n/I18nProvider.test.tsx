import { pageWindow } from '@moabualruz/rice-ui-core/data';
import { render, screen } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { useLocale } from 'react-aria-components';
import { expect, expectTypeOf, test } from 'vitest';
import type { I18nProviderProps, PaginationProps } from '..';
import { Dialog } from '../aria/Dialog';
import { Pagination } from '../data/Pagination';
import { a11yViolations } from '../test/axe';
import { ariaLocale, I18nProvider } from './I18nProvider';

// The reference example of the kit i18n and RTL contract (docs/i18n.md): Pagination takes its words from the product
// catalog and mirrors inside an Arabic provider; a labels prop still wins.
const arabic = { 'pagination.name': 'التنقل بين الصفحات', 'pagination.previous': 'الصفحة السابقة', 'pagination.next': 'الصفحة التالية' };
const page = pageWindow({ page: 2, pageSize: 10, total: { state: 'observed', value: 30 }, loaded: 10 });

test('the renderers take exactly the shared contract props', () => {
  expectTypeOf<ComponentProps<typeof Pagination>>().toEqualTypeOf<PaginationProps>();
  expectTypeOf<ComponentProps<typeof I18nProvider>>().toEqualTypeOf<I18nProviderProps>();
});

test('inside an Arabic provider Pagination speaks the product catalog and its subtree is right to left', async () => {
  const { container } = render(
    <I18nProvider locale="ar" messages={arabic}>
      <Pagination window={page} onPrevious={() => {}} onNext={() => {}} />
    </I18nProvider>,
  );
  const nav = screen.getByRole('navigation', { name: arabic['pagination.name'] });
  expect(screen.getByRole('button', { name: arabic['pagination.previous'] })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: arabic['pagination.next'] })).toBeInTheDocument();
  expect(nav.closest('[dir]')).toHaveAttribute('dir', 'rtl');
  expect(nav.closest('[lang]')).toHaveAttribute('lang', 'ar');
  expect(await a11yViolations(container)).toEqual([]);
});

test('a labels prop wins over the catalog, a missing key falls back to English, and direction can be forced', () => {
  render(
    <I18nProvider locale="en" direction="rtl" messages={{ 'pagination.next': 'Onward' }}>
      <Pagination window={page} onPrevious={() => {}} onNext={() => {}} labels={{ previous: 'Back' }} />
    </I18nProvider>,
  );
  expect(screen.getByRole('button', { name: 'Back' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Onward' })).toBeInTheDocument();
  const nav = screen.getByRole('navigation', { name: 'Pagination' });
  expect(nav.closest('[dir]')).toHaveAttribute('dir', 'rtl');
});

test('without a provider Pagination keeps its English defaults and sets no direction', () => {
  render(<Pagination window={page} onPrevious={() => {}} onNext={() => {}} />);
  const nav = screen.getByRole('navigation', { name: 'Pagination' });
  expect(screen.getByRole('button', { name: 'Next page' })).toBeInTheDocument();
  expect(nav.closest('[dir]')).toBeNull();
});

test('an overlay portals into the provider, so it inherits dir and lang instead of landing on document.body', async () => {
  render(
    <I18nProvider locale="ar" messages={arabic}>
      <Dialog title="تفاصيل" defaultOpen trigger={<button type="button">فتح</button>}>
        <p>المحتوى</p>
      </Dialog>
    </I18nProvider>,
  );
  const dialog = await screen.findByRole('dialog', { name: 'تفاصيل' });
  expect(dialog.closest('[dir]')).toHaveAttribute('dir', 'rtl');
  expect(dialog.closest('[lang]')).toHaveAttribute('lang', 'ar');
});

test('a forced direction reaches React Aria through a script subtag; a matching locale passes through', () => {
  expect(ariaLocale('en-US', 'ltr')).toBe('en-US');
  expect(ariaLocale('ar', 'rtl')).toBe('ar');
  expect(ariaLocale('en-US', 'rtl')).toBe('en-Arab-US');
  expect(ariaLocale('ar-EG', 'ltr')).toBe('ar-Latn-EG');
  expect(ariaLocale('not a locale', 'rtl')).toBe('ar');
  expect(ariaLocale('not a locale', 'ltr')).toBe('en');
  function Probe() {
    const { direction, locale } = useLocale();
    return <output>{`${direction} ${locale}`}</output>;
  }
  render(
    <I18nProvider locale="en" direction="rtl">
      <Probe />
    </I18nProvider>,
  );
  expect(screen.getByText('rtl en-Arab')).toBeInTheDocument();
});
