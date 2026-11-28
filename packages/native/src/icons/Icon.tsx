import type { IconProps } from '@moabualruz/rice-ui-core/contracts';
import { useI18n } from '@moabualruz/rice-ui-core/i18n';
import { type IconGlyph, type IconTone, iconSize, mirrorTransform, pathPaint, resolveIcon } from '@moabualruz/rice-ui-core/icons';
import type { NativeTheme } from '@moabualruz/rice-ui-tokens/native';
import { I18nManager, View } from 'react-native';
import Svg, { G, Path } from 'react-native-svg';

import { useTheme } from '../theme.tsx';

// Icon draws one glyph of the typed registry (@moabualruz/rice-ui-core/icons, docs/icons.md) with react-native-svg: the
// same names and drawings as the web. It is decoration, hidden from VoiceOver and TalkBack; the control or text beside it
// names it. Logical names (back, previous, next, disclosure, forward) mirror in right-to-left: inside an I18nProvider its
// direction decides, otherwise I18nManager (an app that runs with forceRTL). React Native flips a row in right-to-left,
// but not the drawing inside an SVG, so the mirror is applied here.

// Icon takes the shared contract from @moabualruz/rice-ui-core/contracts (docs/STANDARD.md).
export type { IconProps } from '@moabualruz/rice-ui-core/contracts';

const TONE_ROLE: Record<IconTone, keyof NativeTheme> = {
  current: 'fg',
  fg: 'fg',
  muted: 'fg3',
  accent: 'accent',
  success: 'success',
  warn: 'warn',
  danger: 'danger',
  info: 'info',
};

/** toneColor maps an icon tone to the theme color; `current` has no inherited color on native, so it is the text color. */
export function toneColor(theme: NativeTheme, tone: IconTone = 'current'): string {
  return String(theme[TONE_ROLE[tone]]);
}

function Paths({ glyph, color }: { glyph: IconGlyph; color: string }) {
  return glyph.paths.map((path, index) => (
    // biome-ignore lint/suspicious/noArrayIndexKey: a glyph's paths are a fixed list that never reorders.
    <Path key={index} d={path.d} {...pathPaint(glyph, path, color)} />
  ));
}

export function Icon({ name, size, tone, testID }: IconProps) {
  const theme = useTheme();
  const direction = useI18n().direction ?? (I18nManager.isRTL ? 'rtl' : 'ltr');
  const px = iconSize(size);
  const resolved = resolveIcon(name, direction);
  const hidden = { accessible: false, importantForAccessibility: 'no-hide-descendants', accessibilityElementsHidden: true } as const;
  // A product name that was declared but never registered keeps its box, so the layout does not jump.
  if (!resolved) return <View testID={testID} {...hidden} style={{ width: px, height: px }} />;
  const { glyph, mirrored } = resolved;
  const color = toneColor(theme, tone);
  return (
    <Svg testID={testID} width={px} height={px} viewBox={glyph.viewBox.join(' ')} {...hidden} style={{ flexShrink: 0 }}>
      {mirrored ? (
        <G transform={mirrorTransform(glyph)}>
          <Paths glyph={glyph} color={color} />
        </G>
      ) : (
        <Paths glyph={glyph} color={color} />
      )}
    </Svg>
  );
}
