import { Component, lazy, Suspense, useMemo, useState, type ComponentType, type ReactNode } from 'react';

export type LazyRouteProps<P extends object> = {
  load: () => Promise<{ default: ComponentType<P> }>;
  props: P;
  loading?: ReactNode;
  error?: (error: Error, retry: () => void) => ReactNode;
};

type BoundaryProps = { children: ReactNode; fallback?: LazyRouteProps<object>['error'] };
type BoundaryState = { error?: Error };

class RouteErrorBoundary extends Component<BoundaryProps, BoundaryState> {
  state: BoundaryState = {};

  static getDerivedStateFromError(error: Error): BoundaryState {
    return { error };
  }

  render() {
    if (this.state.error) return this.props.fallback?.(this.state.error, () => undefined) ?? <div role="alert">This page could not be loaded.</div>;
    return this.props.children;
  }
}

export function LazyRoute<P extends object>({ load, props, loading = <div role="status">Loading page</div>, error }: LazyRouteProps<P>) {
  const [attempt, setAttempt] = useState(0);
  const Screen = useMemo(() => lazy(load), [load, attempt]);
  return (
    <RouteErrorBoundary key={attempt} fallback={(cause) => error?.(cause, () => setAttempt((value) => value + 1))}>
      <Suspense fallback={loading}>
        <Screen {...props} />
      </Suspense>
    </RouteErrorBoundary>
  );
}
