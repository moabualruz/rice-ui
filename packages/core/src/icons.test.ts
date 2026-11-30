import { expect, test } from 'vitest';

import { iconGlyph, iconIdPrefix, iconSize, isIconName, kitGlyphs, mirrorTransform, pathPaint, planGlyph, registerIcons, resolveIcon } from './icons';

test('the kit set keeps every rice-ui sprite name and adds the general set and the logical names', () => {
  for (const name of ['s-success', 's-info', 's-warn', 's-danger', 's-neutral', 'i-chev', 'i-check', 'i-open', 'i-search', 'i-x', 'i-external', 'i-config'])
    expect(isIconName(name), name).toBe(true);
  for (const name of ['edit', 'chevron-left', 'more', 'lock', 'back', 'previous', 'next', 'disclosure', 'forward']) expect(isIconName(name), name).toBe(true);
  expect(isIconName('no-such-icon')).toBe(false);
  expect(isIconName('toString')).toBe(false);
  expect(Object.keys(kitGlyphs).length).toBeGreaterThan(80);
});

test('logical names mirror in right-to-left and physical names never do', () => {
  for (const name of ['back', 'previous', 'next', 'disclosure', 'forward']) {
    expect(resolveIcon(name, 'rtl')?.mirrored, name).toBe(true);
    expect(resolveIcon(name, 'ltr')?.mirrored, name).toBe(false);
  }
  for (const name of ['chevron-left', 'arrow-right', 'i-chev', 'search']) expect(resolveIcon(name, 'rtl')?.mirrored, name).toBe(false);
  expect(resolveIcon('back', 'ltr')?.glyph.paths[0]?.d).toBe(kitGlyphs['chevron-left'].paths[0]?.d);
  expect(resolveIcon('unknown', 'ltr')).toBeUndefined();
});

test('the mirror transform reflects a glyph inside its own viewBox', () => {
  expect(mirrorTransform(kitGlyphs.back)).toBe('translate(24 0) scale(-1 1)');
  expect(mirrorTransform({ viewBox: [2, 0, 10, 10], paths: [] })).toBe('translate(14 0) scale(-1 1)');
});

test('paths paint with the given color: strokes by default, fills when asked, both for a filled stroked dot', () => {
  const stroke = pathPaint(kitGlyphs.edit, { d: 'M0 0' }, 'currentColor');
  expect(stroke).toEqual({ fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round', strokeDasharray: undefined });
  const filled = pathPaint(kitGlyphs['s-warn'], { d: 'M0 0', fill: true }, 'red');
  expect(filled).toEqual({ fill: 'red', stroke: 'none', strokeWidth: undefined, strokeLinecap: undefined, strokeLinejoin: undefined, strokeDasharray: undefined });
  const both = pathPaint(kitGlyphs['i-config'], { d: 'M0 0', fill: true, stroke: true, strokeWidth: 1.2 }, 'c');
  expect(both).toMatchObject({ fill: 'c', stroke: 'c', strokeWidth: 1.2, strokeLinecap: 'round' });
  expect(pathPaint(kitGlyphs['i-open'], kitGlyphs['i-open'].paths[0] ?? { d: '' }, 'c').strokeDasharray).toBe('2.5 2');
  expect(pathPaint(kitGlyphs['s-neutral'], { d: 'M0 0' }, 'c')).toMatchObject({ strokeWidth: 1.4, strokeLinecap: undefined });
});

test('more is a filled contour, the other general glyphs are strokes', () => {
  expect(kitGlyphs.more.paths[0]).toMatchObject({ fill: true, stroke: false });
  expect(kitGlyphs.edit.paths[0]?.fill).toBeUndefined();
});

test('registerIcons adds product glyphs, can replace a kit glyph, and its release restores what was there', () => {
  const ship = { viewBox: [0, 0, 24, 24], paths: [{ d: 'M1 1h22' }] } as const;
  const release = registerIcons({ ship, 'i-check': ship });
  expect(isIconName('ship')).toBe(true);
  expect(iconGlyph('ship')).toBe(ship);
  expect(iconGlyph('i-check')).toBe(ship);
  const second = registerIcons({ ship: { ...ship, direction: 'logical' } });
  expect(resolveIcon('ship', 'rtl')?.mirrored).toBe(true);
  second();
  expect(iconGlyph('ship')).toBe(ship);
  release();
  expect(isIconName('ship')).toBe(false);
  expect(iconGlyph('i-check')).toBe(kitGlyphs['i-check']);
});

test('iconSize keeps a positive finite size and otherwise falls back', () => {
  expect(iconSize(20)).toBe(20);
  expect(iconSize(undefined)).toBe(16);
  expect(iconSize(0, 24)).toBe(24);
  expect(iconSize(-1)).toBe(16);
  expect(iconSize(Number.NaN)).toBe(16);
  expect(iconSize(Number.POSITIVE_INFINITY)).toBe(16);
});

test('a multi-color product set: fixed colors and gradients stay, ids are unique per icon, and a tone repaints the whole glyph', async () => {
  const { glyphs } = (await import('../test/fixtures/multicolor-icons.json')).default as unknown as { glyphs: Record<string, import('./icons').IconGlyph> };
  const release = registerIcons(glyphs);
  const badge = iconGlyph('fixture-badge');
  if (!badge) throw new Error('fixture-badge is not registered');
  const plan = planGlyph(badge, 'currentColor', { idPrefix: iconIdPrefix(':r1:') });
  expect(plan.gradients.map((g) => [g.id, g.type])).toEqual([
    ['rir1-g-face', 'linear'],
    ['rir1-g-shine', 'radial'],
  ]);
  expect(plan.gradients[0]?.attributes).toEqual({ x1: 0, y1: 0, x2: 1, y2: 1, gradientUnits: 'objectBoundingBox' });
  expect(plan.gradients[1]?.stops[1]).toEqual({ offset: 1, stopColor: '#ffffff', stopOpacity: 0 });
  expect(plan.clips).toEqual([{ id: 'rir1-c-disc', d: 'M2 12a10 10 0 1 0 20 0a10 10 0 1 0-20 0Z', transform: undefined }]);
  expect(plan.paths.map((p) => [p.fill, p.stroke, p.clipPath])).toEqual([
    ['url(#rir1-g-face)', 'none', undefined],
    ['url(#rir1-g-shine)', 'none', 'url(#rir1-c-disc)'],
    ['none', '#ffffff', undefined],
  ]);
  const repainted = planGlyph(badge, 'red', { idPrefix: 'x-', repaint: true });
  expect(repainted.gradients).toEqual([]);
  expect(repainted.paths.map((p) => [p.fill, p.stroke])).toEqual([
    ['red', 'none'],
    ['red', 'none'],
    ['none', 'red'],
  ]);
  const flag = planGlyph(iconGlyph('fixture-flag') ?? kitGlyphs.edit, 'c');
  expect(flag.paths[2]).toMatchObject({ fill: 'none', stroke: 'c', transform: 'translate(4 4)', opacity: 0.5, strokeLinecap: undefined });
  expect(pathPaint(badge, { d: 'M0 0', fill: { gradient: 'missing' }, clip: 'missing' }, 'c')).toMatchObject({ fill: 'c', clipPath: undefined });
  release();
});
