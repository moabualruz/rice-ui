type LazyRouteExampleProps = { title?: string; description?: string };

export default function LazyRouteExample({
  title = 'Deferred route loaded',
  description = 'The route module is imported only after the route is selected.',
}: LazyRouteExampleProps) {
  return (
    <main>
      <h2>{title}</h2>
      <p>{description}</p>
    </main>
  );
}
