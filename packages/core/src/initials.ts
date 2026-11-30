import type { AvatarProps } from './contracts/Avatar.contract.js';

// Initials for Avatar. Pure and locale neutral: the display name decides the script.

const invisible = /[\p{Cc}\p{Cf}\u0640]/gu;
const firstLetter = /^[^\p{L}]*(\p{L})(\p{M}*)/u;
const arabicScript = /^\p{Script=Arabic}$/u;
const zeroWidthNonJoiner = '\u200c';

function wordInitial(word: string): string | undefined {
  const match = firstLetter.exec(word);
  if (!match) return undefined;
  const letter = Array.from((match[1] ?? '').toUpperCase())[0] ?? '';
  // Arabic marks (harakat) belong to the written word, not to the initial.
  return arabicScript.test(letter) ? letter : letter + (match[2] ?? '');
}

/**
 * avatarInitials returns up to two initials from a display name: the first and last word, or the single word's first
 * letter; undefined when the name has no letter, so the caller shows the neutral person glyph. Adjacent Arabic initials
 * are kept apart with a zero width non-joiner so they read as two letters.
 */
export function avatarInitials(name: string | undefined | null): string | undefined {
  if (typeof name !== 'string') return undefined;
  const words = name
    .normalize('NFC')
    .replace(invisible, ' ')
    .split(/\s+/u)
    .map(wordInitial)
    .filter((initial): initial is string => initial !== undefined);
  const first = words[0];
  const last = words[words.length - 1];
  if (first === undefined || last === undefined) return undefined;
  if (words.length === 1) return first;
  const joiner = arabicScript.test(Array.from(first)[0] ?? '') && arabicScript.test(Array.from(last)[0] ?? '') ? zeroWidthNonJoiner : '';
  return first + joiner + last;
}

/** Avatar initials and glyph proportions for a diameter in px, the same on every platform. */
export function avatarMetrics(size: number): { fontSize: number; lineHeight: number; glyph: number } {
  const fontSize = Math.round(size * 0.36);
  return { fontSize, lineHeight: Math.round(fontSize * 1.25), glyph: Math.round(size * 0.5) };
}

const avatarSizes = { sm: 24, md: 32, lg: 40 };

export function avatarDiameter(size: AvatarProps['size']): number {
  if (typeof size === 'number') return Number.isFinite(size) && size > 0 ? size : avatarSizes.lg;
  return avatarSizes[size ?? 'md'];
}
