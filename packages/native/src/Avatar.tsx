import { avatarInitials, avatarMetrics } from '@moabualruz/rice-ui-core';
import type { AvatarProps } from '@moabualruz/rice-ui-core/contracts';
import { Text, View } from 'react-native';

import { Icon } from './icons/Icon.tsx';
import { useTheme } from './theme.tsx';

// Avatar: the web drawing (packages/web/src/ui/Avatar.tsx) on native. The initials ignore the system font scale so they
// stay inside the circle; the name is read from the label, not from the letters.

// Avatar takes the shared contract from @moabualruz/rice-ui-core/contracts (docs/STANDARD.md).
export type { AvatarProps } from '@moabualruz/rice-ui-core/contracts';

export function Avatar({ name, size = 40, label, testID = 'avatar' }: AvatarProps) {
  const t = useTheme();
  const px = Number.isFinite(size) && size > 0 ? size : 40;
  const initials = avatarInitials(name);
  const { fontSize, lineHeight, glyph } = avatarMetrics(px);
  return (
    <View
      testID={testID}
      role={label ? 'img' : undefined}
      accessible={!!label}
      accessibilityLabel={label}
      importantForAccessibility={label ? 'yes' : 'no-hide-descendants'}
      accessibilityElementsHidden={!label}
      style={{
        width: px,
        height: px,
        borderRadius: px / 2,
        overflow: 'hidden',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: t.surface2,
        borderWidth: 1,
        borderColor: t.border,
      }}
    >
      {initials ? (
        <Text
          testID={`${testID}-initials`}
          accessible={false}
          allowFontScaling={false}
          numberOfLines={1}
          style={{ color: t.fg, fontSize, lineHeight, fontWeight: '600', textAlign: 'center' }}
        >
          {initials}
        </Text>
      ) : (
        <Icon name="profile" size={glyph} />
      )}
    </View>
  );
}
