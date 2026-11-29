// Shared component contracts (docs/STANDARD.md): one props type and its English copy defaults per component,
// taken by both the web and the native renderer. Headless: no platform import and no JSX.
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
export type { I18nProviderProps } from './contracts/I18nProvider.contract.js';
export type { PaginationLabels, PaginationProps } from './contracts/Pagination.contract.js';
export { defaultPaginationLabels } from './contracts/Pagination.contract.js';
