import { createContext, type ReactNode, useContext } from 'react';
import { Pressable, Text, View } from 'react-native';

import { useTheme } from '../theme.tsx';
import { useAnnounceError } from './announce.ts';
import { FieldDescription, FieldErrorText, FieldLabel } from './Chrome.tsx';
import { defaultFormLabels, type FormLabels } from './labels.ts';

// RadioGroup is a radiogroup of Radio pressables, each with role radio and the checked state. The selected radio is a
// filled dot, a shape as well as a color.
type Context = { value: string | undefined; select: (value: string) => void; isDisabled?: boolean };
const RadioContext = createContext<Context | undefined>(undefined);

export type RadioProps = { label: string; value: string; isDisabled?: boolean };

export function Radio({ label, value, isDisabled }: RadioProps) {
  const t = useTheme();
  const group = useContext(RadioContext);
  const selected = group?.value === value;
  const disabled = isDisabled || group?.isDisabled;
  return (
    <Pressable
      role="radio"
      accessibilityLabel={label}
      accessibilityState={{ checked: selected, disabled: !!disabled }}
      disabled={disabled}
      onPress={() => group?.select(value)}
      style={{ flexDirection: 'row', alignItems: 'center', gap: t.sp4, minHeight: 44, opacity: disabled ? 0.55 : 1 }}
      testID={`radio-${value}`}
    >
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={{
          width: 24,
          height: 24,
          borderRadius: 12,
          alignItems: 'center',
          justifyContent: 'center',
          borderWidth: 2,
          borderColor: selected ? t.accent : t.borderStrong,
          backgroundColor: t.surfaceSunk,
        }}
      >
        {selected && <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: t.accent }} />}
      </View>
      <Text accessibilityElementsHidden importantForAccessibility="no" style={{ color: t.fg, fontSize: t.fs2, flexShrink: 1 }}>
        {label}
      </Text>
    </Pressable>
  );
}

export type RadioGroupProps = {
  label: string;
  description?: string;
  error?: string;
  isRequired?: boolean;
  isDisabled?: boolean;
  value: string | undefined;
  onValueChange: (value: string) => void;
  labels?: Partial<FormLabels>;
  children: ReactNode;
};

export function RadioGroup({ label, description, error, isRequired, isDisabled, value, onValueChange, labels, children }: RadioGroupProps) {
  const t = useTheme();
  const l = { ...defaultFormLabels, ...labels };
  useAnnounceError(error, l.errorPrefix);
  return (
    <RadioContext.Provider value={{ value, select: onValueChange, isDisabled }}>
      <View role="radiogroup" accessibilityLabel={isRequired ? `${label}, ${l.required}` : label} style={{ gap: t.sp3 }} testID="radio-group">
        <FieldLabel hidden={false} required={isRequired} requiredLabel={l.required}>
          {label}
        </FieldLabel>
        {children}
        <FieldDescription>{description}</FieldDescription>
        <FieldErrorText>{error}</FieldErrorText>
      </View>
    </RadioContext.Provider>
  );
}
