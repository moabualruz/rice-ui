export default function LazyRouteExample() {
  // convention-ok: synthetic Storybook route fixture text.
  return (
    <main>
      <h2>Deferred route loaded</h2>
      <p>The route module is imported only after the route is selected.</p>
    </main>
  );
}
