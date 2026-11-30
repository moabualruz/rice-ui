import * as stylex from '@stylexjs/stylex';
import type { ReactNode } from 'react';
import { Dialog as AriaDialog, DialogTrigger, type Placement } from 'react-aria-components';
import { pressableTrigger } from '../aria/TriggerButton';
import { Popover as Surface } from '../forms/Popover';
import { o } from './styles';
import { useScrollFocus } from './useScrollFocus';

// Popover is a non-modal floating panel anchored to its trigger (disclosure of extra detail, a small form, a filter).
// React Aria supplies the positioning (flip and shift against the viewport), a dialog named by aria-label, Escape and
// outside-press dismissal, and the focus return to the trigger. For a list of actions use Menu; for a hint use Tooltip.

export type PopoverProps = {
  /** The element that toggles the popover; a kit Button (rendered as a React Aria trigger), a host element or a React Aria pressable. */
  trigger: ReactNode;
  /** Names the panel for assistive technology; required. */
  'aria-label': string;
  children: ReactNode;
  placement?: Placement;
  isOpen?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (isOpen: boolean) => void;
};

function Panel({ label, children }: { label: string; children: ReactNode }) {
  const scroll = useScrollFocus<HTMLDivElement>();
  return (
    <AriaDialog aria-label={label} className={stylex.props(o.panel).className ?? ''}>
      <div {...scroll} {...stylex.props(o.scroller)}>
        {children}
      </div>
    </AriaDialog>
  );
}

export function Popover({ trigger, children, placement = 'bottom start', isOpen, defaultOpen, onOpenChange, ...rest }: PopoverProps) {
  return (
    <DialogTrigger isOpen={isOpen} defaultOpen={defaultOpen} onOpenChange={onOpenChange}>
      {pressableTrigger(trigger)}
      <Surface placement={placement}>
        <Panel label={rest['aria-label']}>{children}</Panel>
      </Surface>
    </DialogTrigger>
  );
}
