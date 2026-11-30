import * as stylex from '@stylexjs/stylex';
import type { ReactElement, ReactNode } from 'react';
import { Tooltip as AriaTooltip, type Placement, TooltipTrigger } from 'react-aria-components';
import { focusableTrigger } from '../aria/TriggerButton';
import { o } from './styles';

// Tooltip is a short hint that supplements a control; it never carries information found nowhere else. React Aria
// shows it on keyboard focus and on pointer hover (not on touch), links it to the trigger with aria-describedby,
// and Escape dismisses it. The trigger must be focusable (a button, a link, a field).

export type TooltipProps = {
  /** The element the hint describes: a kit Button (rendered as a React Aria trigger), a host element or a React Aria focusable. */
  children: ReactElement;
  content: ReactNode;
  placement?: Placement;
  /** Milliseconds before the hint opens on hover; focus opens it at once. */
  delay?: number;
  isDisabled?: boolean;
  defaultOpen?: boolean;
};

export function Tooltip({ children, content, placement = 'top', delay = 400, isDisabled, defaultOpen }: TooltipProps) {
  return (
    <TooltipTrigger delay={delay} closeDelay={150} isDisabled={isDisabled} defaultOpen={defaultOpen}>
      {focusableTrigger(children)}
      <AriaTooltip placement={placement} offset={6} className={stylex.props(o.tooltip).className ?? ''}>
        {content}
      </AriaTooltip>
    </TooltipTrigger>
  );
}
