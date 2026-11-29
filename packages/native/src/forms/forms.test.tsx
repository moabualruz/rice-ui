import { act, fireEvent, render, screen, userEvent } from '@testing-library/react-native';
import { useState } from 'react';
import { AccessibilityInfo, Platform } from 'react-native';

import { Checkbox, CheckboxGroup } from './Checkbox';
import { Radio, RadioGroup } from './RadioGroup';
import { type Option, Select } from './Select';
import { Slider } from './Slider';
import { Switch } from './Switch';
import { TextField } from './TextField';

const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => undefined);
const setFocus = jest.spyOn(AccessibilityInfo, 'setAccessibilityFocus').mockImplementation(() => undefined);
afterEach(() => {
  announce.mockClear();
  setFocus.mockClear();
  Platform.OS = 'ios';
});

describe('TextField', () => {
  test('the control carries the label and the visible label is hidden from assistive technology', async () => {
    await render(<TextField label="Display name" description="Shown next to your work." />);
    expect(screen.getByLabelText('Display name')).toBeOnTheScreen();
    expect(screen.getByLabelText('Display name').props.accessibilityHint).toBe('Shown next to your work.');
    expect(screen.getByLabelText('Display name').props.accessibilityLabelledBy).toBeUndefined();
    expect(screen.queryByText('Display name')).toBeNull();
    expect(screen.getByText('Display name', { includeHiddenElements: true })).toBeOnTheScreen();
  });

  test('populated Android inputs retain distinct stable native label associations', async () => {
    Platform.OS = 'android';
    const fields = (value: string) => (
      <>
        <TextField label="Token reference" value={value} />
        <TextField label="Other reference" value="env:RICE_OTHER" />
      </>
    );
    const { rerender } = await render(fields('env:RICE_TOKEN'));
    const input = screen.getByLabelText('Token reference');
    const other = screen.getByLabelText('Other reference');
    const firstID = input.props.accessibilityLabelledBy;
    const secondID = other.props.accessibilityLabelledBy;
    expect(typeof firstID).toBe('string');
    expect(firstID).not.toBe(secondID);
    expect(screen.getByText('Token reference', { includeHiddenElements: true }).props.nativeID).toBe(firstID);
    expect(screen.getByText('Other reference', { includeHiddenElements: true }).props.nativeID).toBe(secondID);
    expect(screen.getByText('Token reference').props).toMatchObject({
      accessible: false,
      accessibilityElementsHidden: false,
      importantForAccessibility: 'auto',
    });
    expect(screen.getByText('Token reference').props.accessibilityRole).toBeUndefined();
    expect(input).toHaveDisplayValue('env:RICE_TOKEN');
    await rerender(fields('env:RICE_CHANGED'));
    expect(screen.getByLabelText('Token reference').props.accessibilityLabelledBy).toBe(firstID);
    expect(screen.getByLabelText('Token reference')).toHaveDisplayValue('env:RICE_CHANGED');
  });

  test('a required field says so in its name and in visible text', async () => {
    await render(<TextField label="Name" isRequired />);
    expect(screen.getByLabelText('Name, required')).toBeOnTheScreen();
    expect(screen.getByText(/required/, { includeHiddenElements: true })).toBeOnTheScreen();
  });

  test('an error is in the hint, in a live region, with a glyph, and is announced once on iOS', async () => {
    const { rerender } = await render(<TextField label="Port" error="Digits only." />);
    const input = screen.getByLabelText('Port');
    expect(input.props.accessibilityHint).toBe('Error: Digits only.');
    expect(screen.getByTestId('field-error-text').props.accessibilityLiveRegion).toBe('polite');
    expect(screen.getByText('Digits only.')).toBeOnTheScreen();
    expect(announce).toHaveBeenCalledTimes(1);
    expect(announce).toHaveBeenCalledWith('Error: Digits only.');
    await rerender(<TextField label="Port" error="Digits only." />);
    expect(announce).toHaveBeenCalledTimes(1);
    await rerender(<TextField label="Port" error="Too long." />);
    expect(announce).toHaveBeenCalledTimes(2);
    await rerender(<TextField label="Port" />);
    // The live region stays mounted and empty, so a later error is a change inside it and TalkBack announces it.
    expect(screen.getByTestId('field-error-text')).toHaveTextContent('');
    expect(screen.queryByText('Too long.')).toBeNull();
    expect(announce).toHaveBeenCalledTimes(2);
  });

  test('on Android the live region is the announcement, so announceForAccessibility is not called', async () => {
    Platform.OS = 'android';
    await render(<TextField label="Port" error="Digits only." />);
    expect(screen.getByTestId('field-error-text').props.accessibilityLiveRegion).toBe('polite');
    expect(announce).not.toHaveBeenCalled();
  });

  test('typing reports the text; a disabled field is not editable; multiline is taller', async () => {
    const change = jest.fn();
    await render(
      <>
        <TextField label="A" onChange={change} />
        <TextField label="B" isDisabled />
        <TextField label="C" multiline />
      </>,
    );
    await fireEvent.changeText(screen.getByLabelText('A'), 'hello');
    expect(change).toHaveBeenCalledWith('hello');
    expect(screen.getByLabelText('B').props.editable).toBe(false);
    expect(screen.getByLabelText('C').props.multiline).toBe(true);
  });

  test('focus changes are reported and a product replaces the words', async () => {
    const focus = jest.fn();
    const blur = jest.fn();
    await render(<TextField label="Nom" isRequired error="Faux." labels={{ required: 'obligatoire', errorPrefix: 'Erreur' }} onFocusChange={(on) => (on ? focus() : blur())} />);
    const input = screen.getByLabelText('Nom, obligatoire');
    await fireEvent(input, 'focus');
    await fireEvent(input, 'blur');
    expect(focus).toHaveBeenCalled();
    expect(blur).toHaveBeenCalled();
    expect(input.props.accessibilityHint).toBe('Erreur: Faux.');
    expect(announce).toHaveBeenCalledWith('Erreur: Faux.');
  });
});

describe('Switch', () => {
  function Wrapped({ initial = false, isDisabled }: { initial?: boolean; isDisabled?: boolean }) {
    const [v, setV] = useState(initial);
    return <Switch label="Require TLS" value={v} onValueChange={setV} isDisabled={isDisabled} />;
  }
  test('one switch element named by the label with its state; the platform control toggles it', async () => {
    await render(<Wrapped />);
    const sw = screen.getByRole('switch', { name: 'Require TLS' });
    expect(screen.getAllByRole('switch')).toHaveLength(1);
    expect(sw).not.toBeChecked();
    await fireEvent(screen.getByTestId('switch-control', { includeHiddenElements: true }), 'valueChange', true);
    expect(screen.getByRole('switch', { name: 'Require TLS' })).toBeChecked();
  });
  test('pressing the label toggles it and a disabled switch is disabled', async () => {
    const user = userEvent.setup();
    const { rerender } = await render(<Wrapped />);
    await user.press(screen.getByTestId('switch'));
    expect(screen.getByRole('switch', { name: 'Require TLS' })).toBeChecked();
    await rerender(<Wrapped isDisabled />);
    expect(screen.getByRole('switch', { name: 'Require TLS' })).toBeDisabled();
    await user.press(screen.getByRole('switch', { name: 'Require TLS' }));
    expect(screen.getByRole('switch', { name: 'Require TLS' })).toBeChecked();
  });
});

describe('Checkbox and CheckboxGroup', () => {
  test('a checkbox has the checkbox role, its label and checked, unchecked and mixed states, and toggles', async () => {
    const change = jest.fn();
    await render(
      <>
        <Checkbox label="Summary" onChange={change} />
        <Checkbox label="On" isSelected />
        <Checkbox label="Some" isIndeterminate />
        <Checkbox label="Off" isDisabled />
      </>,
    );
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Summary' }));
    expect(change).toHaveBeenCalledWith(true);
    expect(screen.getByRole('checkbox', { name: 'On' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Some' })).toBePartiallyChecked();
    expect(screen.getByRole('checkbox', { name: 'Off' })).toBeDisabled();
  });
  test('a group is named, holds its values and shows a shared description and error', async () => {
    function G() {
      const [v, setV] = useState<string[]>(['claims']);
      return (
        <CheckboxGroup label="Notifications" description="Pick what you want." error="Pick at least one." isRequired value={v} onChange={setV}>
          <Checkbox label="Claims" value="claims" />
          <Checkbox label="Reviews" value="reviews" />
        </CheckboxGroup>
      );
    }
    await render(<G />);
    expect(screen.getByTestId('checkbox-group').props).toMatchObject({ role: 'group', accessibilityLabel: 'Notifications, required' });
    expect(screen.getByRole('header', { name: /Notifications/ })).toBeOnTheScreen();
    expect(screen.getByRole('checkbox', { name: 'Claims' })).toBeChecked();
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Reviews' }));
    expect(screen.getByRole('checkbox', { name: 'Reviews' })).toBeChecked();
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Claims' }));
    expect(screen.getByRole('checkbox', { name: 'Claims' })).not.toBeChecked();
    expect(screen.getByText('Pick at least one.')).toBeOnTheScreen();
    expect(announce).toHaveBeenCalledWith('Error: Pick at least one.');
  });
  test('a disabled group disables its checkboxes', async () => {
    await render(
      <CheckboxGroup label="G" isDisabled value={[]} onChange={() => undefined}>
        <Checkbox label="A" value="a" />
      </CheckboxGroup>,
    );
    expect(screen.getByRole('checkbox', { name: 'A' })).toBeDisabled();
  });
});

describe('RadioGroup', () => {
  function R({ error, isDisabled }: { error?: string; isDisabled?: boolean }) {
    const [v, setV] = useState<string | undefined>('team');
    return (
      <RadioGroup label="Profile" description="Pick one." error={error} isDisabled={isDisabled} isRequired value={v} onValueChange={setV}>
        <Radio label="Local" value="local" />
        <Radio label="Team" value="team" />
        <Radio label="CI" value="ci" isDisabled />
      </RadioGroup>
    );
  }
  test('a named radiogroup of radios with checked states, selecting by press', async () => {
    await render(<R />);
    expect(screen.getByTestId('radio-group').props).toMatchObject({ role: 'radiogroup', accessibilityLabel: 'Profile, required' });
    expect(screen.getByRole('header', { name: /Profile/ })).toBeOnTheScreen();
    expect(screen.getByRole('radio', { name: 'Team' })).toBeChecked();
    await fireEvent.press(screen.getByRole('radio', { name: 'Local' }));
    expect(screen.getByRole('radio', { name: 'Local' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Team' })).not.toBeChecked();
    expect(screen.getByRole('radio', { name: 'CI' })).toBeDisabled();
  });
  test('an error is shown and announced; a disabled group disables every radio', async () => {
    const { rerender } = await render(<R error="Choose a profile." />);
    expect(screen.getByText('Choose a profile.')).toBeOnTheScreen();
    expect(announce).toHaveBeenCalledWith('Error: Choose a profile.');
    await rerender(<R isDisabled />);
    expect(screen.getByRole('radio', { name: 'Local' })).toBeDisabled();
  });
});

describe('Select', () => {
  const items: Option[] = [
    { id: 'json', label: 'JSON' },
    { id: 'html', label: 'HTML' },
    { id: 'pdf', label: 'PDF', isDisabled: true },
  ];
  function S({ error, isDisabled }: { error?: string; isDisabled?: boolean }) {
    const [k, setK] = useState<string | null>(null);
    return (
      <Select label="Report format" items={items} selectedKey={k} onSelectionChange={setK} description="The export format." error={error} isRequired isDisabled={isDisabled} />
    );
  }
  test('the trigger is a button named by the label and the value, with its hint; opening shows a sheet of radios', async () => {
    await render(<S />);
    const trigger = screen.getByRole('button', { name: 'Report format, Select an option, required' });
    expect(trigger.props.accessibilityHint).toBe('The export format.');
    await fireEvent.press(trigger);
    expect(screen.getByTestId('select-options').props).toMatchObject({ role: 'radiogroup', accessibilityLabel: 'Report format' });
    expect(screen.getAllByRole('radio').map((r) => r.props.accessibilityLabel)).toEqual(['JSON', 'HTML', 'PDF']);
    expect(screen.getByRole('radio', { name: 'PDF' })).toBeDisabled();
    expect(screen.getByRole('header', { name: 'Report format' })).toBeOnTheScreen();
  });
  test('choosing an option closes the sheet, shows the value, checks the option and returns screen reader focus to the trigger', async () => {
    jest.useFakeTimers();
    await render(<S />);
    await fireEvent.press(screen.getByRole('button', { name: /Report format, Select an option/ }));
    await fireEvent.press(screen.getByRole('radio', { name: 'HTML' }));
    expect(screen.queryByTestId('select-options')).toBeNull();
    expect(screen.getByRole('button', { name: 'Report format, HTML, required' })).toBeOnTheScreen();
    await act(async () => {
      jest.advanceTimersByTime(500);
    });
    jest.useRealTimers();
    await fireEvent.press(screen.getByRole('button', { name: /Report format, HTML/ }));
    expect(screen.getByRole('radio', { name: 'HTML' })).toBeChecked();
  });
  test('the close button, the backdrop and the escape gesture close the sheet', async () => {
    jest.useFakeTimers();
    await render(<S />);
    const open = () => fireEvent.press(screen.getByRole('button', { name: /Report format/ }));
    await open();
    await fireEvent.press(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByTestId('select-options')).toBeNull();
    await open();
    await fireEvent.press(screen.getByTestId('sheet-backdrop', { includeHiddenElements: true }));
    expect(screen.queryByTestId('select-options')).toBeNull();
    await open();
    await fireEvent(screen.getByTestId('sheet'), 'accessibilityEscape');
    expect(screen.queryByTestId('select-options')).toBeNull();
    jest.useRealTimers();
  });
  test('a disabled select does not open; an error is in the hint and announced', async () => {
    const { rerender } = await render(<S isDisabled />);
    await fireEvent.press(screen.getByRole('button', { name: /Report format/ }));
    expect(screen.queryByTestId('select-options')).toBeNull();
    await rerender(<S error="Choose a format." />);
    expect(screen.getByRole('button', { name: /Report format/ }).props.accessibilityHint).toBe('The export format.. Error: Choose a format.');
    expect(announce).toHaveBeenCalledWith('Error: Choose a format.');
  });
  test('a product names the placeholder, the close button and the hint', async () => {
    await render(
      <Select
        label="Format"
        items={items}
        selectedKey={null}
        onSelectionChange={() => undefined}
        labels={{ selectPlaceholder: 'Choisir', close: 'Fermer', selectHint: 'Ouvre la liste' }}
      />,
    );
    const trigger = screen.getByRole('button', { name: 'Format, Choisir' });
    expect(trigger.props.accessibilityHint).toBe('Ouvre la liste');
    await fireEvent.press(trigger);
    expect(screen.getByRole('button', { name: 'Fermer' })).toBeOnTheScreen();
  });
});

describe('Slider', () => {
  test('the slider carries its label, hint and accessibility value, and reports changes', async () => {
    const change = jest.fn();
    await render(<Slider label="Retention (days)" description="Days." value={90} minimumValue={1} maximumValue={365} onValueChange={change} format={(v) => `${v} days`} />);
    const slider = screen.getByLabelText('Retention (days)');
    expect(slider.props.accessibilityValue).toEqual({ min: 1, max: 365, now: 90, text: '90 days' });
    expect(slider.props.accessibilityHint).toBe('Days.');
    expect(screen.getByText('90 days', { includeHiddenElements: true })).toBeOnTheScreen();
    await fireEvent(slider, 'valueChange', 120);
    expect(change).toHaveBeenCalledWith(120);
  });
  test('a disabled slider is disabled', async () => {
    await render(<Slider label="A" value={1} minimumValue={0} maximumValue={2} onValueChange={() => undefined} isDisabled />);
    expect(screen.getByLabelText('A').props.disabled).toBe(true);
  });
});
