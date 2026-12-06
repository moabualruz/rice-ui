import * as stylex from '@stylexjs/stylex';
import type { ReactNode } from 'react';
import { Switch as AriaSwitch, type SwitchProps as AriaSwitchProps } from 'react-aria-components';

import { f } from './styles';

// Switch is a React Aria switch: role switch with the checked state, Space toggles. The thumb sits at the end when on,
// so the state is a position as well as a color.
export type SwitchProps = Omit<AriaSwitchProps, 'className' | 'style' | 'children'> & { children: ReactNode };

export function Switch({ children, ...rest }: SwitchProps) {
  return (
    <AriaSwitch {...rest} className={({ isDisabled }) => stylex.props(f.control, isDisabled && f.disabled).className ?? ''}>
      {({ isSelected, isHovered, isFocusVisible, isDisabled }) => (
        <>
          <span {...stylex.props(f.switchTrack, isHovered && !isDisabled && !isSelected && f.switchTrackHovered, isSelected && f.switchTrackOn, isFocusVisible && f.focused)}>
            <span {...stylex.props(f.switchThumb, isSelected && f.switchThumbOn)} />
          </span>
          <span>{children}</span>
        </>
      )}
    </AriaSwitch>
  );
}
