import { render, screen, within } from '@testing-library/react';
import { expect, test } from 'vitest';

import pkg from '../../package.json' with { type: 'json' };
import manifest from '../manifest/components.json';
import { PlatformAvailability } from './PlatformAvailability';

test('the table has a row per manifest entry with the availability of every platform as words', () => {
  render(<PlatformAvailability />);
  const table = screen.getByRole('table');
  expect(within(table).getAllByRole('row')).toHaveLength(manifest.components.length + 1);
  const row = screen.getByRole('rowheader', { name: /^Dialog web/ }).closest('tr') as HTMLElement;
  expect(within(row).getAllByText(/available|fallback|unavailable/).length).toBeGreaterThanOrEqual(3);
  expect(within(row).getByText('use Dialog')).toBeInTheDocument();
  expect(within(row).getByText(`react-aria-components ${pkg.dependencies['react-aria-components']} (Apache-2.0)`, { exact: false })).toBeInTheDocument();
});

test('a status is a word and a glyph, never color alone; the glyph is hidden from assistive tech', () => {
  const { container } = render(<PlatformAvailability entries={[manifest.components[0]] as never} />);
  expect(container.querySelectorAll('[aria-hidden="true"]').length).toBeGreaterThan(0);
  expect(screen.getAllByText(/^(available|fallback|unavailable)$/).length).toBeGreaterThanOrEqual(3);
});

test('an entry without a base library says none and an unexposed role says so', () => {
  render(<PlatformAvailability entries={manifest.components.filter((c) => c.name === 'useMedia') as never} />);
  expect(screen.getAllByText('none')).toHaveLength(2); // the base library cell and the screen reader cell
  expect(screen.getByText('not exposed')).toBeInTheDocument();
});
