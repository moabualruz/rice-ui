import { createShortcutRegistry, detectPlatform, type Platform, type ShortcutEntry, type ShortcutRegistry } from '@moabualruz/rice-ui-core/shell';
import { useEffect, useMemo, useState } from 'react';

// useShortcutRegistry makes one registry for the app and binds it to the window: a key event that completes a registered
// shortcut runs it. Single keys and sequences ("/", "G F") are ignored while the person types in a field; a chord with Ctrl,
// Meta or Alt (Mod+K) works everywhere.
const editable = (target: EventTarget | null) => {
  const el = target as HTMLElement | null;
  if (!el || !('tagName' in el)) return false;
  return el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName);
};

export function useShortcutRegistry(platform?: Platform): ShortcutRegistry {
  const p = platform ?? (typeof navigator === 'undefined' ? detectPlatform(undefined) : detectPlatform(navigator.userAgent, navigator.platform));
  const registry = useMemo(() => createShortcutRegistry({ platform: p }), [p]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing) return;
      if (editable(e.target) && !(e.ctrlKey || e.metaKey || e.altKey)) return;
      const hit = registry.handle(e);
      if (hit) {
        e.preventDefault();
        hit.run();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [registry]);
  return registry;
}

/** useShortcut registers one entry for as long as the component is mounted. A conflict throws ShortcutError (shortcut-conflict). */
export function useShortcut(registry: ShortcutRegistry, entry: ShortcutEntry | null) {
  // biome-ignore lint/correctness/useExhaustiveDependencies: the entry's identity is its id and keys; run is read through the closure
  useEffect(() => (entry ? registry.register(entry) : undefined), [registry, entry?.id, entry?.keys, entry?.scope, entry?.run]);
}

/** useCommandPalette owns the open state of a palette and binds Mod+K (or the keys given) to toggle it. */
export function useCommandPalette(registry: ShortcutRegistry, { keys = 'Mod+K', label = 'Command palette' }: { keys?: string; label?: string } = {}) {
  const [isOpen, setOpen] = useState(false);
  const entry = useMemo<ShortcutEntry>(() => ({ id: 'rice.palette', keys, label, run: () => setOpen((o) => !o) }), [keys, label]);
  useShortcut(registry, entry);
  return { isOpen, setOpen, open: () => setOpen(true), keys };
}
