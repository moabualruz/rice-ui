export function selectFocusableOwner(nodes, expected, { width, height }) {
  if (!Array.isArray(nodes) || typeof expected !== 'string' || !expected.trim() || !Number.isSafeInteger(width) || width <= 0 || !Number.isSafeInteger(height) || height <= 0) {
    throw new Error('invalid native owner query');
  }
  const matches = nodes.filter((node) => node.focusable === 'true' && (node['content-desc'] || node.text || '').toLowerCase().includes(expected.toLowerCase()));
  if (matches.length !== 1) throw new Error('native focusable owner is missing or ambiguous');
  const node = matches[0];
  const bounds = node.bounds?.match(/^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$/);
  if (!bounds) throw new Error('invalid native owner bounds');
  const [left, top, right, bottom] = bounds.slice(1).map(Number);
  if (![left, top, right, bottom].every(Number.isSafeInteger) || left < 0 || top < 0 || right > width || bottom > height || left >= right || top >= bottom) {
    throw new Error('native focusable owner is outside the viewport');
  }
  return {
    name: node['content-desc'] || node.text,
    class: node.class,
    bounds: node.bounds,
    x: Math.round((left + right) / 2),
    y: Math.round((top + bottom) / 2),
  };
}
