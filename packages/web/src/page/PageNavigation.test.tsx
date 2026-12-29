import type { PageDiagnosticsProps, PageNavigationProps, ScrollRegionProps } from '@moabualruz/rice-ui-core/contracts';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ComponentProps } from 'react';
import { expect, expectTypeOf, test, vi } from 'vitest';

import { I18nProvider } from '../i18n/I18nProvider';
import { a11yViolations } from '../test/axe';
import { PageDiagnostics } from './PageDiagnostics';
import { PageNavigation } from './PageNavigation';
import { ScrollRegion } from './ScrollRegion';

const views = [
  { id: 'runs', label: 'Runs', testID: 'v-runs' },
  { id: 'logs', label: 'Logs', testID: 'v-logs' },
  { id: 'alerts', label: 'Alerts', testID: 'v-alerts' },
];

test('the renderers take exactly the shared contract props', () => {
  expectTypeOf<ComponentProps<typeof PageNavigation>>().toEqualTypeOf<PageNavigationProps>();
  expectTypeOf<ComponentProps<typeof ScrollRegion>>().toEqualTypeOf<ScrollRegionProps>();
  expectTypeOf<ComponentProps<typeof PageDiagnostics>>().toEqualTypeOf<PageDiagnosticsProps>();
});

test('PageNavigation is a named toolbar of toggle buttons: one tab stop, arrows move focus, a press picks the view', async () => {
  const change = vi.fn();
  const { container } = render(<PageNavigation label="Run views" value="runs" views={views} onChange={change} />);
  expect(screen.getByRole('navigation', { name: 'Run views' })).toBeInTheDocument();
  expect(screen.getByRole('toolbar', { name: 'Run views' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Runs' })).toHaveAttribute('aria-pressed', 'true');
  expect(screen.getByRole('button', { name: 'Logs' })).toHaveAttribute('tabindex', '-1');
  const user = userEvent.setup();
  await user.tab();
  expect(screen.getByTestId('v-runs')).toHaveFocus();
  await user.keyboard('{ArrowRight}');
  expect(screen.getByTestId('v-logs')).toHaveFocus();
  await user.keyboard('{End}');
  expect(screen.getByTestId('v-alerts')).toHaveFocus();
  await user.keyboard('{ArrowRight}');
  expect(screen.getByTestId('v-runs')).toHaveFocus();
  await user.keyboard('{Home}{ArrowLeft}');
  expect(screen.getByTestId('v-alerts')).toHaveFocus();
  await user.keyboard('a');
  expect(change).not.toHaveBeenCalled();
  await user.keyboard('{Enter}');
  expect(change).toHaveBeenCalledWith('alerts');
  expect(await a11yViolations(container)).toEqual([]);
});

test('inside an Arabic provider the arrows follow the reading direction, and focusOnMount restores focus', async () => {
  render(
    <I18nProvider locale="ar">
      <PageNavigation label="العروض" value="logs" views={views} onChange={() => {}} focusOnMount />
    </I18nProvider>,
  );
  expect(screen.getByTestId('v-logs')).toHaveFocus();
  expect(screen.getByRole('toolbar').closest('[dir]')).toHaveAttribute('dir', 'rtl');
});

test('ScrollRegion caps its height, takes focus only when it scrolls, and keeps a role on the scrolling box', () => {
  render(
    <>
      <ScrollRegion label="Recent runs" maxHeight={120} testID="section">
        <p>Run 1</p>
      </ScrollRegion>
      <ScrollRegion label="Pick a runner" maxHeight={80} role="radiogroup" element="div" testID="group">
        <p>Runner</p>
      </ScrollRegion>
      <ScrollRegion label="Note" maxHeight={60} element="article" testID="article">
        <p>Text</p>
      </ScrollRegion>
    </>,
  );
  expect(screen.getByRole('region', { name: 'Recent runs' })).toBe(screen.getByTestId('section'));
  expect(screen.getByTestId('section')).not.toHaveAttribute('tabindex');
  expect(screen.getByRole('radiogroup', { name: 'Pick a runner' }).tagName).toBe('DIV');
  expect(screen.getByTestId('article').tagName).toBe('ARTICLE');
});

test('PageDiagnostics is a named section in the compact density with its label as support text', () => {
  render(
    <PageDiagnostics label="Fixture controls" testID="diag">
      <button type="button">Reset fixture</button>
    </PageDiagnostics>,
  );
  const section = screen.getByRole('region', { name: 'Fixture controls' });
  expect(section).toHaveAttribute('data-density', 'compact');
  expect(section).toHaveTextContent('Fixture controls');
});

test('removing the tab stop falls back to the selected view, then the first remaining view', async () => {
  const user = userEvent.setup();
  const view = (items: typeof views) => <PageNavigation label="Run views" value="runs" views={items} onChange={() => {}} />;
  const { rerender } = render(view(views));
  await user.tab();
  await user.keyboard('{ArrowRight}');
  expect(screen.getByTestId('v-logs')).toHaveFocus();
  await user.tab();
  const stops = () => screen.getAllByRole('button').filter((button) => button.tabIndex === 0);
  rerender(view(views.filter((v) => v.id !== 'logs').reverse()));
  expect(stops()).toEqual([screen.getByTestId('v-runs')]);
  rerender(view(views.slice(2)));
  expect(stops()).toEqual([screen.getByTestId('v-alerts')]);
});
