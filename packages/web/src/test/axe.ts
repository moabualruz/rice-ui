import axe from 'axe-core';

// expectNoA11yViolations runs axe-core on the rendered DOM. jsdom has no layout or paint, so the color-contrast
// and region rules are off here; the Playwright run against the built catalog covers them in a real browser.
export async function a11yViolations(root: Element = document.body): Promise<string[]> {
  // React Aria's live announcer keeps a hidden node in the body after a pending button announces; it is not page content.
  const context = root === document.body ? { include: [['body']], exclude: [['[data-live-announcer]']] } : root;
  const result = await axe.run(context, { rules: { 'color-contrast': { enabled: false }, region: { enabled: false } } });
  return result.violations.map((v) => `${v.id}: ${v.help} (${v.nodes.map((n) => n.target.join(' ')).join(', ')})`);
}
