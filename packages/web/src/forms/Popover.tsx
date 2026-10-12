import * as stylex from '@stylexjs/stylex';
import type { ReactNode } from 'react';
import { Popover as AriaPopover, type PopoverProps as AriaPopoverProps } from 'react-aria-components';

import { f } from './styles';

// Popover is the floating surface of a select, a combo box or a menu: positioned against its trigger by React Aria
// (flip, shift, scroll lock off), closed by Escape and an outside press, with the focus returned to the trigger.
export function Popover({ children, ...rest }: Omit<AriaPopoverProps, 'className' | 'style' | 'children'> & { children: ReactNode }) {
  return (
    <AriaPopover {...rest} className={stylex.props(f.popover).className ?? ''}>
      {children}
    </AriaPopover>
  );
}
