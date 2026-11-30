import type { IconProps } from '@moabualruz/rice-ui-core/contracts';
import { type IconGlyph as Glyph, registerIcons } from '@moabualruz/rice-ui-core/icons';
import { render } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { afterEach, expect, test } from 'vitest';

import multicolor from '../../../core/test/fixtures/multicolor-icons.json';
import { I18nProvider } from '../i18n/I18nProvider';
import { Icon, IconGlyph } from './Icon';

type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;
const sameProps: Equal<ComponentProps<typeof Icon>, IconProps> = true;

afterEach(() => {
  document.documentElement.removeAttribute('dir');
});

test('Icon takes exactly the shared contract props', () => {
  expect(sameProps).toBe(true);
});

test('a logical icon mirrors inside an Arabic provider and a physical one does not', () => {
  const { container } = render(
    <I18nProvider locale="ar">
      <Icon name="back" testID="back" />
      <Icon name="chevron-left" testID="physical" />
    </I18nProvider>,
  );
  const back = container.querySelector('[data-testid="back"]');
  expect(back).toHaveAttribute('data-mirrored', 'true');
  expect(back?.querySelector('g')).toHaveAttribute('transform', 'translate(24 0) scale(-1 1)');
  expect(container.querySelector('[data-testid="physical"]')).not.toHaveAttribute('data-mirrored');
});

test('outside a provider the document direction decides, and a forced left-to-right provider wins over it', () => {
  document.documentElement.dir = 'rtl';
  const { container, rerender } = render(<Icon name="next" testID="next" />);
  expect(container.querySelector('[data-testid="next"]')).toHaveAttribute('data-mirrored', 'true');
  rerender(
    <I18nProvider locale="ar" direction="ltr">
      <Icon name="next" testID="next" />
    </I18nProvider>,
  );
  expect(container.querySelector('[data-testid="next"]')).not.toHaveAttribute('data-mirrored');
});

test('size falls back to 16 for an unusable value, and a filled glyph paints its fill', () => {
  const { container } = render(
    <>
      <Icon name="more" size={0} testID="more" />
      <Icon name="edit" size={24} testID="edit" />
    </>,
  );
  const more = container.querySelector('[data-testid="more"]');
  expect(more).toHaveAttribute('width', '16');
  expect(more?.querySelector('path')).toHaveAttribute('fill', 'currentColor');
  expect(more?.querySelector('path')).toHaveAttribute('stroke', 'none');
  expect(container.querySelector('[data-testid="edit"]')).toHaveAttribute('width', '24');
});

test('a tone sets the color from a token role, so two tones differ', () => {
  const { container } = render(
    <>
      <Icon name="alert" tone="danger" testID="danger" />
      <Icon name="alert" tone="muted" testID="muted" />
      <Icon name="alert" testID="current" />
    </>,
  );
  const cls = (id: string) => container.querySelector(`[data-testid="${id}"]`)?.getAttribute('class');
  expect(cls('danger')).not.toBe(cls('muted'));
  expect(cls('danger')).not.toBe(cls('current'));
});

test('a registered product glyph draws inline; a name in no registry falls back to the sprite symbol', () => {
  const release = registerIcons({ ship: { viewBox: [0, 0, 20, 20], paths: [{ d: 'M1 1h18' }] } });
  const { container } = render(
    <>
      <IconGlyph name="ship" />
      <IconGlyph name="k-product" />
    </>,
  );
  expect(container.querySelector('svg[data-icon="ship"]')).toHaveAttribute('viewBox', '0 0 20 20');
  expect(container.querySelector('svg[data-icon="k-product"] use')).toHaveAttribute('href', '#k-product');
  release();
});

test('a multi-color product set draws its gradients, clip and fixed colors, with ids unique per icon; a tone repaints it', () => {
  const release = registerIcons(multicolor.glyphs as unknown as Record<string, Glyph>);
  const { container } = render(
    <>
      <IconGlyph name="fixture-badge" size={24} testID="a" />
      <IconGlyph name="fixture-badge" size={24} testID="b" />
      <IconGlyph name="fixture-badge" size={24} tone="muted" testID="muted" />
    </>,
  );
  const a = container.querySelector('[data-testid="a"]');
  const b = container.querySelector('[data-testid="b"]');
  const aIds = [...(a?.querySelectorAll('linearGradient, radialGradient, clipPath') ?? [])].map((node) => node.id);
  const bIds = [...(b?.querySelectorAll('linearGradient, radialGradient, clipPath') ?? [])].map((node) => node.id);
  expect(aIds).toHaveLength(3);
  expect(aIds.filter((id) => bIds.includes(id))).toEqual([]);
  const paths = a?.querySelectorAll(':scope > path') ?? [];
  expect(paths[0]).toHaveAttribute('fill', `url(#${aIds[0]})`);
  expect(paths[1]).toHaveAttribute('clip-path', `url(#${aIds[2]})`);
  expect(paths[2]).toHaveAttribute('stroke', '#ffffff');
  const muted = container.querySelector('[data-testid="muted"]');
  expect(muted?.querySelector('linearGradient')).toBeNull();
  expect(muted?.querySelector(':scope > path')).toHaveAttribute('fill', 'currentColor');
  release();
});
