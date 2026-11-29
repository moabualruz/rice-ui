import { pageWindow } from '@moabualruz/rice-ui-core/data';
import { render, screen } from '@testing-library/react-native';
import type { ComponentProps } from 'react';
import { StyleSheet } from 'react-native';

import { Pagination } from './data/Pagination';
import { I18nProvider } from './I18nProvider';
import type { I18nProviderProps, PaginationProps } from './index';

// The reference example of the kit i18n and RTL contract on native (docs/i18n.md), the same scenarios as the web test.
const arabic = { 'pagination.name': 'التنقل بين الصفحات', 'pagination.previous': 'الصفحة السابقة', 'pagination.next': 'الصفحة التالية' };
const page = pageWindow({ page: 2, pageSize: 10, total: { state: 'observed', value: 30 }, loaded: 10 });
const directionOf = (testID: string) => StyleSheet.flatten(screen.getByTestId(testID).props.style).direction;

// Compile-time: the renderers take exactly the shared contract props (tsc fails on drift).
type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;
const sameProps: [Equal<ComponentProps<typeof Pagination>, PaginationProps>, Equal<ComponentProps<typeof I18nProvider>, I18nProviderProps>] = [true, true];

test('the renderers take exactly the shared contract props', () => {
  expect(sameProps).toEqual([true, true]);
});

test('inside an Arabic provider Pagination speaks the product catalog and lays out right to left', async () => {
  await render(
    <I18nProvider locale="ar" messages={arabic}>
      <Pagination window={page} onPrevious={() => {}} onNext={() => {}} />
    </I18nProvider>,
  );
  expect(screen.getByLabelText(arabic['pagination.name'])).toBeTruthy();
  expect(screen.getByRole('button', { name: arabic['pagination.previous'] })).toBeTruthy();
  expect(screen.getByRole('button', { name: arabic['pagination.next'] })).toBeTruthy();
  expect(directionOf('pagination')).toBe('rtl');
});

test('a labels prop wins over the catalog, a missing key falls back to English, and direction can be forced', async () => {
  await render(
    <I18nProvider locale="en" direction="rtl" messages={{ 'pagination.next': 'Onward' }}>
      <Pagination window={page} onPrevious={() => {}} onNext={() => {}} labels={{ previous: 'Back' }} />
    </I18nProvider>,
  );
  expect(screen.getByRole('button', { name: 'Back' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Onward' })).toBeTruthy();
  expect(screen.getByLabelText('Pagination')).toBeTruthy();
  expect(directionOf('pagination')).toBe('rtl');
});

test('without a provider Pagination keeps its English defaults and inherits the app direction', async () => {
  await render(<Pagination window={page} onPrevious={() => {}} onNext={() => {}} />);
  expect(screen.getByRole('button', { name: 'Next page' })).toBeTruthy();
  expect(directionOf('pagination')).toBe('inherit');
});
