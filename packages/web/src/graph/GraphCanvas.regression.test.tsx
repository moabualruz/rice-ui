import { fireEvent, render, screen } from '@testing-library/react';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { GraphCanvas } from './GraphCanvas';

const nodes = [
  { id: 'a', label: 'A' },
  { id: 'b', label: 'B' },
  { id: 'c', label: 'C' },
];
const edges = [
  { from: 'a', to: 'b', label: 'AB' },
  { from: 'a', to: 'c', label: 'AC' },
];
const replacement = [{ id: 'replacement', label: 'Replacement' }];
const frame = () => screen.getByRole('group', { name: 'Functional graph' });
const key = (value: string) => fireEvent.keyDown(frame(), { key: value });

beforeAll(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  vi.stubGlobal(
    'DOMMatrixReadOnly',
    class {
      m22 = 1;
    },
  );
  vi.stubGlobal('CSS', { escape: (value: string) => value });
});
afterAll(() => vi.unstubAllGlobals());

test('GraphCanvas current-model actions never select a removed active node', () => {
  const onSelect = vi.fn();
  const view = render(<GraphCanvas label="Functional graph" nodes={nodes} edges={edges} onSelect={onSelect} />);
  view.rerender(<GraphCanvas label="Functional graph" nodes={replacement} edges={[]} onSelect={onSelect} />);
  key('Enter');
  expect(onSelect).toHaveBeenCalledExactlyOnceWith('replacement');
});

test('GraphCanvas current-model navigation recovers when the active connection disappears', () => {
  const onSelect = vi.fn();
  const view = render(<GraphCanvas label="Functional graph" nodes={nodes} edges={edges} onSelect={onSelect} />);
  key('ArrowRight');
  view.rerender(<GraphCanvas label="Functional graph" nodes={replacement} edges={[]} onSelect={onSelect} />);
  key('ArrowRight');
  key('Enter');
  expect(onSelect).toHaveBeenCalledExactlyOnceWith('replacement');
});

test('GraphCanvas current-model connection identity survives reordered replacement objects', () => {
  const onSelect = vi.fn();
  const view = render(<GraphCanvas label="Functional graph" nodes={nodes} edges={edges} onSelect={onSelect} />);
  key('ArrowRight');
  key('ArrowDown');
  view.rerender(<GraphCanvas label="Functional graph" nodes={nodes.map((node) => ({ ...node }))} edges={[{ ...edges[1] }, { ...edges[0] }]} onSelect={onSelect} />);
  key('ArrowRight');
  key('Enter');
  expect(onSelect).toHaveBeenCalledExactlyOnceWith('c');
});

test('GraphCanvas current-model selection reconciles across an empty graph replacement', () => {
  const onSelect = vi.fn();
  const view = render(<GraphCanvas label="Functional graph" nodes={nodes} edges={edges} onSelect={onSelect} />);
  view.rerender(<GraphCanvas label="Functional graph" nodes={[]} edges={[]} onSelect={onSelect} />);
  expect(onSelect).not.toHaveBeenCalled();
  view.rerender(<GraphCanvas label="Functional graph" nodes={replacement} edges={[]} onSelect={onSelect} />);
  key('Enter');
  expect(onSelect).toHaveBeenCalledExactlyOnceWith('replacement');
});

test('GraphCanvas parallel identical connections each take their own turn in the sibling order', () => {
  const parallel = [
    { from: 'a', to: 'b', label: 'AB' },
    { from: 'a', to: 'b', label: 'AB' },
    { from: 'a', to: 'b', label: 'AB' },
  ];
  render(<GraphCanvas label="Functional graph" nodes={nodes} edges={parallel} labels={{ none: 'NONE', edge: () => 'EDGE' }} />);
  key('ArrowRight');
  expect(screen.getByText('EDGE')).toBeTruthy();
  for (const step of ['ArrowDown', 'ArrowDown']) {
    key(step);
    expect(screen.queryByText('NONE'), `${step} reaches the next parallel connection`).toBeNull();
  }
  key('ArrowDown');
  expect(screen.getByText('NONE')).toBeTruthy();
  for (const step of ['ArrowUp', 'ArrowUp']) {
    key(step);
    expect(screen.queryByText('NONE'), `${step} reaches the previous parallel connection`).toBeNull();
  }
  key('ArrowUp');
  expect(screen.getByText('NONE')).toBeTruthy();
});
