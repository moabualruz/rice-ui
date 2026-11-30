import type { TabsProps } from '@moabualruz/rice-ui-core/contracts';
import { t } from '@moabualruz/rice-ui-tokens/tokens.stylex';
import * as stylex from '@stylexjs/stylex';
import { Tabs as AriaTabs, Tab, TabList, TabPanel } from 'react-aria-components';

// Tabs are React Aria tabs on the tokens: a tablist of tab buttons over one panel. Arrow keys move between tabs (left and
// right, or up and down when vertical; mirrored in right-to-left), Home and End jump to the ends, and a disabled tab is
// skipped. Automatic activation selects the tab that gets focus; manual activation waits for Enter or Space. The selected
// tab is marked by a bar as well as by its color, so the state is not a color alone.

export type { TabItem, TabsProps } from '@moabualruz/rice-ui-core/contracts';

const s = stylex.create({
  reason: { margin: 0, color: t.fg2, fontSize: t.fs1 },
  root: { display: 'flex', flexDirection: 'column', gap: t.sp5, minWidth: 0, color: t.fg },
  rootVertical: { flexDirection: 'row' },
  list: {
    display: 'flex',
    gap: t.sp2,
    minWidth: 0,
    // Tabs wrap to a second row instead of scrolling, so a narrow screen has no scroll region to name and reach.
    flexWrap: 'wrap',
    borderBlockEndWidth: '1px',
    borderBlockEndStyle: 'solid',
    borderBlockEndColor: t.border,
  },
  listVertical: {
    flexDirection: 'column',
    flexWrap: 'nowrap',
    borderBlockEndWidth: 0,
    borderInlineEndWidth: '1px',
    borderInlineEndStyle: 'solid',
    borderInlineEndColor: t.border,
    flexShrink: 0,
  },
  tab: {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: t.sp3,
    minHeight: t.controlSm,
    minInlineSize: t.targetMin,
    paddingBlock: t.sp3,
    paddingInline: t.sp5,
    borderRadius: t.rSm,
    color: t.fg2,
    fontWeight: t.fwEmph,
    // A long label wraps inside its tab, so a narrow screen never scrolls sideways.
    maxWidth: '100%',
    overflowWrap: 'anywhere',
    cursor: 'pointer',
    outlineStyle: 'none',
    position: 'relative',
    boxShadow: 'inset 0 -2px 0 0 transparent',
  },
  tabVertical: { boxShadow: 'none', borderInlineEndWidth: '2px', borderInlineEndStyle: 'solid', borderInlineEndColor: 'transparent' },
  hovered: { color: t.fg, backgroundColor: t.surface2 },
  selected: { color: t.fg, boxShadow: `inset 0 -2px 0 0 ${t.accent}` },
  selectedVertical: { boxShadow: 'none', borderInlineEndColor: t.accent },
  focused: { outlineStyle: 'solid', outlineWidth: '2px', outlineOffset: '-2px', outlineColor: t.focus, borderRadius: t.rAction },
  disabled: { opacity: 0.55, cursor: 'not-allowed' },
  // The panel is a focus stop, so it is at least a 24 px target even when its content is one short line.
  panel: { minWidth: 0, minHeight: t.targetMin, flex: 1, outlineStyle: 'none', borderRadius: t.rSm },
  panelFocused: { outlineStyle: 'solid', outlineWidth: '2px', outlineOffset: '2px', outlineColor: t.focus },
});

export function Tabs({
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
}: TabsProps) {
  const vertical = orientation === 'vertical';
  const disabledKeys = items.filter((item) => item.disabled || item.isDisabled).map((item) => item.id);
  const readOnlySelection = readOnlyReason ? (defaultSelectedKey ?? items.find((item) => !disabledKeys.includes(item.id))?.id) : undefined;
  return (
    <AriaTabs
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
}
