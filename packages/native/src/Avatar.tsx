import { avatarDiameter, avatarInitials, avatarMetrics } from '@moabualruz/rice-ui-core';
import type { AvatarProps } from '@moabualruz/rice-ui-core/contracts';
import { useState } from 'react';
import { Image, Text, View } from 'react-native';

import { Icon } from './icons/Icon.tsx';
import { useTheme } from './theme.tsx';

// Avatar: the web drawing (packages/web/src/ui/Avatar.tsx) on native. The initials ignore the system font scale so they
// stay inside the circle; the name is read from the label, not from the letters.

// Avatar takes the shared contract from @moabualruz/rice-ui-core/contracts (docs/STANDARD.md).
export type { AvatarProps } from '@moabualruz/rice-ui-core/contracts';

export function Avatar({ name, src, size, label = name?.trim(), testID = 'avatar' }: AvatarProps) {
  const t = useTheme();
  const [failedSrc, setFailedSrc] = useState<string>();
  const px = avatarDiameter(size);
  const initials = avatarInitials(name);
  const { fontSize, lineHeight, glyph } = avatarMetrics(px);
  return (
    <View
      testID={testID}
      role={label ? 'img' : undefined}
      accessible={!!label}
      accessibilityLabel={label ?? undefined}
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
      {src && failedSrc !== src ? (
        <Image testID={`${testID}-picture`} source={{ uri: src }} accessible={false} onError={() => setFailedSrc(src)} style={{ width: px, height: px }} />
      ) : initials ? (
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
