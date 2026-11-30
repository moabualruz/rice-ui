import type { MoneyFieldProps } from '@moabualruz/rice-ui-core/contracts';
import { formatMoney, type MoneyErrorCode, minorUnitsOf, parseMoneyInput } from '@moabualruz/rice-ui-core/fields';
import { formatMessage, useI18n, useLabels } from '@moabualruz/rice-ui-core/i18n';
import * as stylex from '@stylexjs/stylex';

import { Select } from './Select';
import { f } from './styles';
import { TextField } from './TextField';

// MoneyField on web composes the kit TextField (decimal keyboard, commit on blur or Enter outside an IME composition)
// and the shared Select for the currency. The text is never rewritten while typed; at commit it is parsed into an exact
// amount with the currency's minor units (bigint, no floating point) and written back in its canonical form, or rejected
// with a reason that keeps the text. The description names the currency and its decimals, then the exact amount in the locale.

export function MoneyField(props: MoneyFieldProps) {
  const l = useLabels('moneyField', props.labels);
  const { locale } = useI18n();
  const { text, currency } = props.value;
  const options = { minorUnits: props.minorUnits, maxMinorUnits: props.maxMinorUnits };
  const words = { currency, digits: minorUnitsOf(currency, props.minorUnits) };
  const reason = (code: MoneyErrorCode) => formatMessage(l[code], words);
  const parsed = parseMoneyInput(text, currency, options);
  const preview = parsed.kind === 'ok' ? formatMessage(l.exactAmount, { amount: formatMoney(parsed.money, locale) }) : formatMessage(l.hint, words);
  const locked = props.isReadOnly || props.isDisabled;
  return (
    <div {...stylex.props(f.stack)} data-testid={props.testID}>
      <TextField
        label={props.label}
        description={props.description ?? preview}
        isRequired={props.isRequired}
        isDisabled={props.isDisabled}
        isReadOnly={props.isReadOnly}
        readOnlyReason={props.readOnlyReason}
        isInvalid={props.error ? true : undefined}
        errorMessage={props.error}
        inputMode="decimal"
        autoComplete="off"
        value={text}
        onFocusChange={props.onFocusChange}
        focusId={props.focusId}
        onChange={(next) => props.onChange({ text: next, currency })}
        labels={props.labels}
        normalize={(raw) => {
          const result = parseMoneyInput(raw, currency, options);
          if (result.kind === 'error') return { kind: 'error', code: result.code, message: reason(result.code) };
          return { kind: 'ok', value: result.kind === 'ok' ? result.money.amount : '' };
        }}
        onCommit={(value) => {
          const result = parseMoneyInput(value, currency, options);
          props.onCommit?.(result.kind === 'ok' ? result.money : null);
        }}
      />
      <Select
        label={formatMessage(l.currency, { label: props.label })}
        items={props.currencies.map((code) => ({ id: code, label: code }))}
        selectedKey={currency}
        description={props.isCurrencyLocked ? l.currencyFixed : undefined}
        isDisabled={locked || props.isCurrencyLocked}
        onSelectionChange={(next) => {
          if (locked || props.isCurrencyLocked || next === null) return;
          props.onChange({ text, currency: String(next) });
        }}
      />
    </div>
  );
}
