import { defaultWorkflowAuthoringLabels } from '@moabualruz/rice-ui-core/contracts';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { useState } from 'react';

import { PropertyFields } from './PropertyFields.js';

function Harness({ initial, onValue, readonly = false }: { initial: unknown; onValue: (value: unknown) => void; readonly?: boolean }) {
  const [value, setValue] = useState(initial);
  return (
    <PropertyFields
      value={value}
      group="model"
      readonly={readonly}
      words={defaultWorkflowAuthoringLabels}
      onChange={(next) => {
        setValue(next);
        onValue(next);
      }}
    />
  );
}

test('lists add, move and remove entries; scalars stay exact', async () => {
  const onValue = jest.fn();
  await render(<Harness initial={{ values: ['a', 'b'] }} onValue={onValue} />);
  await fireEvent.press(screen.getByRole('button', { name: 'Add Values' }));
  expect(onValue).toHaveBeenLastCalledWith({ values: ['a', 'b', ''] });
  await fireEvent.press(screen.getAllByRole('button', { name: 'Move down' })[0]);
  expect(onValue).toHaveBeenLastCalledWith({ values: ['b', 'a', ''] });
  await fireEvent.press(screen.getAllByRole('button', { name: 'Move up' })[1]);
  expect(onValue).toHaveBeenLastCalledWith({ values: ['a', 'b', ''] });
  await fireEvent.press(screen.getAllByRole('button', { name: 'Remove entry' })[2]);
  expect(onValue).toHaveBeenLastCalledWith({ values: ['a', 'b'] });
  await fireEvent.changeText(screen.getByLabelText('Values / 1'), 'z');
  expect(onValue).toHaveBeenLastCalledWith({ values: ['z', 'b'] });
});

test('a required flag keeps the unknown outcome in step; null shows as null', async () => {
  const onValue = jest.fn();
  await render(<Harness initial={{ name: 'n', type: 'integer', factPath: 'p', required: true, nullable: false, unknown: 'hold', note: null, value: 1 }} onValue={onValue} />);
  expect(screen.getByLabelText('note').props.value).toBe('null');
  await fireEvent.press(screen.getByRole('button', { name: /^Required,/ }));
  await fireEvent.press(screen.getByRole('radio', { name: 'No' }));
  expect(onValue.mock.lastCall[0]).not.toHaveProperty('unknown');
  await fireEvent.press(screen.getByRole('button', { name: /^Required,/ }));
  await fireEvent.press(screen.getByRole('radio', { name: 'Yes' }));
  expect(onValue.mock.lastCall[0]).toMatchObject({ required: true, unknown: 'hold' });
  await fireEvent.changeText(screen.getByLabelText('Value'), '-7');
  expect(onValue.mock.lastCall[0]).toMatchObject({ value: -7 });
  await fireEvent.press(screen.getByRole('button', { name: /^Value type,/ }));
  await fireEvent.press(screen.getByRole('radio', { name: 'Text' }));
  expect(onValue.mock.lastCall[0]).toMatchObject({ type: 'string' });
});

test('read-only lists offer no change', async () => {
  await render(<Harness initial={{ values: ['a'] }} onValue={() => {}} readonly />);
  expect(screen.getByRole('button', { name: 'Add Values' }).props.accessibilityState.disabled).toBe(true);
  expect(screen.getByRole('button', { name: 'Remove entry' }).props.accessibilityState.disabled).toBe(true);
});
