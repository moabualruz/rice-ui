import { defaultDecisionAuthoringLabels as l } from '@moabualruz/rice-ui-core/i18n';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { DecisionFields } from './DecisionFields';

const mint = () => 'minted';
const choose = async (label: RegExp, option: string) => {
  await act(() => fireEvent.press(screen.getAllByRole('button', { name: label })[0] as never));
  await act(() => fireEvent.press(screen.getByRole('radio', { name: option })));
};

test('a decision table column switches between a fact and a required decision output', async () => {
  const onChange = jest.fn();
  await render(<DecisionFields value="riskBand" path={['decisions', 0, 'inputs', 0]} mint={mint} onChange={onChange} variables={['riskBand']} l={l} />);
  await choose(/Column source/, 'Required decision output');
  expect(onChange).toHaveBeenLastCalledWith({ name: '', decision: '', output: '' });
  await act(() => fireEvent.changeText(screen.getByLabelText('Decisions / 1 / Inputs / 1'), 'serviceDate'));
  expect(onChange).toHaveBeenLastCalledWith('serviceDate');
});

test('lists move, remove and add entries; objects change choices and nested values', async () => {
  const onChange = jest.fn();
  const value = [
    { input: 'riskBand', test: { op: 'any' } },
    { input: 'serviceDate', test: { op: 'eq', value: { type: 'integer', value: 3 } } },
  ];
  await render(<DecisionFields value={value} path={['decisions', 0, 'rules', 0, 'when']} mint={mint} onChange={onChange} variables={['riskBand', 'serviceDate']} l={l} />);
  await act(() => fireEvent.press(screen.getAllByRole('button', { name: 'Move later' })[0] as never));
  expect(onChange).toHaveBeenLastCalledWith([value[1], value[0]]);
  await act(() => fireEvent.press(screen.getAllByRole('button', { name: 'Move earlier' })[1] as never));
  expect(onChange).toHaveBeenLastCalledWith([value[1], value[0]]);
  await act(() => fireEvent.press(screen.getAllByRole('button', { name: 'Remove entry with reference validation' })[0] as never));
  expect(onChange).toHaveBeenLastCalledWith([value[1]]);
  await act(() => fireEvent.press(screen.getByRole('button', { name: 'Add Decisions / 1 / Rules / 1 / Conditions' })));
  expect(onChange).toHaveBeenLastCalledWith([...value, { input: '', test: { op: 'any' } }]);
  await act(() => fireEvent.changeText(screen.getByLabelText('Decisions / 1 / Rules / 1 / Conditions / 2 / Test / Value / Value'), '42'));
  expect(onChange).toHaveBeenLastCalledWith([value[0], { input: 'serviceDate', test: { op: 'eq', value: { type: 'integer', value: 42 } } }]);
  await choose(/Decisions \/ 1 \/ Rules \/ 1 \/ Conditions \/ 1 \/ Test \/ Comparison operator/, 'In list');
  expect(onChange).toHaveBeenLastCalledWith([{ input: 'riskBand', test: { op: 'in', values: [{ type: 'string', value: '' }] } }, value[1]]);
  await choose(/Insert declared variable/, 'serviceDate');
  expect(onChange).toHaveBeenLastCalledWith([{ input: 'serviceDate', test: { op: 'any' } }, value[1]]);
});

test('booleans are a yes or no choice; read-only forms keep every control disabled', async () => {
  const onChange = jest.fn();
  await render(<DecisionFields value={{ required: true, factPath: 'p', unknown: 'hold' }} path={['inputs', 0]} mint={mint} onChange={onChange} l={l} />);
  await choose(/Inputs \/ 1 \/ Required/, 'No');
  expect(onChange).toHaveBeenLastCalledWith({ required: false, factPath: 'p' });
  await render(<DecisionFields value={[1]} path={['values']} readonly mint={mint} onChange={onChange} l={l} />);
  expect(screen.getByRole('button', { name: 'Remove entry with reference validation' })).toBeDisabled();
});
