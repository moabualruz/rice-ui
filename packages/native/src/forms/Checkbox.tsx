import { createContext, type ReactNode, useContext } from 'react';
import { Pressable, Text, View } from 'react-native';

import { useTheme } from '../theme.tsx';
import { useAnnounceError } from './announce.ts';
import { FieldDescription, FieldErrorText, FieldLabel } from './Chrome.tsx';
import { defaultFormLabels, type FormLabels } from './labels.ts';

// Checkbox is a pressable with role checkbox and the checked state (true, false or mixed). The check mark is a glyph, so
// the state is a shape as well as a color. CheckboxGroup names a set of them and shows a shared description and error.
export type CheckboxProps = {
  label: string;
  /** Alone: the value. In a group: leave undefined and give `value`. */
  isSelected?: boolean;
  onChange?: (selected: boolean) => void;
  value?: string;
  isIndeterminate?: boolean;
  isDisabled?: boolean;
  isInvalid?: boolean;
};

type GroupContext = { values: readonly string[]; toggle: (value: string, on: boolean) => void; isDisabled?: boolean };
const Group = createContext<GroupContext | undefined>(undefined);

export function Checkbox({ label, isSelected, onChange, value, isIndeterminate, isDisabled, isInvalid }: CheckboxProps) {
  const t = useTheme();
  const group = useContext(Group);
  const grouped = group !== undefined && value !== undefined;
  const selected = grouped ? group.values.includes(value) : !!isSelected;
  const disabled = isDisabled || group?.isDisabled;
  const toggle = () => (grouped ? group.toggle(value, !selected) : onChange?.(!selected));
  const checked: boolean | 'mixed' = isIndeterminate ? 'mixed' : selected;
  return (
    <Pressable
      role="checkbox"
      accessibilityLabel={label}
      accessibilityState={{ checked, disabled: !!disabled }}
      disabled={disabled}
      onPress={toggle}
      style={{ flexDirection: 'row', alignItems: 'center', gap: t.sp4, minHeight: 44, opacity: disabled ? 0.55 : 1 }}
      testID="checkbox"
    >
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={{
          width: 24,
          height: 24,
          alignItems: 'center',
          justifyContent: 'center',
          borderWidth: 2,
          borderRadius: t.rSm,
          borderColor: isInvalid ? t.danger : checked ? t.accent : t.borderStrong,
          backgroundColor: checked ? t.accent : t.surfaceSunk,
        }}
      >
        <Text style={{ color: t.accentFg, fontSize: 14, fontWeight: '700' }}>{checked === 'mixed' ? '−' : checked ? '✓' : ''}</Text>
      </View>
      <Text accessibilityElementsHidden importantForAccessibility="no" style={{ color: t.fg, fontSize: t.fs2, flexShrink: 1 }}>
        {label}
      </Text>
    </Pressable>
  );
}

export type CheckboxGroupProps = {
  label: string;
  description?: string;
  error?: string;
  isRequired?: boolean;
  isDisabled?: boolean;
  value: readonly string[];
  onChange: (value: string[]) => void;
  labels?: Partial<FormLabels>;
  children: ReactNode;
};

export function CheckboxGroup({ label, description, error, isRequired, isDisabled, value, onChange, labels, children }: CheckboxGroupProps) {
  const t = useTheme();
  const l = { ...defaultFormLabels, ...labels };
  useAnnounceError(error, l.errorPrefix);
  return (
    <Group.Provider value={{ values: value, isDisabled, toggle: (v, on) => onChange(on ? [...value, v] : value.filter((x) => x !== v)) }}>
      <View role="group" accessibilityLabel={isRequired ? `${label}, ${l.required}` : label} style={{ gap: t.sp3 }} testID="checkbox-group">
        <FieldLabel hidden={false} required={isRequired} requiredLabel={l.required}>
          {label}
        </FieldLabel>
        {children}
        <FieldDescription>{description}</FieldDescription>
        <FieldErrorText>{error}</FieldErrorText>
      </View>
    </Group.Provider>
  );
}
