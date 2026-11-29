import { render, renderHook, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { expect, test } from 'vitest';

import { defaultMessages, directionOf, formatMessage, MessageProvider, useDirection, useI18n, useLabels, useMessages } from './i18n';

const arabic = { 'pagination.name': 'التنقل بين الصفحات', 'pagination.next': 'الصفحة التالية' };

test('directionOf reads the language, and an explicit script subtag decides on its own', () => {
  for (const tag of ['ar', 'ar-EG', 'fa-IR', 'he', 'iw', 'ur_PK', 'ckb', 'yi', 'az-Arab', 'pa-Arab-PK']) expect(directionOf(tag), tag).toBe('rtl');
  for (const tag of ['en', 'en-US', 'de', 'ku-Latn', 'ar-Latn', 'zh-Hant-TW', '', 'x']) expect(directionOf(tag), tag).toBe('ltr');
});

test('formatMessage fills known placeholders and leaves unknown ones as written', () => {
  expect(formatMessage('{from} to {to} of {total}', { from: 1, to: 50, total: 'unknown' })).toBe('1 to 50 of unknown');
  expect(formatMessage('{missing} stays', {})).toBe('{missing} stays');
  expect(formatMessage('no placeholders')).toBe('no placeholders');
  expect(formatMessage('{toString}', {})).toBe('{toString}');
});

test('outside a provider the kit speaks English, left to right, with the direction left to the platform', () => {
  const { result } = renderHook(() => ({ i18n: useI18n(), messages: useMessages(), direction: useDirection() }));
  expect(result.current.i18n).toEqual({ locale: 'en', direction: undefined, messages: defaultMessages });
  expect(result.current.messages['pagination.next']).toBe('Next page');
  expect(result.current.direction).toBe('ltr');
});

test('a provider supplies the product catalog over English, derives the direction from the locale, and nests', () => {
  const outer = ({ children }: { children: ReactNode }) => (
    <MessageProvider locale="ar" messages={arabic}>
      {children}
    </MessageProvider>
  );
  const { result } = renderHook(() => ({ messages: useMessages(), direction: useDirection(), locale: useI18n().locale }), { wrapper: outer });
  expect(result.current.locale).toBe('ar');
  expect(result.current.direction).toBe('rtl');
  expect(result.current.messages['pagination.name']).toBe(arabic['pagination.name']);
  expect(result.current.messages['pagination.previous']).toBe('Previous page');

  function Probe() {
    const messages = useMessages();
    return <p>{`${useDirection()} ${messages['pagination.name']} ${messages['pagination.previous']}`}</p>;
  }
  render(
    <MessageProvider locale="ar" messages={arabic}>
      <MessageProvider locale="en-US" direction="rtl" messages={{ 'pagination.previous': 'Back' }}>
        <Probe />
      </MessageProvider>
    </MessageProvider>,
  );
  expect(screen.getByText(`rtl ${arabic['pagination.name']} Back`)).toBeTruthy();
});

test('useLabels resolves a scope: the labels prop first, then the catalog, then English', () => {
  const english = renderHook(() => useLabels('pagination'));
  expect(english.result.current).toEqual({ name: 'Pagination', previous: 'Previous page', next: 'Next page' });

  const wrapper = ({ children }: { children: ReactNode }) => (
    <MessageProvider locale="ar" messages={arabic}>
      {children}
    </MessageProvider>
  );
  const resolved = renderHook(() => useLabels('pagination', { next: 'Onward' }), { wrapper });
  expect(resolved.result.current).toEqual({ name: arabic['pagination.name'], previous: 'Previous page', next: 'Onward' });
});
