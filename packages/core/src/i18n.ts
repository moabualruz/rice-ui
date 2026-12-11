import { createContext, createElement, useContext, useMemo } from 'react';
import { defaultAuthCodeFormLabels } from './contracts/AuthCodeForm.contract.js';
import { defaultAuthenticatorListLabels } from './contracts/AuthenticatorList.contract.js';
import { defaultAuthLayoutLabels } from './contracts/AuthLayout.contract.js';
import { defaultBannerLabels } from './contracts/Banner.contract.js';
import { defaultDataTableLabels } from './contracts/DataTable.contract.js';
import { defaultDateFieldLabels } from './contracts/DateField.contract.js';
import { defaultDateTimeFieldLabels } from './contracts/DateTimeField.contract.js';
import { defaultDeviceFeedbackLabels } from './contracts/DeviceFeedback.contract.js';
import { defaultEditHistoryControlsLabels } from './contracts/EditHistoryControls.contract.js';
import { defaultFieldLabels } from './contracts/Field.contract.js';
import type { I18nProviderProps } from './contracts/I18nProvider.contract.js';
import { defaultIdentityProviderListLabels } from './contracts/IdentityProviderList.contract.js';
import { defaultLocaleSwitcherLabels } from './contracts/LocaleSwitcher.contract.js';
import { defaultLoginFormLabels } from './contracts/LoginForm.contract.js';
import { defaultMoneyFieldLabels } from './contracts/MoneyField.contract.js';
import { defaultOtpSetupLabels } from './contracts/OtpSetup.contract.js';
import { defaultPageStatusLabels } from './contracts/Page.contract.js';
import { defaultPaginationLabels } from './contracts/Pagination.contract.js';
import { defaultPasswordUpdateFormLabels } from './contracts/PasswordUpdateForm.contract.js';
import { defaultRecoveryCodesLabels } from './contracts/RecoveryCodes.contract.js';
import { defaultTaskCardLabels } from './contracts/TaskCard.contract.js';
import { defaultUserProfileFormLabels } from './contracts/UserProfileForm.contract.js';
import { defaultWorkflowAuthoringLabels } from './contracts/WorkflowAuthoringLabels.contract.js';
import { defaultControlStatusLabels } from './controlStatus.js';
import { defaultDecisionAuthoringLabels } from './decisionAuthoringLabels.js';
import { formatMessage } from './messageFormat.js';
import { defaultSankeyChartLabels } from './SankeyChartLabels.js';

export type { SankeyChartLabels } from './SankeyChartLabels.js';

// The kit-level i18n and RTL contract (docs/i18n.md). Components read their words through useMessages, keyed by typed
// message keys whose English defaults live in the component contracts; a product supplies its own catalog for its
// locales through the platform I18nProvider (web or native), which wraps MessageProvider. A `labels` prop on a
// component still wins over the catalog. Headless: React context only, no platform import and no JSX.

export type Direction = 'ltr' | 'rtl';

type Scoped<S extends string, L> = { readonly [K in keyof L & string as `${S}.${K}`]: string };
/** scoped turns a contract's English labels into the message keys of one scope ("banner.keepMine"). */
function scoped<S extends string, L extends Record<string, string>>(scope: S, labels: L): Scoped<S, L> {
  return Object.fromEntries(Object.entries(labels).map(([field, text]) => [`${scope}.${field}`, text])) as Scoped<S, L>;
}

/** Every kit message key with its English default. A new component adds its keys here from its contract defaults. */
export const defaultMessages = {
  'dataTable.loading': defaultDataTableLabels.loading,
  'dataTable.refreshing': defaultDataTableLabels.refreshing,
  'dataTable.empty': defaultDataTableLabels.empty,
  'dataTable.filteredEmpty': defaultDataTableLabels.filteredEmpty,
  'dataTable.matching': defaultDataTableLabels.matching,
  'dataTable.sortHint': defaultDataTableLabels.sortHint,
  'dataTable.ascending': defaultDataTableLabels.ascending,
  'dataTable.descending': defaultDataTableLabels.descending,
  'dataTable.announceSorted': defaultDataTableLabels.announceSorted,
  'dataTable.announceUnsorted': defaultDataTableLabels.announceUnsorted,
  'dataTable.row': defaultDataTableLabels.row,
  'dataTable.column': defaultDataTableLabels.column,
  'dataTable.selectAll': defaultDataTableLabels.selectAll,
  'dataTable.selection': defaultDataTableLabels.selection,
  'dataTable.selectRow': defaultDataTableLabels.selectRow,
  'dataTable.restricted': defaultDataTableLabels.restricted,
  'dataTable.actions': defaultDataTableLabels.actions,
  'dataTable.columns': defaultDataTableLabels.columns,
  'pagination.name': defaultPaginationLabels.name,
  'pagination.previous': defaultPaginationLabels.previous,
  'pagination.next': defaultPaginationLabels.next,
  ...scoped('workflowAuthoring', defaultWorkflowAuthoringLabels),
  'pageStatus.name': defaultPageStatusLabels.name,
  ...scoped('field', defaultFieldLabels),
  ...scoped('dateField', defaultDateFieldLabels),
  ...scoped('dateTimeField', defaultDateTimeFieldLabels),
  ...scoped('moneyField', defaultMoneyFieldLabels),
  ...scoped('decisionAuthoring', defaultDecisionAuthoringLabels),
  ...scoped('controlStatus', defaultControlStatusLabels),
  ...scoped('banner', defaultBannerLabels),
  ...scoped('taskCard', defaultTaskCardLabels),
  ...scoped('editHistory', defaultEditHistoryControlsLabels),
  ...scoped('deviceFeedback', defaultDeviceFeedbackLabels),
  ...scoped('authLayout', defaultAuthLayoutLabels),
  ...scoped('loginForm', defaultLoginFormLabels),
  ...scoped('identityProviders', defaultIdentityProviderListLabels),
  ...scoped('localeSwitcher', defaultLocaleSwitcherLabels),
  ...scoped('userProfileForm', defaultUserProfileFormLabels),
  ...scoped('passwordUpdateForm', defaultPasswordUpdateFormLabels),
  ...scoped('authCodeForm', defaultAuthCodeFormLabels),
  ...scoped('otpSetup', defaultOtpSetupLabels),
  ...scoped('recoveryCodes', defaultRecoveryCodesLabels),
  ...scoped('authenticatorList', defaultAuthenticatorListLabels),
  ...scoped('sankeyChart', defaultSankeyChartLabels),
} as const satisfies Record<string, string>;

export type MessageKey = keyof typeof defaultMessages;
export type KitMessages = Record<MessageKey, string>;

// Languages written right to left (ISO 639 codes, including the retired `iw` for Hebrew) and right-to-left scripts
// (ISO 15924). An explicit script subtag decides on its own: `az-Arab` is right to left, `ku-Latn` is not.
const RTL_LANGUAGES = new Set(['ar', 'arc', 'ckb', 'dv', 'fa', 'he', 'iw', 'ks', 'ps', 'sd', 'syr', 'ug', 'ur', 'yi']);
const RTL_SCRIPTS = new Set(['adlm', 'arab', 'hebr', 'mand', 'nkoo', 'rohg', 'samr', 'syrc', 'thaa']);

/** directionOf returns the writing direction of a BCP 47 locale tag. */
export function directionOf(locale: string): Direction {
  const [language = '', ...subtags] = locale.toLowerCase().replace(/_/g, '-').split('-');
  const script = subtags.find((subtag) => subtag.length === 4 && /^[a-z]+$/.test(subtag));
  if (script) return RTL_SCRIPTS.has(script) ? 'rtl' : 'ltr';
  return RTL_LANGUAGES.has(language) ? 'rtl' : 'ltr';
}

export { formatMessage };

export type I18nState = {
  locale: string;
  /** Undefined outside any provider: the platform default applies (the document `dir`, or I18nManager on native). */
  direction: Direction | undefined;
  messages: KitMessages;
};

const I18nContext = createContext<I18nState>({ locale: 'en', direction: undefined, messages: defaultMessages });

/** MessageProvider is the headless provider the platform I18nProvider components wrap. */
export function MessageProvider({ locale, direction, messages, children }: I18nProviderProps) {
  const parent = useContext(I18nContext);
  const value = useMemo<I18nState>(
    () => ({ locale, direction: direction ?? directionOf(locale), messages: { ...parent.messages, ...messages } }),
    [locale, direction, messages, parent.messages],
  );
  return createElement(I18nContext.Provider, { value }, children);
}

/** useI18n returns the locale, the direction (undefined outside a provider) and the merged catalog. */
export function useI18n(): I18nState {
  return useContext(I18nContext);
}

/** useMessages returns the catalog: the product's words where it has them, English otherwise. */
export function useMessages(): KitMessages {
  return useContext(I18nContext).messages;
}

type ScopeOf<K> = K extends `${infer S}.${string}` ? S : never;
/** A component's message scope: the part of its keys before the dot ("pagination"). */
export type MessageScope = ScopeOf<MessageKey>;
/** The labels object of one scope, keyed by the part after the dot. */
export type ScopeLabels<S extends MessageScope> = { [K in MessageKey as K extends `${S}.${infer F}` ? F : never]: string };

/**
 * useLabels resolves the words of one component: its `labels` prop first, then the provider catalog, then English.
 * A renderer calls it with its scope, so both platforms read the same keys.
 */
export function useLabels<S extends MessageScope>(scope: S, labels?: Partial<ScopeLabels<S>>): ScopeLabels<S> {
  const messages = useMessages();
  const prefix = `${scope}.`;
  const resolved: Record<string, string> = {};
  for (const key of Object.keys(defaultMessages) as MessageKey[]) {
    if (!key.startsWith(prefix)) continue;
    const field = key.slice(prefix.length);
    resolved[field] = (labels as Record<string, string | undefined> | undefined)?.[field] ?? messages[key];
  }
  return resolved as ScopeLabels<S>;
}

export { type DecisionAuthoringLabels, defaultDecisionAuthoringLabels } from './decisionAuthoringLabels.js';

/** useDirection returns the writing direction, "ltr" outside any provider. */
export function useDirection(): Direction {
  return useContext(I18nContext).direction ?? 'ltr';
}
