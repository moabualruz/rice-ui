// The tones of the shared status vocabulary and the non-color carrier each one has. Color is never the only
// cue: every tone also has a glyph (this table, for React Native and any text context) and a word the
// product supplies. The web Status mark draws the same shapes as an SVG sprite (s-success, s-info, s-warn,
// s-danger, s-neutral); stale, unknown and partial use these glyphs until ticket 19 adds sprites.

export const TONES = ['success', 'info', 'warn', 'danger', 'neutral', 'stale', 'unknown', 'partial'] as const;
export type ToneName = (typeof TONES)[number];

export const toneGlyph: Record<ToneName, { glyph: string; shape: string }> = {
  success: { glyph: '●', shape: 'circle' },
  info: { glyph: '◐', shape: 'half circle' },
  warn: { glyph: '◆', shape: 'diamond' },
  danger: { glyph: '■', shape: 'square' },
  neutral: { glyph: '○', shape: 'ring' },
  stale: { glyph: '▲', shape: 'triangle' },
  unknown: { glyph: '?', shape: 'question mark' },
  partial: { glyph: '◑', shape: 'right half circle' },
};
