import type { TabsProps } from '@moabualruz/rice-ui-core/contracts';
import { t } from '@moabualruz/rice-ui-tokens/tokens.stylex';
import * as stylex from '@stylexjs/stylex';
import { Tabs as AriaTabs, Tab, TabList, TabPanel } from 'react-aria-components';

// Tabs on React Aria Components: a tablist with one tab stop, arrow keys that move focus (mirrored in right-to-left, Home
// and End to the ends) and manual activation, so moving focus never swaps the panel under a draft; Enter or Space selects.
// Only the selected panel is mounted. The native renderer (packages/native/src/navigation/Tabs.tsx) takes the same props.

// Tabs takes the shared contract from @moabualruz/rice-ui-core/contracts (docs/STANDARD.md).
export type { TabItem, TabsProps } from '@moabualruz/rice-ui-core/contracts';

const s = stylex.create({
  root: { display: 'flex', flexDirection: 'column', gap: t.sp4, minWidth: 0 },
  list: { display: 'flex', flexWrap: 'wrap', gap: t.sp2, borderBlockEndWidth: '1px', borderBlockEndStyle: 'solid', borderBlockEndColor: t.border },
  tab: {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: t.controlSm,
    minInlineSize: t.targetMin,
    paddingInline: t.sp5,
    paddingBlock: t.sp3,
    marginBlockEnd: '-1px',
    borderBlockEndWidth: '2px',
    borderBlockEndStyle: 'solid',
    borderBlockEndColor: 'transparent',
    color: t.fg2,
    fontWeight: t.fwEmph,
    letterSpacing: t.trackUi,
    overflowWrap: 'anywhere',
    cursor: 'pointer',
    outlineStyle: 'none',
  },
  hovered: { color: t.fg },
  selected: { color: t.fg, borderBlockEndColor: t.accent },
  focused: { outlineStyle: 'solid', outlineWidth: '2px', outlineOffset: '-2px', outlineColor: t.focus, borderRadius: t.rAction },
  disabled: { opacity: 0.55, cursor: 'not-allowed' },
  panel: { display: 'flex', flexDirection: 'column', gap: t.sp4, minWidth: 0, outlineStyle: 'none' },
  panelFocused: { outlineStyle: 'solid', outlineWidth: '2px', outlineOffset: '2px', outlineColor: t.focus },
  reason: { margin: 0, color: t.fg2, fontSize: t.fs1 },
});

export function Tabs({ label, value, onChange, items, isDisabled, readOnlyReason, testID = 'tabs' }: TabsProps) {
  const disabledKeys = items.filter((item) => item.disabled || isDisabled).map((item) => item.id);
  return (
    <AriaTabs
      selectedKey={value}
      onSelectionChange={(key) => {
        if (!readOnlyReason) onChange(String(key));
      }}
      keyboardActivation="manual"
      disabledKeys={disabledKeys}
      {...stylex.props(s.root)}
    >
      <TabList aria-label={label} data-testid={testID} {...stylex.props(s.list)}>
        {items.map((item) => (
          <Tab
            key={item.id}
            id={item.id}
            data-testid={`${testID}-tab-${item.id}`}
            className={({ isSelected, isHovered, isFocusVisible, isDisabled: off }) =>
              stylex.props(s.tab, isHovered && s.hovered, isSelected && s.selected, isFocusVisible && s.focused, off && s.disabled).className ?? ''
            }
          >
            {item.label}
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
