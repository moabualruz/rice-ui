import { render, screen } from '@testing-library/react';
import { expect, test } from 'vitest';

import { a11yViolations } from '../test/axe';
import { Notice } from './Notice';

test('danger is an alert, other tones are a status, and live=false is plain content', () => {
  const { rerender } = render(
    <Notice title="Sync failed" tone="danger">
      Retry in a minute.
    </Notice>,
  );
  expect(screen.getByRole('alert')).toHaveTextContent('Sync failed');
  expect(screen.getByRole('alert')).toHaveTextContent('Retry in a minute.');
  rerender(<Notice title="Synced" tone="success" />);
  expect(screen.getByRole('status')).toHaveTextContent('Synced');
  rerender(<Notice title="Heads up" tone="warn" live={false} />);
  expect(screen.queryByRole('status')).toBeNull();
  expect(screen.queryByRole('alert')).toBeNull();
  expect(screen.getByText('Heads up')).toBeInTheDocument();
});

test('the tone glyph is decorative and axe finds no violations with actions', async () => {
  render(
    <Notice title="Partial results" tone="info" actions={<button type="button">Show coverage</button>}>
      Two of five sources answered.
    </Notice>,
  );
  expect(document.querySelector('[data-glyph="half circle"]')).toHaveAttribute('aria-hidden', 'true');
  expect(await a11yViolations()).toEqual([]);
});
