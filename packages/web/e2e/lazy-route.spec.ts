import { expect, test } from '@playwright/test';
import { openStory } from './catalog';

test('production route chunks keep their data isolated until the route is selected', async ({ page }) => {
  const routeChunks: string[] = [];
  let dataRequests = 0;
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (/LazyRoute(?:Inventory)?Example/.test(url.pathname)) routeChunks.push(url.pathname);
    if (url.pathname === '/api/lazy-route-data') dataRequests += 1;
  });

  await openStory(page, 'shell-lazyroute--two-routes');
  await expect(page.getByRole('heading', { name: 'Activity route' })).toBeVisible();
  expect(routeChunks.some((path) => path.includes('LazyRouteExample'))).toBe(true);
  expect(routeChunks.some((path) => path.includes('LazyRouteInventoryExample'))).toBe(false);
  expect(dataRequests).toBe(0);

  await page.getByRole('button', { name: 'Inventory route' }).click();
  await expect(page.getByRole('heading', { name: 'Inventory route' })).toBeVisible();
  await expect(page.getByText('Deferred asset')).toBeVisible();
  expect(routeChunks.some((path) => path.includes('LazyRouteInventoryExample'))).toBe(true);
  expect(dataRequests).toBe(0);
});
