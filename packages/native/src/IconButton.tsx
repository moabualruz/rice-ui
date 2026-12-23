import type { IconButtonProps } from '@moabualruz/rice-ui-core/contracts';
import { useI18n } from '@moabualruz/rice-ui-core/i18n';
import { Pressable } from 'react-native';

import { Icon } from './icons/Icon.tsx';
import { useTheme } from './theme.tsx';

// IconButton on native: a Pressable with the button role (a toggle reports checked), named by its required label and
// sized by the density tokens (controlMd, never below targetMin). The web renderer (packages/web/src/ui/IconButton.tsx)
// takes the same props.

// IconButton takes the shared contract from @moabualruz/rice-ui-core/contracts (docs/STANDARD.md).
export type { IconButtonProps } from '@moabualruz/rice-ui-core/contracts';

export function IconButton({ icon, label, onPress, onClick, isDisabled, disabled, isPressed: checked, isExpanded, tone, testID, ...aria }: IconButtonProps) {
  const isPressed = checked ?? aria['aria-pressed'];
  const t = useTheme();
  const off = !!(isDisabled ?? disabled);
  const direction = useI18n().direction ?? 'inherit';
  const side = Math.max(t.controlMd, t.targetMin);
  return (
    <Pressable
      testID={testID}
      accessibilityRole={isPressed === undefined ? 'button' : 'togglebutton'}
      accessibilityLabel={label}
      accessibilityState={{ disabled: off, checked: isPressed, expanded: isExpanded ?? aria['aria-expanded'] }}
      disabled={off}
      onPress={() => (onPress ?? onClick)?.()}
      style={({ pressed }) => ({
        direction,
        width: side,
        height: side,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: t.rAction,
        backgroundColor: isPressed ? t.accentSoft : pressed ? t.surface2 : 'transparent',
        opacity: off ? 0.55 : 1,
      })}
    >
      <Icon name={icon} size={20} tone={tone ?? (isPressed ? 'fg' : 'muted')} />
    </Pressable>
  );
}
