// @vitest-environment jsdom
import { defaultDecisionAuthoringLabels as l } from '@moabualruz/rice-ui-core/i18n';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test, vi } from 'vitest';

import { DecisionFields } from './DecisionFields.tsx';

const mint = () => 'minted';
async function choose(user: ReturnType<typeof userEvent.setup>, label: RegExp, option: string) {
  await user.click(screen.getAllByRole('button', { name: label })[0] as HTMLElement);
  await user.click(screen.getByRole('option', { name: option }));
}

test('a decision table column switches between a fact and a required decision output', async () => {
  const user = userEvent.setup();
  const onChange = vi.fn();
  render(<DecisionFields value="riskBand" path={['decisions', 0, 'inputs', 0]} mint={mint} onChange={onChange} variables={['riskBand']} l={l} />);
  await choose(user, /Column source/, 'Required decision output');
  expect(onChange).toHaveBeenLastCalledWith({ name: '', decision: '', output: '' });
  await user.type(screen.getByRole('textbox', { name: 'Decisions / 1 / Inputs / 1' }), 'X');
  expect(onChange).toHaveBeenLastCalledWith('riskBandX');
});

test('lists move, remove and add entries; objects change choices and nested values', async () => {
  const user = userEvent.setup();
  const onChange = vi.fn();
  const value = [
    { input: 'riskBand', test: { op: 'any' } },
    { input: 'serviceDate', test: { op: 'eq', value: { type: 'integer', value: 3 } } },
  ];
  render(<DecisionFields value={value} path={['decisions', 0, 'rules', 0, 'when']} mint={mint} onChange={onChange} variables={['riskBand', 'serviceDate']} l={l} />);
  await user.click(screen.getAllByRole('button', { name: 'Move later' })[0] as HTMLElement);
  expect(onChange).toHaveBeenLastCalledWith([value[1], value[0]]);
  await user.click(screen.getAllByRole('button', { name: 'Move earlier' })[1] as HTMLElement);
  expect(onChange).toHaveBeenLastCalledWith([value[1], value[0]]);
  await user.click(screen.getAllByRole('button', { name: 'Remove entry with reference validation' })[0] as HTMLElement);
  expect(onChange).toHaveBeenLastCalledWith([value[1]]);
  await user.click(screen.getByRole('button', { name: 'Add Decisions / 1 / Rules / 1 / Conditions' }));
  expect(onChange).toHaveBeenLastCalledWith([...value, { input: '', test: { op: 'any' } }]);
  await user.type(screen.getByRole('textbox', { name: 'Decisions / 1 / Rules / 1 / Conditions / 2 / Test / Value / Value' }), '4');
  expect(onChange).toHaveBeenLastCalledWith([value[0], { input: 'serviceDate', test: { op: 'eq', value: { type: 'integer', value: 34 } } }]);
  await choose(user, /Decisions \/ 1 \/ Rules \/ 1 \/ Conditions \/ 1 \/ Test \/ Comparison operator/, 'In list');
  expect(onChange).toHaveBeenLastCalledWith([{ input: 'riskBand', test: { op: 'in', values: [{ type: 'string', value: '' }] } }, value[1]]);
  await choose(user, /Insert declared variable/, 'serviceDate');
  expect(onChange).toHaveBeenLastCalledWith([{ input: 'serviceDate', test: { op: 'any' } }, value[1]]);
});

test('booleans are a yes or no choice, multi-line text gets a text area, read-only forms stay disabled', async () => {
  const user = userEvent.setup();
  const onChange = vi.fn();
  const { unmount } = render(
    <DecisionFields value={{ required: true, factPath: 'p', unknown: 'hold', note: 'a\nb' }} path={['inputs', 0]} mint={mint} onChange={onChange} l={l} />,
  );
  await choose(user, /Inputs \/ 1 \/ Required/, 'No');
  expect(onChange).toHaveBeenLastCalledWith({ required: false, factPath: 'p', note: 'a\nb' });
  await user.type(screen.getByRole('textbox', { name: 'Inputs / 1 / note' }), 'c');
  expect(onChange).toHaveBeenLastCalledWith({ required: true, factPath: 'p', unknown: 'hold', note: 'a\nbc' });
  unmount();
  render(<DecisionFields value={[null]} path={['values']} readonly mint={mint} onChange={onChange} l={l} />);
  expect(screen.getByRole('button', { name: 'Remove entry with reference validation' })).toBeDisabled();
  expect(screen.getByRole('textbox', { name: 'Values / 1' })).toHaveValue('null');
});
