import type { ButtonProps } from '@moabualruz/rice-ui-core/contracts';
import { t } from '@moabualruz/rice-ui-tokens/tokens.stylex';
import * as stylex from '@stylexjs/stylex';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type ComponentProps, createRef } from 'react';
import { expect, expectTypeOf, test, vi } from 'vitest';

import { ActionButton } from '../aria/ActionButton';
import { Dialog } from '../aria/Dialog';
import { focusableTrigger, pressableTrigger, TriggerButton } from '../aria/TriggerButton';
import { Menu } from '../overlays/Menu';
import { Tooltip } from '../overlays/Tooltip';
import { Button } from './Button';
import { bp } from './media.stylex';

const dangerLook = stylex.create({
  button: {
    backgroundColor: { default: t.dangerActionBg, [bp.hover]: { default: t.dangerActionBg, ':hover': t.dangerActionHover } },
    color: t.dangerActionFg,
    boxShadow: `inset 0 0 0 1px ${t.dangerActionBorder}`,
  },
});
const classesOf = (value: string | null | undefined) => (value ?? '').split(/\s+/).filter(Boolean);

test.each([Button, TriggerButton])('only the danger variant takes the destructive button roles in %p', (AnyButton) => {
  render(
    <>
      <AnyButton variant="danger">Delete</AnyButton>
      <AnyButton variant="danger" isDisabled>
        Delete later
      </AnyButton>
      <AnyButton>Cancel</AnyButton>
    </>,
  );
  const look = classesOf(stylex.props(dangerLook.button).className);
  expect(look.length).toBeGreaterThan(0);
  const classes = (name: string) => classesOf(screen.getByRole('button', { name }).getAttribute('class'));
  expect(classes('Delete')).toEqual(expect.arrayContaining(look));
  expect(classes('Delete later')).toEqual(expect.arrayContaining(look));
  for (const c of look) expect(classes('Cancel'), c).not.toContain(c);
  expect(screen.getByRole('button', { name: 'Delete later' })).toBeDisabled();
});

test('the renderer takes exactly the shared contract, and ActionButton is the same component', () => {
  expectTypeOf<ComponentProps<typeof Button>>().toEqualTypeOf<ButtonProps<HTMLButtonElement>>();
  expect(ActionButton).toBe(Button);
});

test('the former web props still work: onClick runs on press, disabled disables, type and title pass through', async () => {
  const user = userEvent.setup();
  const click = vi.fn();
  const { rerender } = render(
    <Button onClick={click} type="submit" title="Send the form">
      Send
    </Button>,
  );
  const button = screen.getByRole('button', { name: 'Send' });
  expect(button).toHaveAttribute('type', 'submit');
  expect(button).toHaveAttribute('title', 'Send the form');
  await user.click(button);
  expect(click).toHaveBeenCalledTimes(1);
  rerender(
    <Button disabled onClick={click}>
      Send
    </Button>,
  );
  expect(screen.getByRole('button', { name: 'Send' })).toBeDisabled();
});

test('onPress wins over onClick; the native names map to web ARIA; native-only props are ignored', async () => {
  const user = userEvent.setup();
  const press = vi.fn();
  const click = vi.fn();
  const focus = vi.fn();
  const blur = vi.fn();
  const ref = createRef<HTMLButtonElement>();
  render(
    <Button
      ref={ref}
      id="filters"
      testID="filters-button"
      onPress={press}
      onClick={click}
      onFocus={focus}
      onBlur={blur}
      onLongPress={() => undefined}
      accessibilityLabel="Open the filters"
      accessibilityHint="Shows the filter panel"
      accessibilityState={{ selected: true, expanded: false }}
      aria-describedby="hint"
      aria-controls="panel"
    >
      Filters
    </Button>,
  );
  const button = screen.getByRole('button', { name: 'Open the filters' });
  expect(ref.current).toBe(button);
  expect(button).toHaveAttribute('id', 'filters');
  expect(button).toHaveAttribute('data-testid', 'filters-button');
  expect(button).toHaveAttribute('aria-pressed', 'true');
  expect(button).toHaveAttribute('aria-expanded', 'false');
  expect(button).toHaveAttribute('aria-describedby', 'hint');
  expect(button).toHaveAttribute('aria-controls', 'panel');
  expect(button).toHaveAttribute('type', 'button');
  await user.click(button);
  expect(press).toHaveBeenCalledTimes(1);
  expect(click).not.toHaveBeenCalled();
  expect(focus).toHaveBeenCalled();
  await user.tab();
  expect(blur).toHaveBeenCalled();
});

test('a pending button is focusable, busy and ignores presses; a button without a handler does nothing', async () => {
  const user = userEvent.setup();
  const press = vi.fn();
  render(
    <>
      <Button isPending onPress={press} aria-pressed={false} aria-expanded>
        Saving
      </Button>
      <Button accessibilityState={{ busy: true }}>Idle</Button>
    </>,
  );
  const button = screen.getByRole('button', { name: 'Saving' });
  expect(button).toHaveAttribute('aria-disabled', 'true');
  expect(button).toHaveAttribute('aria-busy', 'true');
  expect(button).toHaveAttribute('aria-pressed', 'false');
  expect(button).toHaveAttribute('aria-expanded', 'true');
  await user.click(button);
  expect(press).not.toHaveBeenCalled();
  expect(screen.getByRole('button', { name: 'Idle' })).toHaveAttribute('aria-busy', 'true');
  await user.click(screen.getByRole('button', { name: 'Idle' }));
});

test.each([Button, TriggerButton])('pending form buttons suppress submission and reset in %p', async (FormButton) => {
  const user = userEvent.setup();
  const submit = vi.fn((event: React.SubmitEvent<HTMLFormElement>) => event.preventDefault());
  const reset = vi.fn();
  const { rerender } = render(
    <form onSubmit={submit} onReset={reset}>
      <FormButton isPending type="submit">
        Save
      </FormButton>
      <FormButton isPending type="reset">
        Clear
      </FormButton>
    </form>,
  );
  await user.tab();
  expect(screen.getByRole('button', { name: 'Save' })).toHaveFocus();
  await user.keyboard('{Enter}');
  await user.click(screen.getByRole('button', { name: 'Clear' }));
  expect(submit).not.toHaveBeenCalled();
  expect(reset).not.toHaveBeenCalled();

  rerender(
    <form onSubmit={submit} onReset={reset}>
      <FormButton type="submit">Save</FormButton>
      <FormButton type="reset">Clear</FormButton>
    </form>,
  );
  await user.click(screen.getByRole('button', { name: 'Save' }));
  await user.click(screen.getByRole('button', { name: 'Clear' }));
  expect(submit).toHaveBeenCalledTimes(1);
  expect(reset).toHaveBeenCalledTimes(1);
});

test('an overlay renders a Button trigger as the internal React Aria button, which opens it', async () => {
  const user = userEvent.setup();
  const press = vi.fn();
  const ref = createRef<HTMLButtonElement>();
  render(
    <Dialog
      title="Details"
      trigger={
        <Button ref={ref} title="Open the details dialog" accessibilityState={{ busy: true }} onPress={press}>
          Open details
        </Button>
      }
    >
      <p>Body</p>
    </Dialog>,
  );
  const trigger = screen.getByRole('button', { name: 'Open details' });
  expect(ref.current).toBe(trigger);
  expect(trigger).toHaveAttribute('title', 'Open the details dialog');
  expect(trigger).toHaveAttribute('aria-busy', 'true');
  await user.click(trigger);
  expect(await screen.findByRole('dialog', { name: 'Details' })).toBeInTheDocument();
  expect(press).toHaveBeenCalledTimes(1);
});

test('a host element trigger is wrapped in a React Aria pressable that opens the dialog', async () => {
  const user = userEvent.setup();
  render(
    <Dialog title="Host" trigger={<button type="button">Open host</button>}>
      <p>Body</p>
    </Dialog>,
  );
  await user.click(screen.getByRole('button', { name: 'Open host' }));
  expect(await screen.findByRole('dialog', { name: 'Host' })).toBeInTheDocument();
});

test('a menu opens from an ActionButton trigger, the deprecated alias of Button', async () => {
  const user = userEvent.setup();
  render(<Menu trigger={<ActionButton>Actions</ActionButton>} sections={[{ id: 'main', items: [{ id: 'run', label: 'Run' }] }]} onAction={() => undefined} />);
  await user.click(screen.getByRole('button', { name: 'Actions' }));
  expect(await screen.findByRole('menuitem', { name: 'Run' })).toBeInTheDocument();
});

test('a Tooltip renders a Button trigger as a focusable React Aria button and shows the hint on focus', async () => {
  const user = userEvent.setup();
  render(
    <Tooltip content="Runs the job again">
      <Button>Retry</Button>
    </Tooltip>,
  );
  await user.tab();
  expect(await screen.findByRole('tooltip')).toHaveTextContent('Runs the job again');
});

test('the trigger helpers leave other nodes alone and map every Button prop onto the React Aria button', async () => {
  const user = userEvent.setup();
  expect(pressableTrigger('text')).toBe('text');
  expect(focusableTrigger(null)).toBeNull();
  const custom = <TriggerButton>Custom</TriggerButton>;
  expect(pressableTrigger(custom)).toBe(custom);
  expect(focusableTrigger(custom)).toBe(custom);
  const click = vi.fn();
  const focus = vi.fn();
  const blur = vi.fn();
  render(
    <>
      {focusableTrigger(<span>Host span</span>)}
      <TriggerButton
        onClick={click}
        onFocus={focus}
        onBlur={blur}
        disabled={false}
        variant="danger"
        small
        accessibilityLabel="Remove"
        accessibilityState={{ selected: true }}
        testID="remove"
        id="remove"
        aria-describedby="why"
        aria-controls="list"
      >
        X
      </TriggerButton>
      <TriggerButton isPending>Waiting</TriggerButton>
    </>,
  );
  const button = screen.getByRole('button', { name: 'Remove' });
  expect(button).toHaveAttribute('aria-pressed', 'true');
  expect(button).toHaveAttribute('data-testid', 'remove');
  await user.click(button);
  expect(click).toHaveBeenCalledTimes(1);
  expect(focus).toHaveBeenCalled();
  await user.tab();
  expect(blur).toHaveBeenCalled();
  expect(screen.getByText('Host span')).toBeInTheDocument();
});

test('a leading icon is decorative and keeps the accessible name', () => {
  render(
    <>
      <Button leadingIcon={<svg aria-label="Download" role="img" />}>Download report</Button>
      <Button leadingIcon={<svg aria-label="Trash" role="img" />} accessibilityLabel="Delete the record">
        Delete
      </Button>
    </>,
  );
  expect(screen.getByRole('button', { name: 'Download report' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Delete the record' })).toBeInTheDocument();
  expect(screen.queryByRole('img', { name: 'Download' })).toBeNull();
});

test('a leading icon sits before the label for RTL flex order, and no icon means no wrapper', () => {
  const { rerender } = render(
    <div dir="rtl">
      <Button leadingIcon={<svg data-testid="leading" />}>حفظ</Button>
    </div>,
  );
  const rtlButton = screen.getByRole('button', { name: 'حفظ' });
  const wrapper = screen.getByTestId('leading').parentElement;
  expect(rtlButton.parentElement).toHaveAttribute('dir', 'rtl');
  expect(wrapper?.getAttribute('aria-hidden')).toBe('true');
  expect(wrapper?.parentElement).toBe(rtlButton);
  expect(wrapper?.nextSibling?.textContent).toBe('حفظ');

  rerender(<Button>Plain</Button>);
  const plainButton = screen.getByRole('button', { name: 'Plain' });
  expect(plainButton.querySelector('span')).toBeNull();
  expect(plainButton).toHaveTextContent('Plain');

  for (const leadingIcon of [null, undefined, false]) {
    rerender(<Button leadingIcon={leadingIcon}>Plain</Button>);
    expect(screen.getByRole('button', { name: 'Plain' }).querySelector('span')).toBeNull();
  }
});

test('an overlay trigger keeps a decorative leading icon and omits the wrapper when absent', () => {
  const { rerender } = render(
    <Dialog title="Icon dialog" trigger={<Button leadingIcon={<svg data-testid="dialog-icon" aria-label="Open" role="img" />}>Open dialog</Button>}>
      <p>Body</p>
    </Dialog>,
  );
  const withIcon = screen.getByRole('button', { name: 'Open dialog' });
  const iconWrapper = screen.getByTestId('dialog-icon').parentElement;
  expect(iconWrapper).toHaveAttribute('aria-hidden', 'true');
  expect(iconWrapper?.parentElement).toBe(withIcon);
  expect(screen.queryByRole('img', { name: 'Open' })).toBeNull();

  for (const leadingIcon of [null, undefined, false]) {
    rerender(
      <Dialog title="Icon dialog" trigger={<Button leadingIcon={leadingIcon}>Plain dialog</Button>}>
        <p>Body</p>
      </Dialog>,
    );
    const plain = screen.getByRole('button', { name: 'Plain dialog' });
    expect(plain.querySelector('span')).toBeNull();
  }
});
