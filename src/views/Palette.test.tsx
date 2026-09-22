import { render, screen, fireEvent } from '@testing-library/react';
import { expect, test, vi } from 'vitest';

import { Palette } from './Palette';

test('renders nothing when closed', () => {
  const { container } = render(<Palette open={false} onOpenChange={() => {}} commands={[]} />);
  expect(container.firstChild).toBeNull();
});

test('lists commands and runs the selected one, then closes', () => {
  const run = vi.fn();
  const onOpenChange = vi.fn();
  render(
    <Palette
      open
      onOpenChange={onOpenChange}
      commands={[{ id: 'frontier', label: 'Go to Frontier', run }]}
    />,
  );

  const item = screen.getByText('Go to Frontier');
  fireEvent.click(item);

  expect(run).toHaveBeenCalledOnce();
  expect(onOpenChange).toHaveBeenCalledWith(false);
});

test('filters commands by typed query', () => {
  render(
    <Palette
      open
      onOpenChange={() => {}}
      commands={[
        { id: 'frontier', label: 'Go to Frontier', run: () => {} },
        { id: 'config', label: 'Go to Config', run: () => {} },
      ]}
    />,
  );

  fireEvent.change(screen.getByPlaceholderText(/Jump to a screen/i), { target: { value: 'Config' } });

  expect(screen.getByText('Go to Config')).toBeInTheDocument();
  expect(screen.queryByText('Go to Frontier')).not.toBeInTheDocument();
});
