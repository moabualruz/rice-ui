// Shared component contracts (docs/STANDARD.md): one props type and its English copy defaults per component,
// taken by both the web and the native renderer. Headless: no platform import and no JSX.

export type { AvatarProps } from './contracts/Avatar.contract.js';
export type { I18nProviderProps } from './contracts/I18nProvider.contract.js';
export type { IconProps } from './contracts/Icon.contract.js';
export type { IconButtonProps } from './contracts/IconButton.contract.js';
export type { IllustrationDrawing, IllustrationProps, IllustrationShape } from './contracts/Illustration.contract.js';
export type {
  PageDiagnosticsProps,
  PageHeadingProps,
  PageNavigationProps,
  PageSectionProps,
  PageStatusLabels,
  PageStatusProps,
  PageTextProps,
  PageView,
  ScrollRegionProps,
} from './contracts/Page.contract.js';
export { defaultPageStatusLabels } from './contracts/Page.contract.js';
export type { PaginationLabels, PaginationProps } from './contracts/Pagination.contract.js';
export { defaultPaginationLabels } from './contracts/Pagination.contract.js';
export type { TabItem, TabsProps } from './contracts/Tabs.contract.js';
