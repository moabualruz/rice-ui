import { useEditHistory } from '@moabualruz/rice-ui-core';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ComponentProps } from 'react';
import { expect, expectTypeOf, test } from 'vitest';

import type { EditHistoryControlsProps } from '..';
import { I18nProvider } from '../i18n/I18nProvider';
import { a11yViolations } from '../test/axe';
import { EditHistoryControls } from './EditHistoryControls';

test('the renderer takes exactly the shared contract props', () => {
  expectTypeOf<ComponentProps<typeof EditHistoryControls>>().toEqualTypeOf<EditHistoryControlsProps>();
});

function Editor() {
  const h = useEditHistory();
  return (
    <>
      <button type="button" onClick={() => h.commit({ label: 'Rename the route', changes: [{ field: 'name', before: 'a', after: 'b' }] })}>
        Edit
      </button>
      <EditHistoryControls canUndo={h.canUndo} canRedo={h.canRedo} onUndo={h.undo} onRedo={h.redo} undoAction={h.nextUndo?.label} redoAction={h.nextRedo?.label} />
    </>
  );
}

test('undo and redo follow the history, name the step and are disabled at either end', async () => {
  const { container } = render(<Editor />);
  expect(screen.getByRole('toolbar', { name: 'Edit history' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Undo' })).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Redo' })).toBeDisabled();
  await userEvent.click(screen.getByRole('button', { name: 'Edit' }));
  await userEvent.click(screen.getByRole('button', { name: 'Undo Rename the route' }));
  expect(screen.getByRole('button', { name: 'Undo' })).toBeDisabled();
  await userEvent.click(screen.getByRole('button', { name: 'Redo Rename the route' }));
  expect(screen.getByRole('button', { name: 'Undo Rename the route' })).toBeEnabled();
  expect(await a11yViolations(container)).toEqual([]);
});

test('inside an Arabic provider the buttons speak the catalog and the toolbar is right to left', () => {
  render(
    <I18nProvider locale="ar" messages={{ 'editHistory.name': 'سجل التعديلات', 'editHistory.undo': 'تراجع', 'editHistory.undoNamed': 'تراجع عن {action}' }}>
      <EditHistoryControls canUndo canRedo={false} onUndo={() => {}} onRedo={() => {}} undoAction="إعادة التسمية" labels={{ redo: 'إعادة' }} />
    </I18nProvider>,
  );
  const bar = screen.getByRole('toolbar', { name: 'سجل التعديلات' });
  expect(screen.getByRole('button', { name: 'تراجع عن إعادة التسمية' })).toHaveTextContent('تراجع');
  expect(screen.getByRole('button', { name: 'إعادة' })).toBeDisabled();
  expect(bar.closest('[dir]')).toHaveAttribute('dir', 'rtl');
});

test('overriding visible labels without named templates still satisfies WCAG 2.5.3 label-in-name', async () => {
  const { container } = render(
    <EditHistoryControls
      canUndo
      canRedo
      onUndo={() => {}}
      onRedo={() => {}}
      undoAction="Rename the route"
      redoAction="Change the pickup date"
      labels={{ undo: 'Undo the last change to this record', redo: 'Redo the change you just undid' }}
    />,
  );
  expect(screen.getByRole('button', { name: 'Undo the last change to this record: Rename the route' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Redo the change you just undid: Change the pickup date' })).toBeInTheDocument();
  expect(await a11yViolations(container)).toEqual([]);
});
