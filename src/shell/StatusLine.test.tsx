import { render, screen } from '@testing-library/react';
import { expect, test } from 'vitest';

import { StatusLine } from './StatusLine';

test('the status line reads the mode, the frontier counts, the selection and the keys that work', () => {
  const { rerender } = render(<StatusLine mode="NORMAL" ready={7} blocked={2} selected="gh:acme/app:issues/42" />);
  const bar = screen.getByRole('status', { name: 'Status line' });
  expect(bar).toHaveTextContent('NORMALfrontier 7 ready · 2 blocked · sel #42');
  expect(bar).toHaveTextContent('↑↓move↵openggrab');
  expect(bar).toHaveTextContent('/searchescclose');
  rerender(<StatusLine mode="SEARCH" />);
  expect(bar).toHaveTextContent('SEARCHfrontier - ready · - blocked');
  expect(bar).not.toHaveTextContent('sel');
});
