import type { ButtonProps } from '@moabualruz/rice-ui-core/contracts';
import { type DOMAttributes, isValidElement, type ReactElement, type ReactNode, type Ref } from 'react';
import { Button as AriaButton, Focusable, Pressable } from 'react-aria-components';

import { ariaFromState, Button, buttonStyle, buttonType, renderLeadingIcon } from '../ui/Button';

// TriggerButton is internal and not exported from the package. React Aria overlay triggers (DialogTrigger, MenuTrigger,
// TooltipTrigger, a Popover trigger) need a React Aria pressable: they attach open state, focus return and ARIA through
// its press context. The public Button is a plain HTML button (strict-CSP safe, docs/CSP.md), so an overlay renders a
// product's Button trigger as this React Aria button with the same look and props. React Aria's usePress inserts its
// pressable stylesheet here, which is why the overlays stay outside the strict-CSP subset.
export function TriggerButton({
  children,
  leadingIcon,
  variant,
  small,
  onPress,
  onClick,
  isDisabled,
  disabled,
  isPending,
  onFocus,
  onBlur,
  type,
  title,
  autoFocus,
  id,
  'aria-label': ariaLabel,
  accessibilityLabel,
  accessibilityState,
  'aria-pressed': ariaPressed,
  'aria-expanded': ariaExpanded,
  'aria-describedby': describedBy,
  'aria-controls': controls,
  testID,
  ref,
}: ButtonProps<HTMLButtonElement>) {
  const press = onPress ?? onClick;
  const aria = ariaFromState({ accessibilityState, 'aria-pressed': ariaPressed, 'aria-expanded': ariaExpanded, isPending });
  return (
    <AriaButton
      type={buttonType(type, isPending)}
      ref={ref}
      id={id}
      autoFocus={autoFocus}
      isDisabled={isDisabled ?? disabled}
      isPending={isPending}
      aria-label={ariaLabel ?? accessibilityLabel}
      aria-describedby={describedBy}
      aria-controls={controls}
      aria-pressed={aria['aria-pressed']}
      aria-expanded={aria['aria-expanded']}
      data-testid={testID}
      onPress={press && (() => press())}
      onFocus={onFocus && (() => onFocus())}
      onBlur={onBlur && (() => onBlur())}
      className={buttonStyle(variant, small, isPending).className ?? ''}
      // React Aria resolves a separate React type package with its own ref cleanup symbol.
      render={({ ref: elementRef, ...props }) => <button type="button" {...props} ref={elementRef as Ref<HTMLButtonElement>} title={title} aria-busy={aria['aria-busy']} />}
    >
      {renderLeadingIcon(leadingIcon)}
      {children}
    </AriaButton>
  );
}

/**
 * pressableTrigger makes an overlay trigger a React Aria pressable: a kit Button (or its ActionButton alias) becomes a
 * TriggerButton with the same props, a host element (a plain `<button>` or `<a>`) is wrapped in React Aria's Pressable,
 * and anything else (already a React Aria component) is used as given.
 */
export function pressableTrigger(trigger: ReactNode): ReactNode {
  if (!isValidElement(trigger)) return trigger;
  if (trigger.type === Button) return <TriggerButton {...(trigger.props as ButtonProps<HTMLButtonElement>)} />;
  if (typeof trigger.type === 'string') return <Pressable>{trigger as ReactElement<DOMAttributes<HTMLElement>, string>}</Pressable>;
  return trigger;
}

/** focusableTrigger is pressableTrigger for a Tooltip: a host element is wrapped in React Aria's Focusable instead. */
export function focusableTrigger(trigger: ReactNode): ReactNode {
  if (!isValidElement(trigger)) return trigger;
  if (trigger.type === Button) return <TriggerButton {...(trigger.props as ButtonProps<HTMLButtonElement>)} />;
  if (typeof trigger.type === 'string') return <Focusable>{trigger as ReactElement<DOMAttributes<HTMLElement>, string>}</Focusable>;
  return trigger;
}
