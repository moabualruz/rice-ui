// The Illustration contract: the one props type the web (packages/web/src/ui/Illustration.tsx) and native
// (packages/native/src/Illustration.tsx) renderers take (docs/STANDARD.md). The kit owns the slot, not the drawings: a
// product passes its drawing as path data, and the renderer draws it decoratively (hidden from assistive technology).

export type IllustrationShape = {
  d: string;
  fill: string;
  fillRule?: 'nonzero' | 'evenodd';
  stroke?: string;
  strokeWidth?: number;
  strokeLinecap?: 'butt' | 'round' | 'square';
  strokeLinejoin?: 'miter' | 'round' | 'bevel';
  strokeDasharray?: string;
  transform?: string;
};

export type IllustrationDrawing = {
  /** Default rendered size in px: width, height. */
  size: readonly [number, number];
  viewBox: readonly [number, number, number, number];
  shapes: readonly IllustrationShape[];
};

export type IllustrationProps = {
  drawing: IllustrationDrawing;
  width?: number;
  height?: number;
  testID?: string;
};
