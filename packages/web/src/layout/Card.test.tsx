import { render, screen } from '@testing-library/react';
import { expect, test } from 'vitest';

import { a11yViolations } from '../test/axe';
import { Card } from './Card';

test('a titled card is a region named by its heading, with description, actions, body and footer', () => {
  render(
    <Card title="Spend" level={2} description="This month" actions={<button type="button">Raise</button>} footer="Updated now">
      412.80
    </Card>,
  );
  const region = screen.getByRole('region', { name: 'Spend' });
  expect(screen.getByRole('heading', { level: 2, name: 'Spend' })).toBeInTheDocument();
  expect(region).toHaveTextContent('This month');
  expect(region).toHaveTextContent('412.80');
  expect(region).toHaveTextContent('Updated now');
  expect(screen.getByRole('button', { name: 'Raise' })).toBeInTheDocument();
});

test('an untitled card is plain layout; the default heading level is 3', () => {
  const { container, rerender } = render(<Card>Plain</Card>);
  expect(screen.queryByRole('region')).toBeNull();
  expect(container).toHaveTextContent('Plain');
  rerender(<Card title="T" dense />);
  expect(screen.getByRole('heading', { level: 3, name: 'T' })).toBeInTheDocument();
  rerender(<Card description="Only a description" />);
  expect(screen.getByText('Only a description')).toBeInTheDocument();
});

test('axe finds no violations', async () => {
  render(
    <>
      <Card title="A" description="d" footer="f">
        x
      </Card>
      <Card>y</Card>
    </>,
  );
  expect(await a11yViolations()).toEqual([]);
});
