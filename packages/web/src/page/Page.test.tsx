import type { PageHeadingProps, PageSectionProps, PageStatusProps, PageTextProps } from '@moabualruz/rice-ui-core/contracts';
import { render, screen } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { expect, expectTypeOf, test } from 'vitest';

import { I18nProvider } from '../i18n/I18nProvider';
import { a11yViolations } from '../test/axe';
import { PageHeading, PageSection, PageStatus, PageText } from './Page';

test('the renderers take exactly the shared contract props', () => {
  expectTypeOf<ComponentProps<typeof PageHeading>>().toEqualTypeOf<PageHeadingProps>();
  expectTypeOf<ComponentProps<typeof PageText>>().toEqualTypeOf<PageTextProps>();
  expectTypeOf<ComponentProps<typeof PageSection>>().toEqualTypeOf<PageSectionProps>();
  expectTypeOf<ComponentProps<typeof PageStatus>>().toEqualTypeOf<PageStatusProps>();
});

test('headings keep their levels; level 1 is the focus target AppShell moves to after a navigation', () => {
  render(
    <>
      <PageHeading>Runs</PageHeading>
      <PageHeading level={2}>Failing</PageHeading>
      <PageHeading level={3}>Today</PageHeading>
    </>,
  );
  const h1 = screen.getByRole('heading', { level: 1, name: 'Runs' });
  expect(h1).toHaveAttribute('data-page-heading');
  expect(h1).toHaveAttribute('tabindex', '-1');
  expect(screen.getByRole('heading', { level: 2, name: 'Failing' })).not.toHaveAttribute('data-page-heading');
  expect(screen.getByRole('heading', { level: 3, name: 'Today' })).toBeInTheDocument();
});

test('a named section is a region landmark, an unnamed one is a plain group of content', () => {
  render(
    <>
      <PageSection label="Recent runs" readable testID="named">
        <PageText>Body</PageText>
      </PageSection>
      <PageSection testID="plain">
        <PageText variant="support" testID="support">
          Hint
        </PageText>
      </PageSection>
    </>,
  );
  expect(screen.getByRole('region', { name: 'Recent runs' })).toBe(screen.getByTestId('named'));
  expect(screen.getByTestId('plain').tagName).toBe('DIV');
  expect(screen.getByTestId('support').className).not.toBe(screen.getByText('Body').className);
});

test('inside an Arabic provider the status speaks the catalog and the page is right to left, with no axe violations', async () => {
  const { container } = render(
    <I18nProvider locale="ar" messages={{ 'pageStatus.name': 'الحالة' }}>
      <PageHeading>التشغيلات</PageHeading>
      <PageSection label="القسم">
        <PageText>نص</PageText>
        <PageStatus testID="status">آخر حفظ قبل دقيقة</PageStatus>
      </PageSection>
    </I18nProvider>,
  );
  const status = screen.getByRole('complementary', { name: 'الحالة' });
  expect(status.closest('[dir]')).toHaveAttribute('dir', 'rtl');
  expect(await a11yViolations(container)).toEqual([]);
});

test('without a provider the status is named in English, and a labels prop wins', () => {
  render(
    <>
      <PageStatus>Saved</PageStatus>
      <PageStatus labels={{ name: 'Sync' }}>Now</PageStatus>
    </>,
  );
  expect(screen.getByRole('complementary', { name: 'Status' })).toBeInTheDocument();
  expect(screen.getByRole('complementary', { name: 'Sync' })).toBeInTheDocument();
});
