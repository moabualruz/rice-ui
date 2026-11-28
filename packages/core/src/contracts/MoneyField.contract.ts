import type { ExactMoney, MinorUnitTable } from '../fieldMoney.js';
import type { FieldLabels, FieldProps } from './Field.contract.js';

// The MoneyField contract: an exact-decimal amount and its currency, for the web (packages/web/src/forms/MoneyField.tsx)
// and native (packages/native/src/forms/MoneyField.tsx) renderers. The typed text is kept as typed; at commit it is
// parsed into an ExactMoney with exactly the currency's minor units, or rejected with a reason that keeps the text.

export type MoneyFieldLabels = {
  /** The currency select; {label} is the field label. */
  currency: string;
  /** The description while the amount parses; {amount} is the formatted amount. */
  exactAmount: string;
  /** The description before the text parses; {currency} and {digits}. It keeps the description tied to the input from the start. */
  hint: string;
  currencyFixed: string;
  negative: string;
  characters: string;
  separators: string;
  /** {currency} is the currency code. */
  ambiguous: string;
  /** {currency} and {digits}. */
  minorUnits: string;
  range: string;
};
export const defaultMoneyFieldLabels: MoneyFieldLabels = {
  currency: '{label} currency',
  exactAmount: 'Exact amount: {amount}',
  hint: 'Amount in {currency}, up to {digits} decimal places.',
  currencyFixed: 'The currency cannot be changed here.',
  negative: 'Enter an amount of zero or more.',
  characters: 'Use digits and one decimal separator only.',
  separators: 'Check the separators: one decimal separator, and groups of three digits.',
  ambiguous: '{currency} has three decimal places, so a comma before three digits is unclear. Use a dot for decimals.',
  minorUnits: '{currency} allows at most {digits} decimal places.',
  range: 'This amount is too large.',
};

/** The draft of a MoneyField: the text as typed and the chosen currency. */
export type MoneyDraft = { readonly text: string; readonly currency: string };

export type MoneyFieldProps = FieldProps & {
  value: MoneyDraft;
  /** ISO 4217 codes to offer. */
  currencies: ReadonlyArray<string>;
  onChange: (value: MoneyDraft) => void;
  /** The exact amount at commit (blur or Enter), or null when the text is empty. Not called for a rejected text. */
  onCommit?: (value: ExactMoney | null) => void;
  /** Minor units that override the runtime ISO 4217 data, for example { JOD: 3 }. */
  minorUnits?: MinorUnitTable;
  /** The largest accepted amount in minor units; default Number.MAX_SAFE_INTEGER. */
  maxMinorUnits?: bigint;
  /** Shows the currency without letting it change. */
  isCurrencyLocked?: boolean;
  labels?: Partial<MoneyFieldLabels & FieldLabels>;
};
