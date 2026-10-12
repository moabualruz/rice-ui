import type { StatusTone } from '@moabualruz/rice-ui-core/status';
import { toneGlyph } from '@moabualruz/rice-ui-tokens/tones';

import type { useTheme } from '../theme.tsx';

type Theme = ReturnType<typeof useTheme>;

// toneColors maps a shared tone to the foreground, background and edge colors of the native theme. The glyph is
// the non-color cue: every tone has its own shape, so the meaning never rests on color alone.
export function toneColors(theme: Theme, tone: StatusTone): { fg: string; bg: string; edge: string; glyph: string } {
  const glyph = toneGlyph[tone].glyph;
  switch (tone) {
    case 'success':
      return { fg: theme.success, bg: theme.successSoft, edge: theme.success, glyph };
    case 'info':
      return { fg: theme.info, bg: theme.infoSoft, edge: theme.info, glyph };
    case 'warn':
      return { fg: theme.warn, bg: theme.warnSoft, edge: theme.warn, glyph };
    case 'danger':
      return { fg: theme.danger, bg: theme.dangerSoft, edge: theme.danger, glyph };
    case 'stale':
      return { fg: theme.staleFg, bg: theme.staleBg, edge: theme.staleBorder, glyph };
    case 'unknown':
      return { fg: theme.unknownFg, bg: theme.unknownBg, edge: theme.unknownBorder, glyph };
    case 'partial':
      return { fg: theme.partialFg, bg: theme.partialBg, edge: theme.partialBorder, glyph };
    default:
      return { fg: theme.fg2, bg: theme.surface2, edge: theme.border, glyph };
  }
}
