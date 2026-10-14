// Keyboard shortcuts (ticket rice-ui-v1/17), headless: a combination is written once as text ("Mod+K", "G F", "/"), parsed,
// matched against a keyboard event, shown in the user's own symbols (Command on a Mac, Ctrl elsewhere) and registered
// with conflict detection, so two commands can never claim the same keys by accident.
//
// Mod is Command on Apple platforms and Control elsewhere. A sequence of two chords is written with a space ("G F"); the
// registry reports a conflict when two entries are identical or when one is the first chord of the other, because the short
// one would fire before the long one could finish.
//
// Error codes are lowercase kebab-case (T14): invalid-shortcut, shortcut-conflict, shortcut-unknown.

export type Chord = { mod: boolean; ctrl: boolean; meta: boolean; alt: boolean; shift: boolean; key: string };

export type ShortcutErrorCode = 'invalid-shortcut' | 'shortcut-conflict' | 'shortcut-unknown';
export class ShortcutError extends Error {
  readonly code: ShortcutErrorCode;
  constructor(code: ShortcutErrorCode, message: string) {
    super(message);
    this.name = 'ShortcutError';
    this.code = code;
  }
}

const KEY_ALIASES: Record<string, string> = {
  esc: 'escape',
  return: 'enter',
  del: 'delete',
  space: ' ',
  spacebar: ' ',
  up: 'arrowup',
  down: 'arrowdown',
  left: 'arrowleft',
  right: 'arrowright',
  plus: '+',
};
const MODIFIERS = new Set(['mod', 'ctrl', 'control', 'cmd', 'command', 'meta', 'alt', 'option', 'shift']);

/** parseChord reads one chord such as "Mod+Shift+K". It refuses an empty key, a repeated modifier and two keys. */
export function parseChord(text: string): Chord {
  const parts = text.split('+').map((p) => p.trim());
  // "Mod++" and "+" mean the plus key; a lone "+" splits into two empty parts.
  if (text.trim().endsWith('+') && parts.length >= 2) parts.splice(parts.length - 2, 2, '+');
  const chord: Chord = { mod: false, ctrl: false, meta: false, alt: false, shift: false, key: '' };
  for (const raw of parts) {
    const p = raw.toLowerCase();
    if (p === '') throw new ShortcutError('invalid-shortcut', `The shortcut "${text}" has an empty part.`);
    if (MODIFIERS.has(p)) {
      const name = p === 'control' ? 'ctrl' : p === 'cmd' || p === 'command' ? 'meta' : p === 'option' ? 'alt' : p;
      if (chord[name as 'mod'] === true) throw new ShortcutError('invalid-shortcut', `The shortcut "${text}" repeats ${p}.`);
      chord[name as 'mod'] = true;
      continue;
    }
    if (chord.key !== '') throw new ShortcutError('invalid-shortcut', `The shortcut "${text}" has more than one key.`);
    chord.key = KEY_ALIASES[p] ?? p;
  }
  if (chord.key === '') throw new ShortcutError('invalid-shortcut', `The shortcut "${text}" has no key.`);
  if (chord.mod && (chord.ctrl || chord.meta)) throw new ShortcutError('invalid-shortcut', `The shortcut "${text}" mixes Mod with Ctrl or Meta.`);
  return chord;
}

/** parseShortcut reads a chord or a sequence of chords separated by spaces. A space as the key is written "Space". */
export function parseShortcut(text: string): Chord[] {
  const chords = text.trim().split(/\s+/).filter(Boolean).map(parseChord);
  if (chords.length === 0) throw new ShortcutError('invalid-shortcut', 'A shortcut is empty.');
  if (chords.length > 2) throw new ShortcutError('invalid-shortcut', `The shortcut "${text}" has more than two chords.`);
  return chords;
}

export type Platform = 'apple' | 'other';

/** The platform the keys are read for; the browser says it in navigator, a native app in its own Platform module. */
export function detectPlatform(userAgent: string | undefined, platform?: string): Platform {
  return /Mac|iPhone|iPad|iPod/i.test(platform ?? userAgent ?? '') ? 'apple' : 'other';
}

/** A chord with Mod resolved to Meta (Apple) or Ctrl (other), written in a fixed order so equal chords have equal text. */
export function chordId(chord: Chord, platform: Platform): string {
  const meta = chord.meta || (chord.mod && platform === 'apple');
  const ctrl = chord.ctrl || (chord.mod && platform === 'other');
  return `${ctrl ? 'ctrl+' : ''}${meta ? 'meta+' : ''}${chord.alt ? 'alt+' : ''}${chord.shift ? 'shift+' : ''}${chord.key}`;
}

export const shortcutId = (chords: readonly Chord[], platform: Platform): string => chords.map((c) => chordId(c, platform)).join(' ');

export type KeyEventLike = { key: string; ctrlKey: boolean; metaKey: boolean; altKey: boolean; shiftKey: boolean };

/** True when the event is exactly this chord: the same modifiers (no extra one) and the same key. */
export function matchesChord(chord: Chord, event: KeyEventLike, platform: Platform): boolean {
  const meta = chord.meta || (chord.mod && platform === 'apple');
  const ctrl = chord.ctrl || (chord.mod && platform === 'other');
  if (event.metaKey !== meta || event.ctrlKey !== ctrl || event.altKey !== chord.alt) return false;
  const key = event.key.toLowerCase();
  // A letter chord ignores shift unless the chord names it (Shift+K arrives as "K"); a symbol key carries its own shift.
  if (chord.shift !== event.shiftKey && /^[a-z0-9]$/.test(chord.key)) return false;
  return key === chord.key;
}

const GLYPHS: Record<string, string> = {
  escape: 'Esc',
  enter: 'Enter',
  arrowup: '↑',
  arrowdown: '↓',
  arrowleft: '←',
  arrowright: '→',
  ' ': 'Space',
  delete: 'Del',
  backspace: 'Backspace',
  tab: 'Tab',
};

/** formatChord shows a chord in the user's own symbols: "⌘K" on Apple platforms, "Ctrl+K" elsewhere. */
export function formatChord(chord: Chord, platform: Platform): string {
  const meta = chord.meta || (chord.mod && platform === 'apple');
  const ctrl = chord.ctrl || (chord.mod && platform === 'other');
  const key = GLYPHS[chord.key] ?? chord.key.toUpperCase();
  if (platform === 'apple') return `${ctrl ? '⌃' : ''}${chord.alt ? '⌥' : ''}${chord.shift ? '⇧' : ''}${meta ? '⌘' : ''}${key}`;
  return [ctrl ? 'Ctrl' : '', meta ? 'Meta' : '', chord.alt ? 'Alt' : '', chord.shift ? 'Shift' : '', key].filter(Boolean).join('+');
}

export const formatShortcut = (shortcut: string, platform: Platform): string =>
  parseShortcut(shortcut)
    .map((c) => formatChord(c, platform))
    .join(' then ');

export type ShortcutEntry = {
  id: string;
  /** The keys as text: "Mod+K", "/", "G F". */
  keys: string;
  /** What it does, in the product's words (shown in the palette and a help list). */
  label: string;
  /** A scope names where it applies; the same keys in different scopes do not conflict ("global", "table"). */
  scope?: string;
  run: () => void;
};

export type ShortcutRegistry = {
  /** Registers an entry and returns its unregister function. Throws ShortcutError: invalid-shortcut, shortcut-conflict. */
  register(entry: ShortcutEntry): () => void;
  list(scope?: string): readonly ShortcutEntry[];
  /** Finds the entry a key event completes. A first chord of a sequence is remembered for `sequenceMs`. Returns undefined when none fires. */
  handle(event: KeyEventLike, now?: number): ShortcutEntry | undefined;
  /** The conflicts among the registered entries (none while register refuses them); for tests and for help screens. */
  conflicts(): { a: string; b: string }[];
};

export const SEQUENCE_MS = 1200;

export function createShortcutRegistry({ platform = 'other', sequenceMs = SEQUENCE_MS }: { platform?: Platform; sequenceMs?: number } = {}): ShortcutRegistry {
  type Stored = { entry: ShortcutEntry; chords: Chord[]; id: string; scope: string };
  const stored = new Map<string, Stored>();
  let pending: { chord: string; at: number; scope?: string } | null = null;

  const clash = (a: Stored, b: Stored): boolean => {
    if (a.scope !== b.scope) return false;
    if (a.id === b.id) return true;
    // One is the first chord of the other: the short one would fire before the long one could finish.
    const [shorter, longer] = a.chords.length <= b.chords.length ? [a, b] : [b, a];
    return shorter.chords.length === 1 && longer.chords.length === 2 && chordId(shorter.chords[0] as Chord, platform) === chordId(longer.chords[0] as Chord, platform);
  };

  return {
    register(entry) {
      const chords = parseShortcut(entry.keys);
      const next: Stored = { entry, chords, id: shortcutId(chords, platform), scope: entry.scope ?? 'global' };
      if (stored.has(entry.id)) throw new ShortcutError('shortcut-conflict', `The shortcut entry ${entry.id} is already registered.`);
      for (const other of stored.values()) {
        if (clash(next, other)) throw new ShortcutError('shortcut-conflict', `${entry.keys} for "${entry.label}" conflicts with ${other.entry.keys} for "${other.entry.label}".`);
      }
      stored.set(entry.id, next);
      return () => {
        stored.delete(entry.id);
      };
    },
    list: (scope) => [...stored.values()].filter((s) => scope === undefined || s.scope === scope).map((s) => s.entry),
    handle(event, now = Date.now()) {
      const live = pending && now - pending.at <= sequenceMs ? pending : null;
      pending = null;
      for (const s of stored.values()) {
        const [first, second] = s.chords;
        if (live && s.chords.length === 2 && chordId(first as Chord, platform) === live.chord && second && matchesChord(second, event, platform)) return s.entry;
      }
      for (const s of stored.values()) {
        const [first] = s.chords;
        if (!first || !matchesChord(first, event, platform)) continue;
        if (s.chords.length === 1) return s.entry;
        pending = { chord: chordId(first, platform), at: now };
        return undefined;
      }
      return undefined;
    },
    conflicts() {
      const all = [...stored.values()];
      const out: { a: string; b: string }[] = [];
      for (let i = 0; i < all.length; i++)
        for (let j = i + 1; j < all.length; j++) if (clash(all[i] as Stored, all[j] as Stored)) out.push({ a: (all[i] as Stored).entry.id, b: (all[j] as Stored).entry.id });
      return out;
    },
  };
}
