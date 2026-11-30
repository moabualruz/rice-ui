// Shared component contracts (docs/STANDARD.md): one props type and its English copy defaults per component,
// taken by both the web and the native renderer. Headless: no platform import and no JSX.

export type { AvatarProps } from './contracts/Avatar.contract.js';
export type { BannerConflictItem, BannerConflictResolution, BannerError, BannerLabels, BannerProps } from './contracts/Banner.contract.js';
export { BANNER_ERROR_LIMIT, bannerTone, defaultBannerLabels } from './contracts/Banner.contract.js';
export type { ButtonAccessibilityState, ButtonProps, ButtonVariant } from './contracts/Button.contract.js';
export type {
  DataTableColumns,
  DataTableFeatures,
  DataTableLabels,
  DataTableLayout,
  DataTableLoadMoreLabels,
  DataTableProps,
} from './contracts/DataTable.contract.js';
export { defaultDataTableLabels } from './contracts/DataTable.contract.js';
export type { DateFieldLabels, DateFieldProps } from './contracts/DateField.contract.js';
export { defaultDateFieldLabels } from './contracts/DateField.contract.js';
export type { DateTimeFieldLabels, DateTimeFieldProps } from './contracts/DateTimeField.contract.js';
export { defaultDateTimeFieldLabels } from './contracts/DateTimeField.contract.js';
export type { DeviceFeedbackLabels, DeviceFeedbackProps } from './contracts/DeviceFeedback.contract.js';
export { defaultDeviceFeedbackLabels } from './contracts/DeviceFeedback.contract.js';
export type { EditHistoryControlsLabels, EditHistoryControlsProps } from './contracts/EditHistoryControls.contract.js';
export { defaultEditHistoryControlsLabels } from './contracts/EditHistoryControls.contract.js';
export type { FieldLabels, FieldOption, FieldProps, TextCommitProps } from './contracts/Field.contract.js';
export { defaultFieldLabels } from './contracts/Field.contract.js';
export type { I18nProviderProps } from './contracts/I18nProvider.contract.js';
export type { IconProps } from './contracts/Icon.contract.js';
export type { IllustrationDrawing, IllustrationProps, IllustrationShape } from './contracts/Illustration.contract.js';
export type { InlineStatusProps } from './contracts/InlineStatus.contract.js';
export type { MoneyDraft, MoneyFieldLabels, MoneyFieldProps } from './contracts/MoneyField.contract.js';
export { defaultMoneyFieldLabels } from './contracts/MoneyField.contract.js';
export type { PageHeadingProps, PageSectionProps, PageStatusLabels, PageStatusProps, PageTextProps } from './contracts/Page.contract.js';
export { defaultPageStatusLabels } from './contracts/Page.contract.js';
export type { PaginationLabels, PaginationProps } from './contracts/Pagination.contract.js';
export { defaultPaginationLabels } from './contracts/Pagination.contract.js';
export type { ProgressIndicatorProps, ProgressIndicatorSize } from './contracts/ProgressIndicator.contract.js';
export { checkProgress, ProgressIndicatorError, progressIndicatorSizes } from './contracts/ProgressIndicator.contract.js';
export type { TabItem, TabsProps } from './contracts/Tabs.contract.js';
export type { TaskAction, TaskActionPermission, TaskCardLabels, TaskCardProps } from './contracts/TaskCard.contract.js';
export { defaultTaskCardLabels } from './contracts/TaskCard.contract.js';
export type { WorkflowAuthoringLabels } from './contracts/WorkflowAuthoringLabels.contract.js';
export { defaultWorkflowAuthoringLabels } from './contracts/WorkflowAuthoringLabels.contract.js';
