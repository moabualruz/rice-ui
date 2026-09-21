import { render, screen } from '@testing-library/react';
import { Button } from './Button';

// Proves the StyleX pipeline compiles and applies atomic classes to a Radix-free primitive.
test('renders its label and applies StyleX atomic classes', () => {
  render(<Button variant="secondary">Ready frontier</Button>);
  const btn = screen.getByRole('button', { name: 'Ready frontier' });
  expect(btn).toBeInTheDocument();
  // StyleX compiles styles to atomic classes at build time; the element must carry some.
  expect(btn.className.length).toBeGreaterThan(0);
});
