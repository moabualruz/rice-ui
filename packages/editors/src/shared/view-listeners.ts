// A render can be discarded. Only a subscribed view owns an editor listener.
export function viewListeners(connect: (follow: () => void) => () => void, follow: () => void) {
  const listeners = new Set<() => void>();
  let stop: (() => void) | undefined;
  function disconnect() {
    stop?.();
    stop = undefined;
    listeners.clear();
  }
  return {
    subscribe(listener: () => void) {
      listeners.add(listener);
      if (!stop) {
        stop = connect(follow);
        follow();
      }
      return () => {
        listeners.delete(listener);
        if (!listeners.size) disconnect();
      };
    },
    notify() {
      for (const listener of listeners) listener();
    },
    disconnect,
  };
}
