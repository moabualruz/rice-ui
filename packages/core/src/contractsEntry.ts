// Shared component contracts (docs/STANDARD.md): one props type and its English copy defaults per component,
// taken by both the web and the native renderer. Headless: no platform import and no JSX.

export type { ChartSeriesInput } from './charts.js';
export type { AuthCodeFormLabels, AuthCodeFormProps } from './contracts/AuthCodeForm.contract.js';
export { defaultAuthCodeFormLabels } from './contracts/AuthCodeForm.contract.js';
export type { AuthenticatorListLabels, AuthenticatorListProps, AuthenticatorOption } from './contracts/AuthenticatorList.contract.js';
export { defaultAuthenticatorListLabels } from './contracts/AuthenticatorList.contract.js';
export type { AuthLayoutLabels, AuthLayoutProps } from './contracts/AuthLayout.contract.js';
export { defaultAuthLayoutLabels } from './contracts/AuthLayout.contract.js';
export type { AuthNoticeProps } from './contracts/AuthNotice.contract.js';
export type { AvatarProps } from './contracts/Avatar.contract.js';
export type { AccessibleName } from './contracts/accessibleName.js';
export { accessibleName } from './contracts/accessibleName.js';
export type { AuthAction, AuthFormTarget, AuthMessage, AuthTone, PasswordPolicyLabels } from './contracts/authTypes.js';
export { defaultPasswordPolicyLabels } from './contracts/authTypes.js';
export type { BannerConflictItem, BannerConflictResolution, BannerError, BannerLabels, BannerProps } from './contracts/Banner.contract.js';
export { BANNER_ERROR_LIMIT, bannerTone, defaultBannerLabels } from './contracts/Banner.contract.js';
export type { BarChartProps } from './contracts/BarChart.contract.js';
export type { ButtonAccessibilityState, ButtonProps, ButtonVariant } from './contracts/Button.contract.js';
export type { ConfigFormProps, ConfigPreviewContext } from './contracts/ConfigForm.contract.js';
export type { CountRowsProps } from './contracts/CountRows.contract.js';
export type { CountTextProps } from './contracts/CountText.contract.js';
export type {
  DataTableColumns,
  DataTableFeatures,
  DataTableFreshness,
  DataTableLabels,
  DataTableLayout,
  DataTableLoadMoreLabels,
  DataTablePage,
  DataTableProps,
  DataTableRowAction,
} from './contracts/DataTable.contract.js';
export { defaultDataTableLabels } from './contracts/DataTable.contract.js';
export type { DateFieldLabels, DateFieldProps } from './contracts/DateField.contract.js';
export { defaultDateFieldLabels } from './contracts/DateField.contract.js';
export type { DateTimeFieldLabels, DateTimeFieldProps } from './contracts/DateTimeField.contract.js';
export { defaultDateTimeFieldLabels } from './contracts/DateTimeField.contract.js';
export type { DeviceFeedbackLabels, DeviceFeedbackProps } from './contracts/DeviceFeedback.contract.js';
export { defaultDeviceFeedbackLabels } from './contracts/DeviceFeedback.contract.js';
export type { DiffHunkContext, DiffProps, Highlighter, HighlightToken, SyntaxKind } from './contracts/Diff.contract.js';
export type { DownloadActionProps, DownloadLabels } from './contracts/DownloadAction.contract.js';
export { defaultDownloadLabels } from './contracts/DownloadAction.contract.js';
export type { EditHistoryControlsLabels, EditHistoryControlsProps } from './contracts/EditHistoryControls.contract.js';
export { defaultEditHistoryControlsLabels } from './contracts/EditHistoryControls.contract.js';
export type { EmptyLabels, EmptyStateProps } from './contracts/EmptyState.contract.js';
export { defaultEmptyLabels } from './contracts/EmptyState.contract.js';
export type { ErrorStateProps } from './contracts/ErrorState.contract.js';
export type { ExplainTreeProps } from './contracts/ExplainTree.contract.js';
export type { FederationPanelProps } from './contracts/FederationPanel.contract.js';
export type { FieldLabels, FieldOption, FieldProps, TextCommitProps } from './contracts/Field.contract.js';
export { defaultFieldLabels } from './contracts/Field.contract.js';
export type { GraphOutlineProps } from './contracts/GraphOutline.contract.js';
export type { HistogramLabels, HistogramProps } from './contracts/Histogram.contract.js';
export type { I18nProviderProps } from './contracts/I18nProvider.contract.js';
export type { IconProps } from './contracts/Icon.contract.js';
export type { IconButtonProps } from './contracts/IconButton.contract.js';
export type { IdentityProviderItem, IdentityProviderListLabels, IdentityProviderListProps } from './contracts/IdentityProviderList.contract.js';
export { defaultIdentityProviderListLabels } from './contracts/IdentityProviderList.contract.js';
export type { IllustrationDrawing, IllustrationProps, IllustrationShape } from './contracts/Illustration.contract.js';
export type { ImpactPreviewProps } from './contracts/ImpactPreview.contract.js';
export type { InlineStatusProps } from './contracts/InlineStatus.contract.js';
export type { KeyboardEvidence, KeyboardHintProps, KeyboardHintView } from './contracts/KeyboardHint.contract.js';
export { keyboardHintView } from './contracts/KeyboardHint.contract.js';
export type { LineChartProps, LineChartSeriesProps, LineChartValuesProps } from './contracts/LineChart.contract.js';
export { lineChartSeriesProps } from './contracts/LineChart.contract.js';
export type { LoadMoreLabels, LoadMoreProps } from './contracts/LoadMore.contract.js';
export { defaultLoadMoreLabels } from './contracts/LoadMore.contract.js';
export type { LocaleOption, LocaleSwitcherLabels, LocaleSwitcherProps } from './contracts/LocaleSwitcher.contract.js';
export { defaultLocaleSwitcherLabels } from './contracts/LocaleSwitcher.contract.js';
export type { LoginFormLabels, LoginFormProps, LoginFormValues, LoginIdentifier } from './contracts/LoginForm.contract.js';
export { defaultLoginFormLabels } from './contracts/LoginForm.contract.js';
export type { LogViewerLabels, LogViewerProps } from './contracts/LogViewer.contract.js';
export type { MoneyDraft, MoneyFieldLabels, MoneyFieldProps } from './contracts/MoneyField.contract.js';
export { defaultMoneyFieldLabels } from './contracts/MoneyField.contract.js';
export type { OtpSetupLabels, OtpSetupProps } from './contracts/OtpSetup.contract.js';
export { defaultOtpSetupLabels } from './contracts/OtpSetup.contract.js';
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
export type { PartialBannerProps, PartialLabels } from './contracts/PartialBanner.contract.js';
export { defaultPartialLabels } from './contracts/PartialBanner.contract.js';
export type { PasswordUpdateFormLabels, PasswordUpdateFormProps } from './contracts/PasswordUpdateForm.contract.js';
export { defaultPasswordUpdateFormLabels } from './contracts/PasswordUpdateForm.contract.js';
export type { ProgressIndicatorProps, ProgressIndicatorSize } from './contracts/ProgressIndicator.contract.js';
export { checkProgress, ProgressIndicatorError, progressIndicatorSizes } from './contracts/ProgressIndicator.contract.js';
export type { RecoveryCodesLabels, RecoveryCodesProps } from './contracts/RecoveryCodes.contract.js';
export { defaultRecoveryCodesLabels } from './contracts/RecoveryCodes.contract.js';
export type { RedactedValueProps } from './contracts/RedactedValue.contract.js';
export type { SearchResult, SearchResultsLabels, SearchResultsName, SearchResultsProps } from './contracts/SearchResults.contract.js';
export { defaultSearchResultsLabels } from './contracts/SearchResults.contract.js';
export type { RatioSegment, StackedRatioBarLabels, StackedRatioBarProps } from './contracts/StackedRatioBar.contract.js';
export type { TabItem, TabsHandle, TabsProps } from './contracts/Tabs.contract.js';
export type { TaskAction, TaskActionPermission, TaskCardLabels, TaskCardProps } from './contracts/TaskCard.contract.js';
export { defaultTaskCardLabels } from './contracts/TaskCard.contract.js';
export type { TextAutoComplete, TextFieldLabels, TextFieldProps, TextInputMode } from './contracts/TextField.contract.js';
export type { TimelineProps } from './contracts/Timeline.contract.js';
export type { UserProfileFormLabels, UserProfileFormProps, UserProfileFormValues } from './contracts/UserProfileForm.contract.js';
export { defaultUserProfileFormLabels } from './contracts/UserProfileForm.contract.js';
export type { WizardProps } from './contracts/Wizard.contract.js';
export type { WorkflowAuthoringLabels } from './contracts/WorkflowAuthoringLabels.contract.js';
export { defaultWorkflowAuthoringLabels } from './contracts/WorkflowAuthoringLabels.contract.js';
