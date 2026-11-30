import type { IllustrationProps } from '@moabualruz/rice-ui-core/contracts';
import * as stylex from '@stylexjs/stylex';

// Illustration is the slot for a product drawing given as path data: decoration, hidden from assistive technology, drawn
// at the drawing's own size unless the caller sets one. The kit ships no drawings; the shape colors are the product's.
// The native renderer (packages/native/src/Illustration.tsx) takes the same props.

// Illustration takes the shared contract from @moabualruz/rice-ui-core/contracts (docs/STANDARD.md).
export type { IllustrationDrawing, IllustrationProps, IllustrationShape } from '@moabualruz/rice-ui-core/contracts';

const s = stylex.create({ root: { display: 'block', flexShrink: 0, maxInlineSize: '100%', blockSize: 'auto' } });

export function Illustration({ drawing, width, height, testID }: IllustrationProps) {
  return (
    <svg
      width={width ?? drawing.size[0]}
      height={height ?? drawing.size[1]}
      viewBox={drawing.viewBox.join(' ')}
      aria-hidden="true"
      focusable="false"
      data-testid={testID}
      {...stylex.props(s.root)}
    >
      {drawing.shapes.map((shape, index) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: a drawing's shapes are a fixed list that never reorders.
        <path key={index} {...shape} />
      ))}
    </svg>
  );
}
