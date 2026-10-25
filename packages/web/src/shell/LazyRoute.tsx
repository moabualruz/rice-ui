import { Component, type ComponentType, lazy, type ReactNode, Suspense, useMemo, useState } from 'react';

export type LazyRouteProps<P extends object> = {
  load: () => Promise<{ default: ComponentType<P> }>;
  props: P;
  loading: ReactNode;
  error: (error: Error, retry: () => void) => ReactNode;
};

type BoundaryProps = { children: ReactNode; fallback: LazyRouteProps<object>['error'] };
type BoundaryState = { error?: Error };

class RouteErrorBoundary extends Component<BoundaryProps, BoundaryState> {
  state: BoundaryState = {};

  static getDerivedStateFromError(error: Error): BoundaryState {
    return { error };
  }

  render() {
    if (this.state.error) return this.props.fallback(this.state.error, () => undefined);
    return this.props.children;
  }
}

function LazyRouteContent<P extends object>({ load, props }: Pick<LazyRouteProps<P>, 'load' | 'props'>) {
  const Screen = useMemo(() => lazy(load), [load]);
  return <Screen {...props} />;
}

export function LazyRoute<P extends object>({ load, props, loading, error }: LazyRouteProps<P>) {
  const [attempt, setAttempt] = useState(0);
  return (
    <RouteErrorBoundary key={attempt} fallback={(cause) => error(cause, () => setAttempt((value) => value + 1))}>
      <Suspense fallback={loading}>
        <LazyRouteContent load={load} props={props} />
      </Suspense>
    </RouteErrorBoundary>
  );
}
