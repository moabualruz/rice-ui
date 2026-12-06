import type { ReactNode } from 'react';

// The Tabs contract: the one props type the web (packages/web/src/navigation/Tabs.tsx, React Aria Tabs) and native
// (packages/native/src/navigation/Tabs.tsx, @rn-primitives/tabs) renderers take (docs/STANDARD.md). Tabs owns its panels:
// only the selected panel is mounted. On web, navigation mirrors in right-to-left layouts and supports automatic and manual activation.

export type TabItem = {
  id: string;
  label: ReactNode;
  icon?: string;
  disabled?: boolean;
  isDisabled?: boolean;
  addon?: ReactNode;
  content: ReactNode;
};

export type TabsProps = {
  /** Accessible name of the tab list. */
  label: string;
  /** The selected tab id. */
  value?: string;
  onChange?: (id: string) => void;
  selectedKey?: string;
  defaultSelectedKey?: string;
  onSelectionChange?: (id: string) => void;
  orientation?: 'horizontal' | 'vertical';
  /** Web keyboard activation. Defaults to manual when value is set, automatic otherwise. */
  keyboardActivation?: 'automatic' | 'manual';
  items: ReadonlyArray<TabItem>;
  /** Disables every tab. */
  isDisabled?: boolean;
  /** Read-only: the tabs show the selection but do not change it, and this reason is shown under the list. */
  readOnlyReason?: string;
  /** Prefix of the test ids: `<testID>`, `<testID>-tab-<id>`, `<testID>-panel-<id>`. Default `tabs`. */
  testID?: string;
};
