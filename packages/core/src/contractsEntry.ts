// Shared component contracts (docs/STANDARD.md): one props type and its English copy defaults per component,
// taken by both the web and the native renderer. Headless: no platform import and no JSX.

export type { DateFieldLabels, DateFieldProps } from './contracts/DateField.contract.js';
export { defaultDateFieldLabels } from './contracts/DateField.contract.js';
export type { DateTimeFieldLabels, DateTimeFieldProps } from './contracts/DateTimeField.contract.js';
export { defaultDateTimeFieldLabels } from './contracts/DateTimeField.contract.js';
export type { FieldLabels, FieldOption, FieldProps, TextCommitProps } from './contracts/Field.contract.js';
export { defaultFieldLabels } from './contracts/Field.contract.js';
export type { I18nProviderProps } from './contracts/I18nProvider.contract.js';
export type { MoneyDraft, MoneyFieldLabels, MoneyFieldProps } from './contracts/MoneyField.contract.js';
export { defaultMoneyFieldLabels } from './contracts/MoneyField.contract.js';
export type { PaginationLabels, PaginationProps } from './contracts/Pagination.contract.js';
export { defaultPaginationLabels } from './contracts/Pagination.contract.js';
export type { TextAutoComplete, TextFieldLabels, TextFieldProps, TextInputMode } from './contracts/TextField.contract.js';
