import { render, screen } from '@testing-library/react';
import { expect, test } from 'vitest';

import { a11yViolations } from '../test/axe';
import { ProgressBar } from './ProgressBar';

test('a determinate bar is a named progressbar with its value and value text', () => {
  render(<ProgressBar label="Import" value={40} />);
  const bar = screen.getByRole('progressbar', { name: 'Import' });
  expect(bar).toHaveAttribute('aria-valuenow', '40');
  expect(bar).toHaveAttribute('aria-valuetext', '40%');
  expect(screen.getByText('40%')).toBeInTheDocument();
});

test('a custom range and value label replace the percentage', () => {
  render(<ProgressBar label="Files" value={3} maxValue={8} valueLabel="3 of 8 files" />);
  const bar = screen.getByRole('progressbar', { name: 'Files' });
  expect(bar).toHaveAttribute('aria-valuemax', '8');
  expect(bar).toHaveAttribute('aria-valuetext', '3 of 8 files');
});

test('indeterminate progress, with no value or the flag, leaves out the value', () => {
  render(
    <>
      <ProgressBar label="Loading models" />
      <ProgressBar label="Forced" value={50} isIndeterminate />
    </>,
  );
  for (const name of ['Loading models', 'Forced']) expect(screen.getByRole('progressbar', { name })).not.toHaveAttribute('aria-valuenow');
});

test('a ring keeps its name for assistive technology and can show it; a hidden bar label still names it', () => {
  render(
    <>
      <ProgressBar label="Loading" variant="ring" size="small" />
      <ProgressBar label="Refreshing" variant="ring" showLabel value={20} />
      <ProgressBar label="Quiet" value={10} showLabel={false} formatOptions={{ style: 'percent', maximumFractionDigits: 1 }} />
    </>,
  );
  expect(screen.getByRole('progressbar', { name: 'Loading' })).toBeInTheDocument();
  expect(screen.getByRole('progressbar', { name: 'Refreshing' })).toHaveAttribute('aria-valuenow', '20');
  expect(screen.getByRole('progressbar', { name: 'Quiet' })).toBeInTheDocument();
});

test('axe finds no violations', async () => {
  render(
    <>
      <ProgressBar label="A" value={30} />
      <ProgressBar label="B" />
      <ProgressBar label="C" variant="ring" />
    </>,
  );
  expect(await a11yViolations()).toEqual([]);
});
