// @vitest-environment jsdom
import { defaultWorkflowAuthoringLabels } from '@moabualruz/rice-ui-core/contracts';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { expect, test, vi } from 'vitest';

import { PropertyFields } from './PropertyFields.js';

function Harness({ initial, onValue, group = 'model' as const }: { initial: unknown; onValue: (value: unknown) => void; group?: 'node' | 'model' }) {
  const [value, setValue] = useState(initial);
  return (
    <PropertyFields
      entity="m"
      value={value}
      group={group}
      words={defaultWorkflowAuthoringLabels}
      onChange={(next) => {
        setValue(next);
        onValue(next);
      }}
    />
  );
}

test('a required flag keeps the unknown-value outcome in step, and numbers stay exact', async () => {
  const user = userEvent.setup();
  const onValue = vi.fn();
  render(<Harness initial={{ name: 'count', type: 'integer', factPath: 'case.count', required: true, nullable: false, unknown: 'hold', value: 3 }} onValue={onValue} />);
  await user.click(screen.getByRole('button', { name: /Required$/ }));
  await user.click(await screen.findByRole('option', { name: 'No' }));
  expect(onValue.mock.lastCall?.[0]).not.toHaveProperty('unknown');
  await user.click(screen.getByRole('button', { name: /Required$/ }));
  await user.click(await screen.findByRole('option', { name: 'Yes' }));
  expect(onValue.mock.lastCall?.[0]).toMatchObject({ required: true, unknown: 'hold' });
  fireEvent.change(screen.getByLabelText('Value'), { target: { value: '9007199254740993' } });
  expect(onValue.mock.lastCall?.[0]).toMatchObject({ value: '9007199254740993' });
  fireEvent.change(screen.getByLabelText('Value'), { target: { value: '-7' } });
  expect(onValue.mock.lastCall?.[0]).toMatchObject({ value: -7 });
});

test('a finite choice swaps the discriminated shape; a null shows as null; read-only fields cannot change', async () => {
  const user = userEvent.setup();
  const onValue = vi.fn();
  render(<Harness initial={{ id: 'n1', kind: 'end', disposition: 'held', note: null }} group="node" onValue={onValue} />);
  expect(screen.getByLabelText('note')).toHaveValue('null');
  expect(screen.getByLabelText('ID')).toHaveAttribute('readonly');
  expect(screen.getByLabelText('Kind')).toHaveAttribute('readonly');
  await user.click(screen.getByRole('button', { name: /Outcome$/ }));
  await user.click(await screen.findByRole('option', { name: 'Failed' }));
  expect(onValue.mock.lastCall?.[0]).toMatchObject({ disposition: 'failed' });
});

test('a read-only list offers no entry actions', () => {
  render(<PropertyFields entity="m" value={['a']} path={['steps']} readonly words={defaultWorkflowAuthoringLabels} onChange={() => {}} />);
  expect(screen.getByRole('button', { name: 'Add Step order' })).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Remove entry' })).toBeDisabled();
  expect(screen.getByLabelText('Step order / 1')).toHaveAttribute('readonly');
});
