import NativeSlider from '@react-native-community/slider';
import { Text, View } from 'react-native';

import { useTheme } from '../theme.tsx';
import { FieldDescription } from './Chrome.tsx';

// Slider wraps @react-native-community/slider 5.2.0 (MIT, the version Expo SDK 57 bundles): UISlider on iOS and SeekBar on
// Android, so VoiceOver and TalkBack adjust it with their own gestures. The value is shown as text beside the label and
// the accessibility value carries it too.
export type SliderProps = {
  label: string;
  value: number;
  onValueChange: (value: number) => void;
  minimumValue: number;
  maximumValue: number;
  step?: number;
  description?: string;
  isDisabled?: boolean;
  /** Formats the value for display and for the accessibility value; default is the number. */
  format?: (value: number) => string;
};

export function Slider({ label, value, onValueChange, minimumValue, maximumValue, step = 1, description, isDisabled, format = String }: SliderProps) {
  const t = useTheme();
  const text = format(value);
  return (
    <View style={{ gap: t.sp2, opacity: isDisabled ? 0.55 : 1 }} testID="slider">
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: t.sp4 }}>
        <Text accessibilityElementsHidden importantForAccessibility="no" style={{ color: t.fg2, fontSize: t.fs1, fontWeight: '600', flexShrink: 1 }}>
          {label}
        </Text>
        <Text accessibilityElementsHidden importantForAccessibility="no" style={{ color: t.fg2, fontSize: t.fs1 }}>
          {text}
        </Text>
      </View>
      <NativeSlider
        accessibilityLabel={label}
        accessibilityHint={description}
        accessibilityValue={{ min: minimumValue, max: maximumValue, now: value, text }}
        value={value}
        onValueChange={onValueChange}
        minimumValue={minimumValue}
        maximumValue={maximumValue}
        step={step}
        disabled={isDisabled}
        minimumTrackTintColor={t.accent}
        maximumTrackTintColor={t.borderStrong}
        thumbTintColor={t.accent}
        style={{ height: 44 }}
      />
      <FieldDescription>{description}</FieldDescription>
    </View>
  );
}
