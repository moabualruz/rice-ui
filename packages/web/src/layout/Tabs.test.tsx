import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test, vi } from 'vitest';

import { a11yViolations } from '../test/axe';
import { type TabItem, Tabs } from './Tabs';

const items: TabItem[] = [
  { id: 'one', label: 'One', content: 'First panel' },
  { id: 'two', label: 'Two', content: 'Second panel' },
  { id: 'off', label: 'Off', content: 'Never shown', isDisabled: true },
  { id: 'three', label: <strong>Three</strong>, content: 'Third panel', addon: <span>9</span> },
];

test('a named tablist selects with arrows, skips a disabled tab and shows the matching panel', async () => {
  const user = userEvent.setup();
  const change = vi.fn();
  render(<Tabs label="Sections" items={items} onSelectionChange={change} />);
  expect(screen.getByRole('tablist', { name: 'Sections' })).toBeInTheDocument();
  const one = screen.getByRole('tab', { name: 'One' });
  expect(one).toHaveAttribute('aria-selected', 'true');
  expect(screen.getByRole('tabpanel')).toHaveTextContent('First panel');
  await user.click(one);
  await user.keyboard('{ArrowRight}');
  expect(screen.getByRole('tab', { name: 'Two' })).toHaveAttribute('aria-selected', 'true');
  expect(change).toHaveBeenLastCalledWith('two');
  await user.keyboard('{ArrowRight}');
  expect(screen.getByRole('tab', { name: 'Three 9' })).toHaveAttribute('aria-selected', 'true');
  expect(screen.getByRole('tab', { name: 'Off' })).toHaveAttribute('aria-disabled', 'true');
  expect(screen.getByRole('tabpanel')).toHaveTextContent('Third panel');
  await user.keyboard('{Home}');
  expect(one).toHaveAttribute('aria-selected', 'true');
});

test('manual activation waits for Enter; vertical orientation is exposed', async () => {
  const user = userEvent.setup();
  render(<Tabs label="Sections" items={items} keyboardActivation="manual" orientation="vertical" defaultSelectedKey="two" />);
  expect(screen.getByRole('tablist')).toHaveAttribute('aria-orientation', 'vertical');
  const two = screen.getByRole('tab', { name: 'Two' });
  expect(two).toHaveAttribute('aria-selected', 'true');
  await user.click(two);
  await user.keyboard('{ArrowUp}');
  expect(screen.getByRole('tab', { name: 'One' })).toHaveAttribute('aria-selected', 'false');
  await user.keyboard('{Enter}');
  expect(screen.getByRole('tab', { name: 'One' })).toHaveAttribute('aria-selected', 'true');
});

test('a controlled selection follows the prop; a disabled set refuses selection', async () => {
  const user = userEvent.setup();
  const { rerender } = render(<Tabs label="Sections" items={items} selectedKey="two" />);
  expect(screen.getByRole('tabpanel')).toHaveTextContent('Second panel');
  rerender(<Tabs label="Sections" items={items} selectedKey="one" />);
  expect(screen.getByRole('tabpanel')).toHaveTextContent('First panel');
  rerender(<Tabs label="Other" items={items} selectedKey="one" isDisabled />);
  await user.click(screen.getByRole('tab', { name: 'Two' }));
  expect(screen.getByRole('tab', { name: 'Two' })).toHaveAttribute('aria-selected', 'false');
});

test('axe finds no violations', async () => {
  render(<Tabs label="Sections" items={items} />);
  expect(await a11yViolations()).toEqual([]);
});
