import { render, screen } from '@testing-library/react';
import { expect, test } from 'vitest';

import { a11yViolations } from '../test/axe';
import { accessibleText } from '../test/text';
import { Attribution } from './Attribution';

const lines = () => screen.getAllByRole('term').map((t) => [accessibleText(t), accessibleText(t.nextElementSibling)]);

test('the accountable owner and the executing delegate are two separate lines', () => {
  render(<Attribution owner={{ name: 'Mo', kind: 'human' }} delegate={{ name: 'build-agent-7', kind: 'agent' }} />);
  expect(lines()).toEqual([
    ['Accountable owner', 'Mo human'],
    ['Executed by', 'build-agent-7 agent'],
  ]);
});

test('a delegate that was not reported is unknown; null means the owner acted directly', () => {
  const { rerender } = render(<Attribution owner={{ name: 'Mo' }} />);
  expect(lines()[1]).toEqual(['Executed by', 'Not reported']);
  rerender(<Attribution owner={{ name: 'Mo' }} delegate={null} />);
  expect(lines()[1]).toEqual(['Executed by', 'The owner acted directly']);
});

test('a missing owner is unknown, not blank', () => {
  render(<Attribution owner={null} delegate={{ name: 'agent' }} />);
  expect(lines()[0]).toEqual(['Accountable owner', 'Not reported']);
});

test('a product replaces the words', () => {
  render(<Attribution owner={{ name: 'Mo' }} labels={{ owner: 'Responsable', delegate: 'Execute par', notReported: 'Non indique' }} />);
  expect(lines()).toEqual([
    ['Responsable', 'Mo'],
    ['Execute par', 'Non indique'],
  ]);
});

test('axe finds no violations', async () => {
  render(<Attribution owner={{ name: 'Mo', kind: 'human' }} delegate={undefined} />);
  expect(await a11yViolations()).toEqual([]);
});
