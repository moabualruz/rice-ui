import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ComponentProps } from 'react';
import { expect, expectTypeOf, test, vi } from 'vitest';

import type { TaskCardProps } from '..';
import { I18nProvider } from '../i18n/I18nProvider';
import { a11yViolations } from '../test/axe';
import { TaskCard } from './TaskCard';

const approve = { id: 'approve', label: 'Approve', onPress: vi.fn() };
const view = { id: 'view', label: 'View', intent: 'inspect' as const, onPress: vi.fn() };
const reassign = { id: 'reassign', label: 'Reassign', onPress: vi.fn(), permission: { kind: 'denied' as const } };

test('the renderer takes exactly the shared contract props', () => {
  expectTypeOf<ComponentProps<typeof TaskCard>>().toEqualTypeOf<TaskCardProps>();
});

test('names the task, its record, status, owner and due date, and offers the next action first', async () => {
  const { container } = render(
    <TaskCard title="Confirm pickup" reference="Trip TR-1042" status={{ kind: 'dirty' }} owner="Dana" deadline="29 Nov" nextAction={approve} actions={[approve, view, reassign]} />,
  );
  const card = screen.getByRole('article', { name: 'Confirm pickup' });
  expect(within(card).getByRole('heading', { level: 3, name: 'Confirm pickup' })).toBeInTheDocument();
  expect(card).toHaveTextContent('Trip TR-1042');
  expect(within(card).getByRole('status')).toHaveTextContent('Unsaved changes');
  expect(card).toHaveTextContent('Owner: Dana');
  expect(card).toHaveTextContent('Due: 29 Nov');
  const buttons = within(screen.getByRole('group', { name: 'Task actions' })).getAllByRole('button');
  expect(buttons.map((b) => b.textContent)).toEqual(['Approve', 'View', 'Reassign']);
  await userEvent.click(buttons[0] as HTMLElement);
  expect(approve.onPress).toHaveBeenCalled();
  expect(screen.getByRole('button', { name: 'Reassign. You do not have permission for this action.' })).toBeDisabled();
  expect(await a11yViolations(container)).toEqual([]);
});

test('a pending status blocks changes with its reason but leaves inspect actions available', () => {
  render(<TaskCard title="Confirm pickup" status={{ kind: 'pending', reference: 'op-7' }} density="compact" actions={[approve, view]} />);
  expect(screen.getByRole('button', { name: 'Approve. Reference op-7' })).toBeDisabled();
  expect(screen.getByRole('button', { name: 'View' })).toBeEnabled();
  expect(screen.queryByRole('group', { name: 'Task actions' })).toHaveTextContent('Reference op-7');
});

test('a denied permission with its own reason, and a card with no actions or metadata', () => {
  const { rerender } = render(
    <TaskCard
      title="Close"
      status={{ kind: 'idle' }}
      actions={[{ id: 'x', label: 'Close', onPress: () => {}, permission: { kind: 'denied', reason: 'Only owners close tasks.' } }]}
    />,
  );
  expect(screen.getByRole('button', { name: 'Close. Only owners close tasks.' })).toBeDisabled();
  rerender(<TaskCard title="Close" status={{ kind: 'idle' }} />);
  expect(screen.queryByRole('group')).toBeNull();
  expect(screen.queryByRole('status')).toBeNull();
});

test('inside an Arabic provider the card speaks the catalog and is right to left', () => {
  render(
    <I18nProvider locale="ar" messages={{ 'taskCard.owner': 'المسؤول: {owner}', 'taskCard.actions': 'إجراءات المهمة', 'controlStatus.completed': 'تم التأكيد' }}>
      <TaskCard title="تأكيد الاستلام" status={{ kind: 'completed' }} owner="دانة" actions={[view]} labels={{ due: 'الموعد: {deadline}' }} deadline="٢٩ نوفمبر" />
    </I18nProvider>,
  );
  const card = screen.getByRole('article', { name: 'تأكيد الاستلام' });
  expect(card).toHaveTextContent('المسؤول: دانة');
  expect(card).toHaveTextContent('الموعد: ٢٩ نوفمبر');
  expect(within(card).getByRole('status')).toHaveTextContent('تم التأكيد');
  expect(screen.getByRole('group', { name: 'إجراءات المهمة' })).toBeInTheDocument();
  expect(card.closest('[dir]')).toHaveAttribute('dir', 'rtl');
});
