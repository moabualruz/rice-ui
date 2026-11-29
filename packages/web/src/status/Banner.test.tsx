import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ComponentProps } from 'react';
import { expect, expectTypeOf, test, vi } from 'vitest';

import type { BannerProps } from '..';
import { I18nProvider } from '../i18n/I18nProvider';
import { a11yViolations } from '../test/axe';
import { Banner } from './Banner';

const items = [
  { field: 'name', label: 'Name', mine: 'North route', current: 'South route' },
  { field: 'note', label: 'Note', mine: '', current: 'Call first' },
];

test('the renderer takes exactly the shared contract props', () => {
  expectTypeOf<ComponentProps<typeof Banner>>().toEqualTypeOf<BannerProps>();
});

test('an error summary is an alert that moves to each field by id and counts what it does not list', async () => {
  const onNavigate = vi.fn();
  const errors = Array.from({ length: 12 }, (_, i) => ({ id: `f${i}`, label: `Field ${i}`, message: 'Required' }));
  const { container } = render(<Banner kind="errors" errors={errors} onNavigate={onNavigate} />);
  const alert = screen.getByRole('alert');
  expect(alert).toHaveTextContent('12 fields need correction');
  expect(within(alert).getAllByRole('listitem')).toHaveLength(10);
  expect(alert).toHaveTextContent('2 more are marked in the form.');
  await userEvent.click(screen.getByRole('button', { name: 'Go to field: Field 3' }));
  expect(onNavigate).toHaveBeenCalledWith('f3');
  expect(await a11yViolations(container)).toEqual([]);
});

test('one error reads in the singular; no errors and no conflicts render nothing', () => {
  const { rerender, container } = render(<Banner kind="errors" errors={[{ id: 'a', label: 'Name', message: 'Required' }]} onNavigate={() => {}} />);
  expect(screen.getByRole('alert')).toHaveTextContent('1 field needs correction');
  rerender(<Banner kind="errors" errors={[]} onNavigate={() => {}} />);
  expect(container).toBeEmptyDOMElement();
  rerender(<Banner kind="conflict" items={[]} onKeepMine={() => {}} onUseCurrent={() => {}} />);
  expect(container).toBeEmptyDOMElement();
});

test('a conflict keeps both versions visible and resolves per field', async () => {
  const onKeepMine = vi.fn();
  const onUseCurrent = vi.fn();
  const { container } = render(<Banner kind="conflict" items={items} serverRevision={5} onKeepMine={onKeepMine} onUseCurrent={onUseCurrent} />);
  const group = screen.getByRole('group', { name: 'Conflicting changes' });
  expect(group).toHaveTextContent('This record changed to revision 5 while you were editing.');
  expect(group).toHaveTextContent('Yours: North route');
  expect(group).toHaveTextContent('Current: South route');
  expect(group).toHaveTextContent('Yours: (empty)');
  await userEvent.click(screen.getByRole('button', { name: 'Keep mine: Name' }));
  await userEvent.click(screen.getByRole('button', { name: 'Use current: Note' }));
  expect(onKeepMine).toHaveBeenCalledWith('name');
  expect(onUseCurrent).toHaveBeenCalledWith('note');
  expect(await a11yViolations(container)).toEqual([]);
});

test('a conflict without a revision says the record changed', () => {
  render(<Banner kind="conflict" items={items} onKeepMine={() => {}} onUseCurrent={() => {}} />);
  expect(screen.getByRole('status')).toHaveTextContent('This record changed while you were editing.');
});

test('a kept draft offers restore and discard without submitting anything', async () => {
  const onRestore = vi.fn();
  const onDiscard = vi.fn();
  const { container } = render(<Banner kind="recovery" subject="trip" savedAt="28 Nov, 10:00" onRestore={onRestore} onDiscard={onDiscard} />);
  const region = screen.getByRole('region', { name: 'Unsent trip changes' });
  expect(region).toHaveTextContent('Unsent trip changes were kept on this device (28 Nov, 10:00). They have not been submitted.');
  expect(within(region).queryByRole('status')).toBeNull();
  await userEvent.click(screen.getByRole('button', { name: 'Restore changes' }));
  await userEvent.click(screen.getByRole('button', { name: 'Discard unsent trip changes' }));
  expect(onRestore).toHaveBeenCalled();
  expect(onDiscard).toHaveBeenCalled();
  expect(await a11yViolations(container)).toEqual([]);
});

test('a conflicting draft asks for a resolution, then shows the field review in place of restore', () => {
  const props = { kind: 'recovery', subject: 'trip', serverRevision: 9, onRestore: () => {}, onDiscard: () => {} } as const;
  const { rerender } = render(<Banner {...props} />);
  expect(screen.getByRole('region')).toHaveTextContent('earlier');
  expect(screen.getByRole('region')).toHaveTextContent('revision 9');
  expect(screen.getByRole('button', { name: 'Review my changes' })).toBeInTheDocument();
  rerender(<Banner {...props} tone="warn" resolution={{ items, serverRevision: 9, onKeepMine: () => {}, onUseCurrent: () => {} }} />);
  expect(screen.queryByRole('button', { name: 'Review my changes' })).toBeNull();
  expect(screen.getByRole('group', { name: 'Conflicting changes' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Keep mine: Name' })).toBeInTheDocument();
});

test('inside an Arabic provider the banner speaks the catalog and is right to left', () => {
  render(
    <I18nProvider locale="ar" messages={{ 'banner.keepMine': 'الإبقاء على قيمتي', 'banner.keepMineFor': '{action} ({field})' }}>
      <Banner kind="conflict" items={items} onKeepMine={() => {}} onUseCurrent={() => {}} labels={{ useCurrent: 'القيمة الحالية' }} />
    </I18nProvider>,
  );
  expect(screen.getByRole('button', { name: 'الإبقاء على قيمتي (Name)' })).toHaveTextContent('الإبقاء على قيمتي');
  expect(screen.getByRole('button', { name: 'القيمة الحالية: Name' })).toHaveTextContent('القيمة الحالية');
  expect(screen.getByRole('group').closest('[dir]')).toHaveAttribute('dir', 'rtl');
});
