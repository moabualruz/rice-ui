import { describe, expect, test, vi } from 'vitest';

import { createShortcutRegistry, detectPlatform, formatShortcut, type KeyEventLike, matchesChord, parseChord, parseShortcut, ShortcutError, shortcutId } from './shortcuts';

const key = (k: string, mods: Partial<KeyEventLike> = {}): KeyEventLike => ({ key: k, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, ...mods });
const code = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    return e instanceof ShortcutError ? e.code : 'other';
  }
  return 'none';
};

describe('parse', () => {
  test.each([
    ['Mod+K', { mod: true, key: 'k' }],
    ['ctrl+shift+P', { ctrl: true, shift: true, key: 'p' }],
    ['Cmd+Option+Enter', { meta: true, alt: true, key: 'enter' }],
    ['Esc', { key: 'escape' }],
    ['/', { key: '/' }],
    ['Mod++', { mod: true, key: '+' }],
    ['Space', { key: ' ' }],
    ['Up', { key: 'arrowup' }],
  ])('%s', (text, want) => {
    expect(parseChord(text)).toMatchObject(want);
  });

  test.each([
    ['empty part', 'Mod++K'],
    ['no key', 'Mod+Shift'],
    ['two keys', 'A+B'],
    ['repeated modifier', 'Ctrl+Ctrl+K'],
    ['Mod with Ctrl', 'Mod+Ctrl+K'],
    ['empty text', ''],
    ['three chords', 'G F H'],
  ])('%s is invalid-shortcut', (_name, text) => {
    expect(code(() => parseShortcut(text))).toBe('invalid-shortcut');
  });

  test('a sequence is two chords and an id resolves Mod for the platform', () => {
    expect(parseShortcut('G F')).toHaveLength(2);
    expect(shortcutId(parseShortcut('Mod+K'), 'apple')).toBe('meta+k');
    expect(shortcutId(parseShortcut('Mod+K'), 'other')).toBe('ctrl+k');
    expect(shortcutId(parseShortcut('Shift+Ctrl+K'), 'other')).toBe('ctrl+shift+k');
  });
});

describe('match and format', () => {
  test('Mod is Command on Apple and Control elsewhere, and an extra modifier never matches', () => {
    const k = parseChord('Mod+K');
    expect(matchesChord(k, key('k', { metaKey: true }), 'apple')).toBe(true);
    expect(matchesChord(k, key('k', { ctrlKey: true }), 'apple')).toBe(false);
    expect(matchesChord(k, key('K', { ctrlKey: true }), 'other')).toBe(true);
    expect(matchesChord(k, key('k', { ctrlKey: true, altKey: true }), 'other')).toBe(false);
    expect(matchesChord(k, key('k'), 'other')).toBe(false);
  });

  test('shift is part of a letter chord but a symbol carries its own', () => {
    expect(matchesChord(parseChord('Shift+K'), key('K', { shiftKey: true }), 'other')).toBe(true);
    expect(matchesChord(parseChord('K'), key('K', { shiftKey: true }), 'other')).toBe(false);
    expect(matchesChord(parseChord('/'), key('/'), 'other')).toBe(true);
    expect(matchesChord(parseChord('?'), key('?', { shiftKey: true }), 'other')).toBe(true);
  });

  test.each([
    ['Mod+K', 'apple', '⌘K'],
    ['Mod+K', 'other', 'Ctrl+K'],
    ['Mod+Shift+P', 'apple', '⇧⌘P'],
    ['Alt+ArrowDown', 'other', 'Alt+↓'],
    ['G F', 'other', 'G then F'],
    ['Esc', 'apple', 'Esc'],
  ] as const)('%s on %s shows %s', (shortcut, platform, shown) => {
    expect(formatShortcut(shortcut, platform)).toBe(shown);
  });

  test('the platform is read from the browser platform when available', () => {
    expect(detectPlatform('Mozilla/5.0 (Macintosh; Intel Mac OS X)', 'Linux x86_64')).toBe('other');
    expect(detectPlatform('Mozilla/5.0 (X11; Linux x86_64)', 'MacIntel')).toBe('apple');
    expect(detectPlatform('Mozilla/5.0 (Macintosh; Intel Mac OS X)')).toBe('apple');
    expect(detectPlatform('Mozilla/5.0 (X11; Linux x86_64)')).toBe('other');
    expect(detectPlatform(undefined)).toBe('other');
  });
});

describe('registry', () => {
  test('a registered shortcut fires on its keys and unregistering stops it', () => {
    const run = vi.fn();
    const registry = createShortcutRegistry();
    const off = registry.register({ id: 'palette', keys: 'Mod+K', label: 'Open the palette', run });
    expect(registry.handle(key('k', { ctrlKey: true }))?.id).toBe('palette');
    expect(registry.handle(key('k'))).toBeUndefined();
    off();
    expect(registry.handle(key('k', { ctrlKey: true }))).toBeUndefined();
    expect(registry.list()).toEqual([]);
  });

  test('the same keys conflict in one scope and not across scopes; the first chord of a sequence blocks the same single key', () => {
    const registry = createShortcutRegistry({ platform: 'apple' });
    registry.register({ id: 'a', keys: 'Mod+K', label: 'A', run: () => {} });
    expect(code(() => registry.register({ id: 'b', keys: 'Cmd+K', label: 'B', run: () => {} }))).toBe('shortcut-conflict');
    expect(() => registry.register({ id: 'c', keys: 'Mod+K', label: 'C', scope: 'table', run: () => {} })).not.toThrow();
    registry.register({ id: 'g', keys: 'G F', label: 'Go to frontier', run: () => {} });
    expect(code(() => registry.register({ id: 'h', keys: 'G', label: 'G alone', run: () => {} }))).toBe('shortcut-conflict');
    expect(() => registry.register({ id: 'i', keys: 'G R', label: 'Go to reports', run: () => {} })).not.toThrow();
    expect(code(() => registry.register({ id: 'a', keys: 'X', label: 'Same id', run: () => {} }))).toBe('shortcut-conflict');
    expect(code(() => registry.register({ id: 'bad', keys: 'A+B', label: 'Bad', run: () => {} }))).toBe('invalid-shortcut');
    expect(registry.conflicts()).toEqual([]);
    expect(registry.list('table').map((e) => e.id)).toEqual(['c']);
  });

  test('a sequence fires on the second chord within the window and not after it, and a wrong second key resets', () => {
    const registry = createShortcutRegistry({ sequenceMs: 1000 });
    registry.register({ id: 'f', keys: 'G F', label: 'Frontier', run: () => {} });
    expect(registry.handle(key('g'), 0)).toBeUndefined();
    expect(registry.handle(key('f'), 500)?.id).toBe('f');
    expect(registry.handle(key('g'), 2000)).toBeUndefined();
    expect(registry.handle(key('f'), 3500)).toBeUndefined();
    expect(registry.handle(key('g'), 4000)).toBeUndefined();
    expect(registry.handle(key('x'), 4100)).toBeUndefined();
    expect(registry.handle(key('f'), 4200)).toBeUndefined();
  });
});
