// TanStack Form announces every form to a devtools event bus. Under Jest no bus exists, so its client retries the
// connection on a one second interval for five seconds; a suite that finishes sooner leaves that interval running and Jest
// force exits the worker. Answering the connect handshake on the global event target stops the loop at once.
const bus = new EventTarget();
bus.addEventListener('tanstack-connect', () => bus.dispatchEvent(new Event('tanstack-connect-success')));
globalThis.__TANSTACK_EVENT_TARGET__ = bus;
