import type { IllustrationProps } from '@moabualruz/rice-ui-core/contracts';
import Svg, { Path } from 'react-native-svg';

// Illustration: the slot for a product drawing given as path data (the web renderer is packages/web/src/ui/Illustration.tsx).
// Decoration, hidden from VoiceOver and TalkBack. The kit ships no drawings.

// Illustration takes the shared contract from @moabualruz/rice-ui-core/contracts (docs/STANDARD.md).
export type { IllustrationDrawing, IllustrationProps, IllustrationShape } from '@moabualruz/rice-ui-core/contracts';

export function Illustration({ drawing, width, height, testID }: IllustrationProps) {
  return (
    <Svg
      testID={testID}
      width={width ?? drawing.size[0]}
      height={height ?? drawing.size[1]}
      viewBox={drawing.viewBox.join(' ')}
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      style={{ flexShrink: 0 }}
    >
      {drawing.shapes.map((shape, index) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: a drawing's shapes are a fixed list that never reorders.
        <Path key={index} {...shape} />
      ))}
    </Svg>
  );
}
