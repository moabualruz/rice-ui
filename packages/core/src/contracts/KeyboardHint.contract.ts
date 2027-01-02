import { formatChord, type Platform, parseShortcut } from '../shortcuts.js';

// The KeyboardHint contract: the one props type the web (packages/web/src/ui/KeyboardHint.tsx) and native
// (packages/native/src/KeyboardHint.tsx) renderers take (docs/STANDARD.md). A hint shows the keys of an action only when
// the caller knows that a physical keyboard is in use. The component detects nothing and listens to nothing.

/** What the caller knows about the input device. Only 'physical' shows a hint. */
export type KeyboardEvidence = 'physical' | 'touch' | 'unknown';

export type KeyboardHintProps = {
  /** The keys as in the shortcut registry: "Mod+K", "/", "G F". */
  shortcut: string;
  /** Whose key symbols to show. */
  platform: Platform;
  /** 'unknown' by default. */
  evidence?: KeyboardEvidence;
  /** The same combination in the reader's language, for each platform: { apple: 'Command K', other: 'Control K' }. A blank text hides the hint. */
  spoken: Readonly<Record<Platform, string>>;
  /** testID on native, data-testid on web. 'keyboard-hint' by default. */
  testID?: string;
};

export type KeyboardHintView = {
  /** One key cap for each chord, at most two. */
  caps: string[];
  spoken: string;
};

/** What both renderers draw, or null when the hint stays hidden. Throws ShortcutError for an invalid shortcut that would be shown. */
export function keyboardHintView({ shortcut, platform, spoken, evidence = 'unknown' }: KeyboardHintProps): KeyboardHintView | null {
  const text = spoken[platform].trim();
  if (evidence !== 'physical' || text === '') return null;
  return { caps: parseShortcut(shortcut).map((chord) => formatChord(chord, platform)), spoken: text };
}
