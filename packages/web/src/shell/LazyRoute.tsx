import { Component, type ComponentType, type LazyExoticComponent, lazy, type ReactNode, Suspense, useMemo, useState } from 'react';

export type LazyRouteProps<P extends object> = {
  load: () => Promise<{ default: ComponentType<P> }>;
  props: P;
  loading: ReactNode;
  error: (error: Error, retry: () => void) => ReactNode;
};

type BoundaryProps = { children: ReactNode; fallback: LazyRouteProps<object>['error']; routeIdentity: object };
type BoundaryState = { error?: Error; routeIdentity?: object };
type RouteCache = WeakMap<object, LazyExoticComponent<ComponentType<unknown>>>;

const routeCache = new WeakMap<object, RouteCache>();

function lazyRoute<P extends object>(load: LazyRouteProps<P>['load'], attempt: object) {
  let attempts = routeCache.get(load);
  if (!attempts) {
    attempts = new WeakMap();
    routeCache.set(load, attempts);
  }
  let Screen = attempts.get(attempt);
  if (!Screen) {
    Screen = lazy(load) as LazyExoticComponent<ComponentType<unknown>>;
    attempts.set(attempt, Screen);
  }
  return Screen as LazyExoticComponent<ComponentType<P>>;
}

class RouteErrorBoundary extends Component<BoundaryProps, BoundaryState> {
  state: BoundaryState = {};

  static getDerivedStateFromProps(props: BoundaryProps, state: BoundaryState): BoundaryState | null {
    return props.routeIdentity === state.routeIdentity ? null : { error: undefined, routeIdentity: props.routeIdentity };
  }

  static getDerivedStateFromError(error: Error): BoundaryState {
    return { error };
  }

  render() {
    if (this.state.error) return this.props.fallback(this.state.error, () => undefined);
    return this.props.children;
  }
}

function LazyRouteContent<P extends object>({ load, props, attempt }: Pick<LazyRouteProps<P>, 'load' | 'props'> & { attempt: object }) {
  const Screen = useMemo(() => lazyRoute(load, attempt), [load, attempt]);
  return <Screen {...props} />;
}

export function LazyRoute<P extends object>({ load, props, loading, error }: LazyRouteProps<P>) {
  const [attempt, setAttempt] = useState(0);
  const [loadAttempt, setLoadAttempt] = useState<object>(() => ({}));
  const retry = () => {
    setAttempt((value) => value + 1);
    setLoadAttempt({});
  };
  return (
    <RouteErrorBoundary key={attempt} routeIdentity={load} fallback={(cause) => error(cause, retry)}>
      <Suspense fallback={loading}>
        <LazyRouteContent load={load} props={props} attempt={loadAttempt} />
      </Suspense>
    </RouteErrorBoundary>
  );
}
