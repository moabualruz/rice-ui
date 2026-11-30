import type { MoneyFieldProps } from '@moabualruz/rice-ui-core/contracts';
import { formatMoney, type MoneyErrorCode, minorUnitsOf, parseMoneyInput } from '@moabualruz/rice-ui-core/fields';
import { formatMessage, useI18n, useLabels } from '@moabualruz/rice-ui-core/i18n';
import { View } from 'react-native';

import { useTheme } from '../theme.tsx';
import { Select } from './Select.tsx';
import { TextField } from './TextField.tsx';

// MoneyField on native composes the kit TextField (decimal pad, a Done bar on iPhone, commit on blur) and the kit Select
// for the currency. The text is never rewritten while typed; at commit it is parsed into an exact amount with the
// currency's minor units (bigint, no floating point) and written back in its canonical form, or rejected with a reason
// that keeps the text. The hint names the currency and its decimals, then the exact amount in the locale.

export function MoneyField(props: MoneyFieldProps) {
  const t = useTheme();
  const l = useLabels('moneyField', props.labels);
  const field = useLabels('field', props.labels);
  const { locale, direction } = useI18n();
  const { text, currency } = props.value;
  const options = { minorUnits: props.minorUnits, maxMinorUnits: props.maxMinorUnits };
  const words = { currency, digits: minorUnitsOf(currency, props.minorUnits) };
  const reason = (code: MoneyErrorCode) => formatMessage(l[code], words);
  const parsed = parseMoneyInput(text, currency, options);
  const preview = parsed.kind === 'ok' ? formatMessage(l.exactAmount, { amount: formatMoney(parsed.money, locale) }) : formatMessage(l.hint, words);
  const locked = props.isReadOnly || props.isDisabled;
  return (
    <View style={{ direction: direction ?? 'inherit', gap: t.sp4 }} testID={props.testID ?? 'money-field'}>
      <TextField
        label={props.label}
        description={props.description ?? preview}
        error={props.error}
        isRequired={props.isRequired}
        isDisabled={props.isDisabled}
        isReadOnly={props.isReadOnly}
        readOnlyReason={props.readOnlyReason}
        keyboardType="decimal-pad"
        autoCorrect={false}
        value={text}
        onFocusChange={props.onFocusChange}
        focusId={props.focusId}
        onChangeText={(next) => props.onChange({ text: next, currency })}
        labels={{ required: field.required, errorPrefix: field.errorPrefix }}
        normalize={(raw) => {
          const result = parseMoneyInput(raw, currency, options);
          if (result.kind === 'error') return { kind: 'error', code: result.code, message: reason(result.code) };
          return { kind: 'ok', value: result.kind === 'ok' ? result.money.amount : '' };
        }}
        onCommit={(value) => {
          const result = parseMoneyInput(value, currency, options);
          props.onCommit?.(result.kind === 'ok' ? result.money : null);
        }}
        testID={props.testID ? `${props.testID}-amount` : undefined}
      />
      <Select
        label={formatMessage(l.currency, { label: props.label })}
        items={props.currencies.map((code) => ({ id: code, label: code }))}
        selectedKey={currency}
        description={props.isCurrencyLocked ? l.currencyFixed : undefined}
        isDisabled={locked || props.isCurrencyLocked}
        onSelectionChange={(next) => {
          if (!locked && !props.isCurrencyLocked) props.onChange({ text, currency: next });
        }}
      />
    </View>
  );
}
