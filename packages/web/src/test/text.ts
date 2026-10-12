// accessibleText is the text a screen reader would read from an element: its text content without the parts
// hidden with aria-hidden (decorative glyphs, the visible duplicate of a screen reader label). Whitespace is collapsed.
export function accessibleText(element: Element | null | undefined): string {
  if (!element) return '';
  const copy = element.cloneNode(true) as Element;
  for (const hidden of Array.from(copy.querySelectorAll('[aria-hidden="true"]'))) hidden.remove();
  return (copy.textContent ?? '').replace(/\s+/g, ' ').trim();
}
