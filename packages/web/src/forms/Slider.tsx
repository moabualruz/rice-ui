import * as stylex from '@stylexjs/stylex';
import type { ReactNode } from 'react';
import { Slider as AriaSlider, type SliderProps as AriaSliderProps, SliderOutput, SliderThumb, SliderTrack } from 'react-aria-components';

import { Description, Label } from './Chrome';
import { defaultFormLabels, type FormLabels } from './labels';
import { f } from './styles';

// Slider is a React Aria slider with one thumb: role slider with its value, arrows step, Home and End jump to the
// ends, Page Up and Down take a larger step. The value is shown as text next to the label.
export type SliderProps = Omit<AriaSliderProps<number>, 'className' | 'style' | 'children'> & {
  label: string;
  description?: ReactNode;
  labels?: Partial<FormLabels>;
};

const s = stylex.create({
  fillWidth: (pct: string) => ({ width: pct }),
});

export function Slider({ label, description, labels, ...rest }: SliderProps) {
  const l = { ...defaultFormLabels, ...labels };
  return (
    <AriaSlider {...rest} className={stylex.props(f.field).className ?? ''}>
      <div {...stylex.props(f.sliderHead)}>
        <Label requiredLabel={l.required}>{label}</Label>
        <SliderOutput {...stylex.props(f.output)} />
      </div>
      <SliderTrack {...stylex.props(f.sliderTrack)}>
        {({ state }) => (
          <>
            <div {...stylex.props(f.sliderRail)} />
            <div {...stylex.props(f.sliderFill, s.fillWidth(`${state.getThumbPercent(0) * 100}%`))} />
            <SliderThumb
              className={({ isHovered, isFocusVisible, isDragging, isDisabled }) =>
                stylex.props(
                  f.sliderThumb,
                  isHovered && !isDisabled && f.sliderThumbHovered,
                  isFocusVisible && f.focused,
                  isDragging && f.sliderThumbDragging,
                  isDisabled && f.disabled,
                ).className ?? ''
              }
            />
          </>
        )}
      </SliderTrack>
      <Description>{description}</Description>
    </AriaSlider>
  );
}
