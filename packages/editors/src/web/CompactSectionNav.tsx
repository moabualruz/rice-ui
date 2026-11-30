import { ActionButton, useMedia } from '@moabualruz/rice-ui-web';
import * as stylex from '@stylexjs/stylex';
import { type RefObject, useEffect, useState } from 'react';

import { a } from './styles.js';

/** The phone breakpoint of the web editors. Native editors decide by nativeDeviceClass instead. */
export const COMPACT_EDITOR_QUERY = '(max-width: 767px)';

export interface CompactEditorSection {
  readonly label: string;
  readonly element: HTMLElement;
}

/** Outermost sections inside scope, named by their own level 2 heading or, without one, their region name. */
export function compactEditorSections(scope: ParentNode): CompactEditorSection[] {
  const sections: CompactEditorSection[] = [];
  for (const element of Array.from(scope.querySelectorAll<HTMLElement>('section'))) {
    const outer = element.parentElement?.closest('section');
    if (outer && scope.contains(outer)) continue;
    const label = (element.querySelector('h2')?.textContent ?? element.getAttribute('aria-label') ?? '').trim();
    if (label) sections.push({ label, element });
  }
  return sections;
}

/** Moves the viewport and keyboard focus to one section without changing selection, draft or model state. */
export function revealEditorSection(element: HTMLElement) {
  if (!element.hasAttribute('tabindex')) element.setAttribute('tabindex', '-1');
  element.scrollIntoView?.({ block: 'start' });
  element.focus({ preventScroll: true });
}

/** Phone-width section navigation: every section stays mounted, so drafts and selection are unchanged; the list jumps
 * straight to the inspector, results or recovery instead of scrolling one long page. */
export function CompactSectionNav({ scope, label }: { readonly scope: RefObject<HTMLElement | null>; readonly label: string }) {
  const phone = useMedia(COMPACT_EDITOR_QUERY);
  const [labels, setLabels] = useState<readonly string[]>([]);
  useEffect(() => {
    const root = scope.current;
    if (!phone || !root) {
      setLabels([]);
      return;
    }
    const read = () => {
      const next = compactEditorSections(root).map((section) => section.label);
      setLabels((current) => (current.length === next.length && current.every((item, index) => item === next[index]) ? current : next));
    };
    read();
    const observer = new MutationObserver(read);
    observer.observe(root, { childList: true, subtree: true, characterData: true });
    return () => observer.disconnect();
  }, [phone, scope]);
  if (!phone || !labels.length) return null;
  return (
    <nav aria-label={label} data-testid="authoring-compact-sections" {...stylex.props(a.nav)}>
      {labels.map((item, index) => (
        <ActionButton
          // biome-ignore lint/suspicious/noArrayIndexKey: two sections may share a heading; the position tells them apart
          key={`${index}:${item}`}
          small
          onPress={() => {
            const section = scope.current ? compactEditorSections(scope.current)[index] : undefined;
            if (section) revealEditorSection(section.element);
          }}
        >
          {item}
        </ActionButton>
      ))}
    </nav>
  );
}
