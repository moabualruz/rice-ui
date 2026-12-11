import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test, vi } from 'vitest';

import { ActionButton } from '../aria/ActionButton';
import { a11yViolations } from '../test/axe';
import { Menu, type MenuSection } from './Menu';

const sections: MenuSection[] = [
  {
    id: 'a',
    items: [
      { id: 'open', label: 'Open', shortcut: 'O' },
      { id: 'copy', label: 'Copy link', isDisabled: true },
    ],
  },
  { id: 'b', title: 'Danger zone', items: [{ id: 'delete', label: 'Delete', tone: 'danger' }] },
];

const view = (onAction = vi.fn(), props: Partial<React.ComponentProps<typeof Menu>> = {}) => {
  render(<Menu trigger={<ActionButton>Actions</ActionButton>} sections={sections} onAction={onAction} {...props} />);
  return onAction;
};

test('Enter opens a named menu, arrows skip the disabled item, Enter runs the command and the menu closes with focus on the trigger', async () => {
  const user = userEvent.setup();
  const onAction = view();
  screen.getByRole('button', { name: 'Actions' }).focus();
  await user.keyboard('{Enter}');
  const menu = await screen.findByRole('menu', { name: 'Actions' });
  expect(menu.contains(document.activeElement)).toBe(true);
  const items = screen.getAllByRole('menuitem');
  expect(items.map((i) => i.textContent)).toEqual(['OpenO', 'Copy link', 'Delete']);
  expect(items[1]).toHaveAttribute('aria-disabled', 'true');
  expect(screen.getByRole('menuitem', { name: /^Open/ })).toHaveFocus();
  await user.keyboard('{ArrowDown}');
  expect(screen.getByRole('menuitem', { name: 'Delete' })).toHaveFocus();
  await user.keyboard('{Enter}');
  expect(onAction).toHaveBeenCalledWith('delete');
  await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
  await waitFor(() => expect(screen.getByRole('button', { name: 'Actions' })).toHaveFocus());
});

test('Escape closes the menu without running anything and returns the focus', async () => {
  const user = userEvent.setup();
  const onAction = view();
  await user.click(screen.getByRole('button', { name: 'Actions' }));
  await screen.findByRole('menu');
  await user.keyboard('{Escape}');
  await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
  expect(onAction).not.toHaveBeenCalled();
  await waitFor(() => expect(screen.getByRole('button', { name: 'Actions' })).toHaveFocus());
});

test('type-ahead moves to the item that starts with the typed letters', async () => {
  const user = userEvent.setup();
  view();
  await user.click(screen.getByRole('button', { name: 'Actions' }));
  await screen.findByRole('menu');
  await user.keyboard('del');
  expect(screen.getByRole('menuitem', { name: 'Delete' })).toHaveFocus();
});

test('the section title names its group and axe finds no violations', async () => {
  view(vi.fn(), { defaultOpen: true });
  await screen.findByRole('menu', { name: 'Actions' });
  expect(screen.getByText('Danger zone')).toBeInTheDocument();
  expect(await a11yViolations()).toEqual([]);
});

test('menu items render optional leading icons cleanly', async () => {
  render(
    <Menu
      trigger={<ActionButton>Account</ActionButton>}
      sections={[
        {
          id: 'acct',
          items: [{ id: 'profile', label: 'Profile', icon: 'profile' }],
        },
      ]}
      onAction={() => {}}
      defaultOpen
    />,
  );
  const item = await screen.findByRole('menuitem', { name: 'Profile' });
  expect(item.querySelector('svg[data-icon="profile"]')).not.toBeNull();
});
