import * as stylex from '@stylexjs/stylex';
import type { ReactNode } from 'react';
import { Menu as AriaMenu, MenuItem as AriaMenuItem, MenuSection as AriaMenuSection, Header, type Key, MenuTrigger, type Placement, Separator } from 'react-aria-components';
import { pressableTrigger } from '../aria/TriggerButton';
import { Popover as Surface } from '../forms/Popover';
import { IconGlyph } from '../ui/Icon';
import { o } from './styles';

// Menu is the action menu: a trigger button that opens a list of commands. React Aria supplies role menu and menuitem,
// arrow-key movement, type-ahead, Home and End, Enter or Space to run, Escape to close with the focus returned to the
// trigger. The menu is named by its trigger button (React Aria wires aria-labelledby), so an icon-only trigger needs its
// own label. A destructive item is marked by its tone and by the product's own wording, never by color alone.

export type MenuItem = {
  id: string;
  label: string;
  icon?: string;
  isDisabled?: boolean;
  /** A destructive command; drawn in the danger color. */
  tone?: 'danger';
  /** A hint of the keyboard shortcut the product binds elsewhere; the menu itself does not bind it. */
  shortcut?: string;
};
export type MenuSection = { id: string; title?: string; items: MenuItem[] };

export type MenuProps = {
  /** The element that opens the menu: a kit Button (rendered as a React Aria trigger), a host element or a React Aria pressable. */
  trigger: ReactNode;
  /** Sections are separated by a rule and may carry a title. */
  sections: MenuSection[];
  onAction: (id: string) => void;
  placement?: Placement;
  isOpen?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (isOpen: boolean) => void;
};

const itemClass = ({ isFocused, isDisabled }: { isFocused: boolean; isDisabled: boolean }, danger: boolean) =>
  stylex.props(o.item, isFocused && o.itemFocused, isDisabled && o.itemDisabled, danger && o.itemDanger).className ?? '';

export function Menu({ trigger, sections, onAction, placement = 'bottom start', isOpen, defaultOpen, onOpenChange }: MenuProps) {
  return (
    <MenuTrigger isOpen={isOpen} defaultOpen={defaultOpen} onOpenChange={onOpenChange}>
      {pressableTrigger(trigger)}
      <Surface placement={placement}>
        <AriaMenu onAction={(key: Key) => onAction(String(key))} className={stylex.props(o.menu).className ?? ''}>
          {sections.map((section, index) => (
            <AriaMenuSection key={section.id}>
              {index > 0 && <Separator className={stylex.props(o.menuSeparator).className ?? ''} />}
              {section.title ? <Header className={stylex.props(o.menuHeader).className ?? ''}>{section.title}</Header> : null}
              {section.items.map((item) => (
                <AriaMenuItem key={item.id} id={item.id} textValue={item.label} isDisabled={item.isDisabled} className={(state) => itemClass(state, item.tone === 'danger')}>
                  <span {...stylex.props(o.itemLead)}>
                    {item.icon ? <IconGlyph name={item.icon} size={15} xstyle={o.itemIcon} /> : null}
                    <span>{item.label}</span>
                  </span>
                  {item.shortcut ? <kbd {...stylex.props(o.itemShortcut)}>{item.shortcut}</kbd> : null}
                </AriaMenuItem>
              ))}
            </AriaMenuSection>
          ))}
        </AriaMenu>
      </Surface>
    </MenuTrigger>
  );
}
