import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { expect, test, vi } from 'vitest';

import { a11yViolations } from '../test/axe';
import { CodeEditor } from './CodeEditor';

test('a named text area; Format pretty-prints valid JSON and Tab leaves the field', async () => {
  const user = userEvent.setup();
  const change = vi.fn();
  render(
    <>
      <CodeEditor label="Mapping" defaultValue='{"a":[1]}' onChange={change} />
      <button type="button">After</button>
    </>,
  );
  const area = screen.getByRole('textbox', { name: 'Mapping' });
  expect(area).not.toHaveAttribute('aria-invalid');
  await user.click(screen.getByRole('button', { name: 'Format' }));
  expect(area).toHaveValue('{\n  "a": [\n    1\n  ]\n}');
  expect(change).toHaveBeenLastCalledWith('{\n  "a": [\n    1\n  ]\n}');
  area.focus();
  await user.tab();
  expect(screen.getByRole('button', { name: 'After' })).toHaveFocus();
});

test('invalid JSON marks the field invalid with line and column and disables Format', async () => {
  const user = userEvent.setup();
  render(<CodeEditor label="Mapping" defaultValue="" labels={{ invalidJson: (_m, line, column) => `Bad at ${line}:${column}` }} />);
  const area = screen.getByRole('textbox', { name: 'Mapping' });
  expect(screen.getByRole('button', { name: 'Format' })).toBeDisabled();
  await user.type(area, '{{"a"');
  expect(area).toHaveAttribute('aria-invalid', 'true');
  expect(screen.getByText(/^Bad at \d+:\d+$/)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Format' })).toBeDisabled();
  await user.clear(area);
  expect(area).not.toHaveAttribute('aria-invalid');
});

test('a product error shows next to the check; text mode and read only offer no Format', () => {
  render(
    <>
      <CodeEditor label="Server" defaultValue="{}" errorMessage="Refused by the server." />
      <CodeEditor label="Notes" language="text" defaultValue="{ not json" />
      <CodeEditor label="Locked" isReadOnly defaultValue="{}" />
    </>,
  );
  expect(screen.getByRole('textbox', { name: 'Server' })).toHaveAttribute('aria-invalid', 'true');
  expect(screen.getByText('Refused by the server.')).toBeInTheDocument();
  expect(screen.getByRole('textbox', { name: 'Notes' })).not.toHaveAttribute('aria-invalid');
  expect(screen.getByRole('textbox', { name: 'Locked' })).toHaveAttribute('readonly');
  expect(screen.getAllByRole('button', { name: 'Format' })).toHaveLength(1);
});

test('a controlled value follows the prop', async () => {
  const user = userEvent.setup();
  function Controlled() {
    const [value, setValue] = useState('{"b":2}');
    return <CodeEditor label="Controlled" value={value} onChange={setValue} isRequired />;
  }
  render(<Controlled />);
  await user.click(screen.getByRole('button', { name: 'Format' }));
  expect(screen.getByRole('textbox', { name: /Controlled/ })).toHaveValue('{\n  "b": 2\n}');
});

test('axe finds no violations, valid and invalid', async () => {
  render(
    <>
      <CodeEditor label="Valid" defaultValue="{}" description="An object." />
      <CodeEditor label="Broken" defaultValue="{" />
    </>,
  );
  expect(await a11yViolations()).toEqual([]);
});

test('Format keeps large and out of range numbers and escaped strings exactly as typed', async () => {
  const user = userEvent.setup();
  render(<CodeEditor label="Payload" defaultValue={'{"id":9007199254740993,"big":1e400,"s":"\\u00e9\\n"}'} />);
  await user.click(screen.getByRole('button', { name: 'Format' }));
  expect(screen.getByRole('textbox', { name: 'Payload' })).toHaveValue('{\n  "id": 9007199254740993,\n  "big": 1e400,\n  "s": "\\u00e9\\n"\n}');
});
