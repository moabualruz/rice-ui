import { expect, test } from '@playwright/test';
import { openStory } from './catalog';

test('production route chunks and data requests stay isolated until the route is selected', async ({ page }) => {
  const routeChunks: string[] = [];
  let dataRequests = 0;
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (/LazyRoute(?:Inventory)?Example/.test(url.pathname)) routeChunks.push(url.pathname);
    if (url.pathname === '/api/lazy-route-data') dataRequests += 1;
  });
  await page.route('**/api/lazy-route-data', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ items: [{ id: 'asset-1', label: 'Deferred asset' }] }) }),
  );

  await openStory(page, 'shell-lazyroute--two-routes');
  await expect(page.getByRole('heading', { name: 'Activity route' })).toBeVisible();
  expect(routeChunks.some((path) => path.includes('LazyRouteExample'))).toBe(true);
  expect(routeChunks.some((path) => path.includes('LazyRouteInventoryExample'))).toBe(false);
  expect(dataRequests).toBe(0);

  await page.getByRole('button', { name: 'Inventory route' }).click();
  await expect(page.getByRole('heading', { name: 'Inventory route' })).toBeVisible();
  await expect(page.getByText('Deferred asset')).toBeVisible();
  await expect.poll(() => dataRequests).toBe(1);
  expect(routeChunks.some((path) => path.includes('LazyRouteInventoryExample'))).toBe(true);
});
