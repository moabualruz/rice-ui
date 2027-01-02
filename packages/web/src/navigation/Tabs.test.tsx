import type { TabsProps } from '@moabualruz/rice-ui-core/contracts';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type ComponentPropsWithoutRef, createRef } from 'react';
import { expect, expectTypeOf, test, vi } from 'vitest';

import { I18nProvider } from '../i18n/I18nProvider';
import { a11yViolations } from '../test/axe';
import { Tabs, type TabsHandle } from './Tabs';

const items = [
  { id: 'runs', label: 'Runs', content: <p>Run list</p> },
  { id: 'logs', label: 'Logs', content: <p>Log list</p> },
  { id: 'old', label: 'Archived', disabled: true, content: <p>Old</p> },
];

test('Tabs takes exactly the shared contract props', () => {
  expectTypeOf<ComponentPropsWithoutRef<typeof Tabs>>().toEqualTypeOf<TabsProps>();
});

test('a named tablist with the selected panel only; arrows move focus without selecting, Enter selects', async () => {
  const change = vi.fn();
  const { container } = render(<Tabs label="Views" value="runs" onChange={change} items={items} />);
  expect(screen.getByRole('tablist', { name: 'Views' })).toBeInTheDocument();
  expect(screen.getByRole('tab', { name: 'Runs' })).toHaveAttribute('aria-selected', 'true');
  expect(screen.getByRole('tabpanel')).toHaveTextContent('Run list');
  expect(screen.queryByText('Log list')).toBeNull();
  expect(screen.getByRole('tab', { name: 'Archived' })).toHaveAttribute('aria-disabled', 'true');
  const user = userEvent.setup();
  await user.tab();
  expect(screen.getByRole('tab', { name: 'Runs' })).toHaveFocus();
  await user.keyboard('{ArrowRight}');
  expect(screen.getByRole('tab', { name: 'Logs' })).toHaveFocus();
  expect(change).not.toHaveBeenCalled();
  await user.keyboard('{Enter}');
  expect(change).toHaveBeenCalledWith('logs');
  expect(await a11yViolations(container)).toEqual([]);
});

test('inside an Arabic provider the arrows follow the reading direction', async () => {
  const change = vi.fn();
  render(
    <I18nProvider locale="ar">
      <Tabs label="العروض" value="runs" onChange={change} items={items.slice(0, 2)} testID="ar" />
    </I18nProvider>,
  );
  expect(screen.getByTestId('ar').closest('[dir]')).toHaveAttribute('dir', 'rtl');
  const user = userEvent.setup();
  await user.tab();
  await user.keyboard('{ArrowLeft}');
  expect(screen.getByTestId('ar-tab-logs')).toHaveFocus();
});

test('a read-only list shows its reason and ignores a selection; a disabled list disables every tab', async () => {
  const change = vi.fn();
  const { rerender } = render(<Tabs label="Views" value="runs" onChange={change} items={items} readOnlyReason="Locked by a review" />);
  expect(screen.getByText('Locked by a review')).toBeInTheDocument();
  await userEvent.click(screen.getByRole('tab', { name: 'Logs' }));
  expect(change).not.toHaveBeenCalled();
  rerender(<Tabs label="Views" value="runs" onChange={change} items={items} isDisabled />);
  for (const tab of screen.getAllByRole('tab')) expect(tab).toHaveAttribute('aria-disabled', 'true');
});

test('tabs render optional leading icons inside each tab button', () => {
  render(
    <Tabs
      label="Sections"
      value="a"
      onChange={() => {}}
      items={[
        { id: 'a', label: 'Keys', icon: 'lock', content: <p>Keys</p> },
        { id: 'b', label: 'Activity', icon: 'i-activity', content: <p>Activity</p> },
      ]}
    />,
  );
  expect(screen.getByRole('tab', { name: 'Keys' }).querySelector('svg[data-icon="lock"]')).not.toBeNull();
  expect(screen.getByRole('tab', { name: 'Activity' }).querySelector('svg[data-icon="i-activity"]')).not.toBeNull();
});

test('a ref handle focuses the currently selected tab for keyboard navigation', async () => {
  const change = vi.fn();
  const ref = createRef<TabsHandle>();
  render(<Tabs ref={ref} label="Views" value="logs" onChange={change} items={items} />);
  ref.current?.focus();
  expect(screen.getByRole('tab', { name: 'Logs' })).toHaveFocus();
  const user = userEvent.setup();
  await user.keyboard('{ArrowLeft}');
  expect(screen.getByRole('tab', { name: 'Runs' })).toHaveFocus();
  expect(change).not.toHaveBeenCalled();
  await user.keyboard('{Enter}');
  expect(change).toHaveBeenCalledWith('runs');
});

test('a ref handle does not focus a disabled tab or a disabled list', () => {
  const ref = createRef<TabsHandle>();
  const { rerender } = render(<Tabs ref={ref} label="Views" value="old" items={items} />);
  ref.current?.focus();
  expect(screen.getByRole('tab', { name: 'Archived' })).not.toHaveFocus();
  rerender(<Tabs ref={ref} label="Views" value="logs" items={items} isDisabled />);
  ref.current?.focus();
  expect(screen.getByRole('tab', { name: 'Logs' })).not.toHaveFocus();
});
