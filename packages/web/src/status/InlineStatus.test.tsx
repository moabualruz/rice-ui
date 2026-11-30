import { render, screen } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { expect, expectTypeOf, test } from 'vitest';

import type { InlineStatusProps } from '..';
import { I18nProvider } from '../i18n/I18nProvider';
import { a11yViolations } from '../test/axe';
import { InlineStatus } from './InlineStatus';

test('the renderer takes exactly the shared contract props', () => {
  expectTypeOf<ComponentProps<typeof InlineStatus>>().toEqualTypeOf<InlineStatusProps>();
});

test('a conflict is an assertive alert with its words and a tone glyph, never color alone', async () => {
  const { container } = render(<InlineStatus status={{ kind: 'conflict', reason: 'stale-revision', serverRevision: 7 }} />);
  const alert = screen.getByRole('alert');
  expect(alert).toHaveAttribute('aria-live', 'assertive');
  expect(alert).toHaveAttribute('data-tone', 'warn');
  expect(alert).toHaveTextContent('Changed by someone else');
  expect(alert).toHaveTextContent('Current revision 7. Review both versions before saving.');
  expect(alert.querySelector('[data-glyph]')).toHaveAttribute('aria-hidden', 'true');
  expect(await a11yViolations(container)).toEqual([]);
});

test('progress is a polite status, a standing state is not announced, and idle renders nothing', () => {
  const { rerender, container } = render(<InlineStatus status={{ kind: 'saving' }} />);
  expect(screen.getByRole('status')).toHaveAttribute('aria-live', 'polite');
  rerender(<InlineStatus status={{ kind: 'stale', observedAt: '10:00' }} />);
  expect(screen.getByRole('status')).toHaveAttribute('aria-live', 'off');
  expect(screen.getByRole('status')).toHaveAttribute('data-tone', 'stale');
  rerender(<InlineStatus status={{ kind: 'idle' }} />);
  expect(container).toBeEmptyDOMElement();
});

test('inside an Arabic provider the words come from the catalog, a labels prop wins, and the line is right to left', () => {
  render(
    <I18nProvider locale="ar" messages={{ 'controlStatus.saving': 'جارٍ الحفظ', 'controlStatus.offline': 'غير متصل' }}>
      <InlineStatus status={{ kind: 'saving' }} />
      <InlineStatus status={{ kind: 'offline' }} labels={{ offlineDetail: 'التغييرات محفوظة على هذا الجهاز.' }} />
      <InlineStatus status={{ kind: 'completed' }} />
    </I18nProvider>,
  );
  const [saving, offline, done] = screen.getAllByRole('status');
  expect(saving).toHaveTextContent('جارٍ الحفظ');
  expect(offline).toHaveTextContent('غير متصل');
  expect(offline).toHaveTextContent('التغييرات محفوظة على هذا الجهاز.');
  expect(done).toHaveTextContent('Confirmed');
  expect(saving.closest('[dir]')).toHaveAttribute('dir', 'rtl');
});
