import { t } from '@moabualruz/rice-ui-tokens/tokens.stylex';
import * as stylex from '@stylexjs/stylex';
import type { Key, ReactNode } from 'react';
import { Disclosure as AriaDisclosure, DisclosureGroup as AriaDisclosureGroup, Button, DisclosurePanel, Heading } from 'react-aria-components';

// Disclosure is a React Aria disclosure on the tokens: a heading with a button that shows or hides its panel. Enter or
// Space toggles; the button carries aria-expanded and controls the panel. DisclosureGroup stacks several as an
// accordion: by default opening one closes the others, allowsMultipleExpanded keeps several open. The chevron turns
// with the state, so the state is not a color alone.

const s = stylex.create({
  group: { display: 'flex', flexDirection: 'column', minWidth: 0, color: t.fg },
  item: { minWidth: 0, borderBlockEndWidth: '1px', borderBlockEndStyle: 'solid', borderBlockEndColor: t.border },
  heading: { margin: 0, fontSize: 'inherit', fontWeight: t.fwEmph },
  trigger: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: t.sp4,
    width: '100%',
    minHeight: '36px',
    paddingBlock: t.sp3,
    paddingInline: t.sp4,
    borderWidth: 0,
    borderRadius: t.rSm,
    backgroundColor: 'transparent',
    color: t.fg,
    fontFamily: 'inherit',
    fontSize: 'inherit',
    fontWeight: t.fwEmph,
    textAlign: 'start',
    overflowWrap: 'anywhere',
    cursor: 'pointer',
    outlineStyle: 'none',
    transitionProperty: 'background-color, color, box-shadow',
    transitionDuration: t.durFast,
  },
  hovered: { backgroundColor: t.surface2, boxShadow: `inset 0 0 0 1px ${t.border}` },
  focused: { outlineStyle: 'solid', outlineWidth: '2px', outlineOffset: '-2px', outlineColor: t.focus },
  disabled: { opacity: 0.55, cursor: 'not-allowed' },
  chevron: { flexShrink: 0, color: t.fg3, transitionProperty: 'transform, color', transitionDuration: t.durFast },
  chevronOpen: { transform: 'rotate(180deg)', color: t.accentText },
  panel: { minWidth: 0, color: t.fg2, overflowWrap: 'anywhere' },
  panelBody: { paddingBlockStart: t.sp2, paddingBlockEnd: t.sp5, paddingInline: t.sp2 },
});

const Chevron = ({ open }: { open: boolean }) => (
  <svg
    width="12"
    height="12"
    viewBox="0 0 12 12"
    aria-hidden="true"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
    strokeLinecap="round"
    strokeLinejoin="round"
    {...stylex.props(s.chevron, open && s.chevronOpen)}
  >
    <path d="M2.5 4.5l3.5 3.5 3.5-3.5" />
  </svg>
);

export type DisclosureProps = {
  /** The trigger text; it names the button and the panel. */
  title: ReactNode;
  /** The panel shown while expanded. */
  children: ReactNode;
  /** The key of this disclosure inside a DisclosureGroup. */
  id?: string;
  defaultExpanded?: boolean;
  isExpanded?: boolean;
  onExpandedChange?: (expanded: boolean) => void;
  isDisabled?: boolean;
  /** Heading level of the trigger. Defaults to 3. */
  level?: 1 | 2 | 3 | 4 | 5 | 6;
};

export function Disclosure({ title, children, id, defaultExpanded, isExpanded, onExpandedChange, isDisabled, level = 3 }: DisclosureProps) {
  return (
    <AriaDisclosure
      id={id}
      defaultExpanded={defaultExpanded}
      isExpanded={isExpanded}
      onExpandedChange={onExpandedChange}
      isDisabled={isDisabled}
      className={stylex.props(s.item).className ?? ''}
    >
      {({ isExpanded: open }) => (
        <>
          <Heading level={level} className={stylex.props(s.heading).className ?? ''}>
            <Button
              slot="trigger"
              className={({ isHovered, isFocusVisible, isDisabled: off }) =>
                stylex.props(s.trigger, isHovered && !off && s.hovered, isFocusVisible && s.focused, off && s.disabled).className ?? ''
              }
            >
              <span>{title}</span>
              <Chevron open={open} />
            </Button>
          </Heading>
          <DisclosurePanel className={stylex.props(s.panel).className ?? ''}>
            <div {...stylex.props(s.panelBody)}>{children}</div>
          </DisclosurePanel>
        </>
      )}
    </AriaDisclosure>
  );
}

export type DisclosureGroupProps = {
  /** Disclosure children, each with an id. */
  children: ReactNode;
  /** True keeps several panels open; false (the default) closes the others when one opens. */
  allowsMultipleExpanded?: boolean;
  defaultExpandedKeys?: string[];
  expandedKeys?: string[];
  onExpandedChange?: (keys: string[]) => void;
  isDisabled?: boolean;
};

export function DisclosureGroup({ children, allowsMultipleExpanded, defaultExpandedKeys, expandedKeys, onExpandedChange, isDisabled }: DisclosureGroupProps) {
  return (
    <AriaDisclosureGroup
      allowsMultipleExpanded={allowsMultipleExpanded}
      defaultExpandedKeys={defaultExpandedKeys}
      expandedKeys={expandedKeys}
      onExpandedChange={onExpandedChange ? (keys: Set<Key>) => onExpandedChange([...keys].map(String)) : undefined}
      isDisabled={isDisabled}
      className={stylex.props(s.group).className ?? ''}
    >
      {children}
    </AriaDisclosureGroup>
  );
}
