import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { expect, test, vi } from 'vitest';

import { LazyRoute } from './LazyRoute';

function ExampleRoute() {
  const [count, setCount] = useState(0);
  return (
    <button type="button" onClick={() => setCount((value) => value + 1)}>
      Route count {count}
    </button>
  );
}

function AlternateRoute() {
  return <div>Alternate route</div>;
}

const exampleLoader = async () => ({ default: ExampleRoute });

test('loads route code only when selected and renders an interactive screen', async () => {
  const load = vi.fn(exampleLoader);
  render(<LazyRoute load={load} props={{}} loading={<div role="status">Loading route</div>} error={(error) => <div role="alert">{error.message}</div>} />);
  expect(load).toHaveBeenCalledTimes(1);
  expect(await screen.findByRole('button', { name: 'Route count 0' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Route count 0' }));
  expect(screen.getByRole('button', { name: 'Route count 1' })).toBeInTheDocument();
});

test('shows a retryable error state after route loading fails', async () => {
  const load = vi.fn().mockRejectedValueOnce(new Error('chunk unavailable')).mockImplementation(exampleLoader);
  render(
    <LazyRoute
      load={load}
      props={{}}
      loading={<div role="status">Loading route</div>}
      error={(error, retry) => (
        <div role="alert">
          <span>{error.message}</span>
          <button type="button" onClick={retry}>
            Retry route
          </button>
        </div>
      )}
    />,
  );
  fireEvent.click(await screen.findByRole('button', { name: 'Retry route' }));
  expect(await screen.findByRole('button', { name: 'Route count 0' })).toBeInTheDocument();
  expect(load).toHaveBeenCalledTimes(2);
});

test('clears a failed route error when the selected route changes', async () => {
  const failedLoad = vi.fn().mockRejectedValue(new Error('first route unavailable'));
  const view = render(
    <LazyRoute
      load={failedLoad}
      props={{}}
      loading={<div role="status">Loading route</div>}
      error={(error, retry) => (
        <div role="alert">
          <span>{error.message}</span>
          <button type="button" onClick={retry}>
            Retry route
          </button>
        </div>
      )}
    />,
  );
  expect(await screen.findByRole('alert')).toHaveTextContent('first route unavailable');

  view.rerender(
    <LazyRoute
      load={async () => ({ default: AlternateRoute })}
      props={{}}
      loading={<div role="status">Loading route</div>}
      error={(error) => <div role="alert">{error.message}</div>}
    />,
  );

  expect(await screen.findByText('Alternate route')).toBeInTheDocument();
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});
