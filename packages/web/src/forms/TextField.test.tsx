import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test } from 'vitest';

import { a11yViolations } from '../test/axe';
import { TextArea, TextField } from './TextField';

test('the label names the input and the description is tied to it with aria-describedby', () => {
  render(<TextField label="Display name" description="Shown next to your work." />);
  const input = screen.getByRole('textbox', { name: 'Display name' });
  expect(input).toHaveAccessibleDescription('Shown next to your work.');
  expect(input).not.toHaveAttribute('aria-invalid', 'true');
});

test('a required field says so in text and to assistive technology', () => {
  render(<TextField label="Name" isRequired />);
  expect(screen.getByRole('textbox', { name: /Name \(required\)/ })).toBeRequired();
  expect(screen.getByText('(required)')).toBeInTheDocument();
});

test('an invalid field announces its message through aria-describedby and aria-errormessage, with a glyph', () => {
  render(<TextField label="Name" error="Use at least 2 characters." />);
  const input = screen.getByRole('textbox', { name: 'Name' });
  expect(input).toHaveAttribute('aria-invalid', 'true');
  expect(input).toHaveAccessibleDescription('Use at least 2 characters.');
  expect(document.querySelector('[data-icon="i-alert"]')).toHaveAttribute('aria-hidden', 'true');
});

test('validate runs as the value changes and the error clears when the value is fixed', async () => {
  const user = userEvent.setup();
  render(<TextField label="Port" validate={(v) => (/^\d+$/.test(v) ? null : 'Digits only.')} />);
  const input = screen.getByRole('textbox', { name: 'Port' });
  await user.type(input, 'ab');
  expect(input).toHaveAttribute('aria-invalid', 'true');
  expect(input).toHaveAccessibleDescription('Digits only.');
  await user.clear(input);
  await user.type(input, '80');
  expect(input).not.toHaveAttribute('aria-invalid', 'true');
  expect(input).not.toHaveAccessibleDescription('Digits only.');
});

test('a product error wins over a validate message, and isInvalid alone marks the field', () => {
  render(
    <>
      <TextField label="Name" defaultValue="x" validate={() => 'No.'} error="Taken." />
      <TextField label="Other" isInvalid />
    </>,
  );
  expect(screen.getByRole('textbox', { name: 'Name' })).toHaveAccessibleDescription('Taken.');
  expect(screen.getByRole('textbox', { name: 'Other' })).toHaveAttribute('aria-invalid', 'true');
});

test('masking, input hints and the form name reach the input', () => {
  render(<TextField label="Pin" isMasked inputMode="numeric" autoComplete="one-time-code" autoCorrect={false} name="pin" maxLength={6} testID="pin" />);
  const input = screen.getByTestId('pin');
  expect(input).toHaveAttribute('type', 'password');
  expect(input).toHaveAttribute('inputmode', 'numeric');
  expect(input).toHaveAttribute('autocomplete', 'one-time-code');
  expect(input).toHaveAttribute('spellcheck', 'false');
  expect(input).toHaveAttribute('name', 'pin');
  expect(input).toHaveAttribute('maxlength', '6');
});

test('a masked field is a password input even when it is asked to be multi-line', () => {
  render(<TextField label="Token" isMasked multiline defaultValue="abc" testID="token" />);
  const input = screen.getByTestId('token');
  expect(input.tagName).toBe('INPUT');
  expect(input).toHaveAttribute('type', 'password');
});

test('disabled and read-only fields cannot be edited', async () => {
  const user = userEvent.setup();
  render(
    <>
      <TextField label="Off" isDisabled defaultValue="x" />
      <TextField label="Read" isReadOnly defaultValue="y" />
    </>,
  );
  await user.type(screen.getByRole('textbox', { name: 'Off' }), 'abc');
  await user.type(screen.getByRole('textbox', { name: 'Read' }), 'abc');
  expect(screen.getByRole('textbox', { name: 'Off' })).toHaveValue('x');
  expect(screen.getByRole('textbox', { name: 'Read' })).toHaveValue('y');
});

test('a product replaces the required word', () => {
  render(<TextField label="Nom" isRequired labels={{ required: 'obligatoire' }} />);
  expect(screen.getByText('(obligatoire)')).toBeInTheDocument();
});

test('TextArea is a multi-line textbox with the same label, description and error behavior', async () => {
  const user = userEvent.setup();
  render(<TextArea label="Notes" description="Plain text." rows={3} error="Required." />);
  const area = screen.getByRole('textbox', { name: 'Notes' });
  expect(area.tagName).toBe('TEXTAREA');
  expect(area).toHaveAttribute('rows', '3');
  expect(area).toHaveAccessibleDescription(/Plain text\./);
  expect(area).toHaveAccessibleDescription(/Required\./);
  await user.type(area, 'a{Enter}b');
  expect(area).toHaveValue('a\nb');
});

test('axe finds no violations in any state', async () => {
  render(
    <>
      <TextField label="A" description="d" />
      <TextField label="B" isRequired error="bad" />
      <TextField label="C" isDisabled />
      <TextArea label="D" error="bad" />
    </>,
  );
  expect(await a11yViolations()).toEqual([]);
});
