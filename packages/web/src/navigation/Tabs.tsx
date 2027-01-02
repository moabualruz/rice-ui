import type { TabsProps } from '@moabualruz/rice-ui-core/contracts';
import { t } from '@moabualruz/rice-ui-tokens/tokens.stylex';
import * as stylex from '@stylexjs/stylex';
import { forwardRef, useImperativeHandle, useRef } from 'react';
import { Tabs as AriaTabs, Tab, TabList, TabPanel } from 'react-aria-components';

import { IconGlyph } from '../ui/Icon';

// Tabs are React Aria tabs on the tokens: a tablist of tab buttons over one panel. Arrow keys move between tabs (left and
// right, or up and down when vertical; mirrored in right-to-left), Home and End jump to the ends, and a disabled tab is
// skipped. Automatic activation selects the tab that gets focus; manual activation waits for Enter or Space. The selected
// tab is marked by a bar as well as by its color, so the state is not a color alone.

export type { TabItem, TabsProps } from '@moabualruz/rice-ui-core/contracts';

export interface TabsHandle {
  focus: () => void;
}

const s = stylex.create({
  reason: { margin: 0, color: t.fg2, fontSize: t.fs1 },
  root: { display: 'flex', flexDirection: 'column', gap: t.sp5, minWidth: 0, color: t.fg },
  rootVertical: { flexDirection: 'row' },
  list: {
    display: 'inline-flex',
    width: 'fit-content',
    maxWidth: '100%',
    flexWrap: 'wrap',
    gap: t.sp1,
    padding: '3px',
    borderRadius: t.rMd,
    backgroundColor: t.surfaceSunk,
    boxShadow: `inset 0 0 0 1px ${t.border}`,
  },
  listVertical: {
    flexDirection: 'column',
    flexWrap: 'nowrap',
    padding: '4px',
    flexShrink: 0,
    alignSelf: 'flex-start',
  },
  tab: {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: t.sp3,
    minHeight: '32px',
    minInlineSize: t.targetMin,
    paddingBlock: t.sp2,
    paddingInline: t.sp5,
    borderRadius: t.rSm,
    backgroundColor: 'transparent',
    color: t.fg2,
    fontWeight: t.fwEmph,
    // A long label wraps inside its tab, so a narrow screen never scrolls sideways.
    maxWidth: '100%',
    overflowWrap: 'anywhere',
    cursor: 'pointer',
    outlineStyle: 'none',
    position: 'relative',
    boxShadow: 'none',
    transitionProperty: 'background-color, color, box-shadow',
    transitionDuration: t.durFast,
    transitionTimingFunction: t.easeOut,
  },
  tabVertical: {
    justifyContent: 'flex-start',
    width: '100%',
    borderInlineStartWidth: '3px',
    borderInlineStartStyle: 'solid',
    borderInlineStartColor: 'transparent',
  },
  hovered: {
    color: t.fg,
    backgroundColor: t.surface2,
    boxShadow: `inset 0 0 0 1px ${t.border}`,
  },
  selected: {
    color: t.fg,
    backgroundColor: t.surface,
    boxShadow: `${t.shadow1}, inset 0 0 0 1px ${t.borderStrong}, inset 0 -2px 0 0 ${t.accent}`,
  },
  selectedVertical: {
    boxShadow: `${t.shadow1}, inset 0 0 0 1px ${t.borderStrong}`,
    borderInlineStartWidth: '3px',
    borderInlineStartStyle: 'solid',
    borderInlineStartColor: t.accent,
  },
  focused: { outlineStyle: 'solid', outlineWidth: '2px', outlineOffset: '-2px', outlineColor: t.focus, borderRadius: t.rAction },
  disabled: { opacity: 0.55, cursor: 'not-allowed' },
  // The panel is a focus stop, so it is at least a 24 px target even when its content is one short line.
  panel: { minWidth: 0, minHeight: t.targetMin, flex: 1, outlineStyle: 'none', borderRadius: t.rSm },
  panelFocused: { outlineStyle: 'solid', outlineWidth: '2px', outlineOffset: '2px', outlineColor: t.focus },
});

export const Tabs = forwardRef<TabsHandle, TabsProps>(function Tabs(
  {
    label,
    items,
    value,
    onChange,
    selectedKey,
    defaultSelectedKey,
    onSelectionChange,
    orientation = 'horizontal',
    keyboardActivation = value === undefined ? 'automatic' : 'manual',
    isDisabled,
    readOnlyReason,
    testID = 'tabs',
  },
  ref,
) {
  const rootRef = useRef<HTMLDivElement>(null);
  useImperativeHandle(
    ref,
    () => ({
      focus() {
        if (isDisabled) return;
        const selected = rootRef.current?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]');
        if (!selected || selected.getAttribute('aria-disabled') === 'true' || selected.hasAttribute('data-disabled')) return;
        selected.focus();
      },
    }),
    [isDisabled],
  );
  const vertical = orientation === 'vertical';
  const disabledKeys = items.filter((item) => item.disabled || item.isDisabled).map((item) => item.id);
  const readOnlySelection = readOnlyReason ? (defaultSelectedKey ?? items.find((item) => !disabledKeys.includes(item.id))?.id) : undefined;
  return (
    <AriaTabs
      ref={rootRef}
      selectedKey={value ?? selectedKey ?? readOnlySelection}
      defaultSelectedKey={defaultSelectedKey}
      onSelectionChange={(key) => {
        if (!readOnlyReason) (onChange ?? onSelectionChange)?.(String(key));
      }}
      orientation={orientation}
      keyboardActivation={keyboardActivation}
      isDisabled={isDisabled}
      disabledKeys={disabledKeys}
      className={stylex.props(s.root, vertical && s.rootVertical).className ?? ''}
    >
      <TabList aria-label={label} data-testid={testID} className={stylex.props(s.list, vertical && s.listVertical).className ?? ''}>
        {items.map((item) => (
          <Tab
            key={item.id}
            id={item.id}
            data-testid={`${testID}-tab-${item.id}`}
            className={({ isSelected, isHovered, isFocusVisible, isDisabled: off }) =>
              stylex.props(
                s.tab,
                vertical && s.tabVertical,
                isHovered && !off && s.hovered,
                isSelected && s.selected,
                isSelected && vertical && s.selectedVertical,
                isFocusVisible && s.focused,
                off && s.disabled,
              ).className ?? ''
            }
          >
            {item.icon ? <IconGlyph name={item.icon} size={15} /> : null}
            {item.label}
            {item.addon}
          </Tab>
        ))}
      </TabList>
      {readOnlyReason ? <p {...stylex.props(s.reason)}>{readOnlyReason}</p> : null}
      {items.map((item) => (
        <TabPanel
          key={item.id}
          id={item.id}
          data-testid={`${testID}-panel-${item.id}`}
          className={({ isFocusVisible }) => stylex.props(s.panel, isFocusVisible && s.panelFocused).className ?? ''}
        >
          {item.content}
        </TabPanel>
      ))}
    </AriaTabs>
  );
});
