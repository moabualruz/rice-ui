import { expect, test } from '@playwright/test';
import { afterStory, openStory } from './catalog';

// Keyboard and reading specs for the graph canvas, the explain tree and the impact preview in a real Chromium (ticket
// rice-ui-v1/22): the canvas is one tab stop and its arrow keys walk node, connection, node; the tree is the platform tree; the
// confirm gate stays closed until every condition holds.
test.use({ viewport: { width: 1280, height: 900 } });

const key = (page: import('@playwright/test').Page) => page.evaluate(() => document.activeElement?.getAttribute('aria-label') ?? '');

test('GraphCanvas: one tab stop; arrows walk node to connection to node, siblings with up and down, Home and End jump', async ({ page }) => {
  await openStory(page, 'graph-graphcanvas--default');
  const next = await afterStory(page);
  const frame = page.getByRole('group', { name: 'Release frontier graph' });
  await expect(frame.locator('[data-rice-key][tabindex="0"]')).toHaveCount(1);
  await expect(frame.getByRole('group', { name: /^Plan the release, task, done\./ })).toBeVisible();
  await page.getByRole('button', { name: 'Reset view' }).focus();
  await page.keyboard.press('Tab');
  await expect(page.locator(':focus')).toHaveAttribute('aria-label', /^Plan the release, task, done\. 2 outgoing, 0 incoming\./);
  await page.keyboard.press('ArrowRight');
  await expect.poll(() => key(page)).toBe('Plan the release blocks Build the packages');
  await page.keyboard.press('ArrowDown');
  await expect.poll(() => key(page)).toBe('Plan the release blocks Run the tests');
  await page.keyboard.press('ArrowRight');
  await expect.poll(() => key(page)).toMatch(/^Run the tests, task, running/);
  await expect(page.getByRole('status')).toContainText('Run the tests, task, running');
  await page.keyboard.press('ArrowUp');
  await expect.poll(() => key(page)).toMatch(/^Build the packages, task, blocked/);
  await page.keyboard.press('ArrowLeft');
  await expect.poll(() => key(page)).toBe('Plan the release blocks Build the packages');
  await page.keyboard.press('ArrowLeft');
  await expect.poll(() => key(page)).toMatch(/^Plan the release/);
  await page.keyboard.press('End');
  await expect.poll(() => key(page)).toMatch(/^Publish/);
  await page.keyboard.press('Home');
  await expect.poll(() => key(page)).toMatch(/^Plan the release/);
  await expect(frame.locator('[data-rice-key][tabindex="0"]')).toHaveCount(1);
  // Tab leaves the canvas to the next control: one stop.
  await expect(page.locator(':focus')).toHaveAttribute('aria-label', /^Plan the release/);
  await page.keyboard.press('Tab');
  await expect(next).toBeFocused();
  expect(await frame.evaluate((el) => el.contains(document.activeElement))).toBe(false);
});

async function holdAnimationFrames(page: import('@playwright/test').Page) {
  await page.evaluate(() => {
    let nextId = 1;
    const callbacks = new Map<number, FrameRequestCallback>();
    window.requestAnimationFrame = (callback) => {
      const id = nextId++;
      callbacks.set(id, callback);
      return id;
    };
    window.cancelAnimationFrame = (id) => {
      callbacks.delete(id);
    };
    Object.assign(window, {
      flushGraphFrames: () => {
        const pending = [...callbacks.values()];
        callbacks.clear();
        for (const callback of pending) callback(performance.now());
      },
      pendingGraphFrames: () => callbacks.size,
    });
  });
}

async function flushAnimationFrames(page: import('@playwright/test').Page) {
  await page.evaluate(() => (window as unknown as { flushGraphFrames: () => void }).flushGraphFrames());
}

for (const reverse of [false, true]) {
  test(`GraphCanvas: pending focus recovery cannot undo ${reverse ? 'Shift+Tab' : 'Tab'} leaving the canvas`, async ({ page }) => {
    await openStory(page, 'graph-graphcanvas--default');
    const next = await afterStory(page);
    const frame = page.getByRole('group', { name: 'Release frontier graph' });
    await frame.getByRole('group', { name: /^Plan the release,/ }).focus();
    await holdAnimationFrames(page);
    await page.keyboard.press('End');
    await expect.poll(() => key(page)).toMatch(/^Publish/);
    await page.keyboard.press('Home');
    await expect.poll(() => key(page)).toMatch(/^Plan the release/);
    expect(await page.evaluate(() => (window as unknown as { pendingGraphFrames: () => number }).pendingGraphFrames())).toBeGreaterThan(0);
    await page.keyboard.press(reverse ? 'Shift+Tab' : 'Tab');
    if (!reverse) await expect(next).toBeFocused();
    await expect.poll(() => frame.evaluate((el) => el.contains(document.activeElement))).toBe(false);
    await flushAnimationFrames(page);
    await flushAnimationFrames(page);
    expect(await frame.evaluate((el) => el.contains(document.activeElement))).toBe(false);
  });
}

test('GraphCanvas: pending recovery restores the focused node after its DOM element is replaced', async ({ page }) => {
  await openStory(page, 'graph-graphcanvas--default');
  const frame = page.getByRole('group', { name: 'Release frontier graph' });
  await frame.getByRole('group', { name: /^Plan the release,/ }).focus();
  await holdAnimationFrames(page);
  await page.keyboard.press('End');
  await expect.poll(() => key(page)).toMatch(/^Publish/);
  await frame.locator('[data-rice-key][tabindex="0"]').evaluate((el) => el.replaceWith(el.cloneNode(true)));
  expect(await page.evaluate(() => document.activeElement === document.body)).toBe(true);
  await flushAnimationFrames(page);
  await expect.poll(() => key(page)).toMatch(/^Publish/);
});

test('GraphCanvas: the focused node stays in view as the keys move, and Reset view fits the graph', async ({ page }) => {
  await openStory(page, 'graph-graphcanvas--dense');
  const frame = page.getByRole('group', { name: 'Release frontier graph' });
  await frame.getByRole('group', { name: /^Task 0,/ }).focus();
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press('ArrowRight');
    await page.waitForFunction(
      () => document.activeElement?.closest('[role="group"][aria-label="Release frontier graph"]') !== null && document.activeElement?.hasAttribute('data-rice-key'),
    );
  }
  const box = await frame.boundingBox();
  const focused = await page.locator(':focus').boundingBox();
  expect(box && focused && focused.x >= box.x - 1 && focused.x + focused.width <= box.x + box.width + 1).toBe(true);
  await page.getByRole('button', { name: 'Zoom in' }).click();
  await page.getByRole('button', { name: 'Reset view' }).click();
  await expect(frame.locator('.react-flow__node').first()).toBeVisible();
});

test('GraphCanvas: hostile labels are text with visible markers and nothing runs', async ({ page }) => {
  const dialogs: string[] = [];
  page.on('dialog', (d) => {
    dialogs.push(d.message());
    void d.dismiss();
  });
  await openStory(page, 'graph-graphcanvas--adversarial');
  const frame = page.getByRole('group', { name: 'Release frontier graph' });
  await expect(frame.locator('img, script')).toHaveCount(0);
  await expect(frame.getByRole('group', { name: /^<img src=x onerror=alert\(1\)> <U\+202E>gnp\.exe, <script>alert\(1\)<\/script>/ })).toBeAttached();
  expect(dialogs).toEqual([]);
});

test('GraphOutline: every node is listed, a shared node is marked, and a selectable outline reports a choice', async ({ page }) => {
  await openStory(page, 'graph-graphoutline--selectable');
  const outline = page.getByRole('region', { name: 'Release frontier graph, text form' });
  await expect(outline).toContainText('5 nodes, 5 connections');
  await expect(outline.getByText('already listed above')).toHaveCount(2);
  await outline.getByRole('button', { name: 'Build the packages' }).first().click();
  await expect(outline.locator('[aria-current="location"]')).toContainText('Build the packages');
});

test('ExplainTree: the platform tree keys, and every node says its four facts', async ({ page }) => {
  await openStory(page, 'graph-explaintree--default');
  const tree = page.getByRole('treegrid', { name: 'Why listen.address is 127.0.0.1:8080' });
  const rows = tree.getByRole('row');
  await expect(rows).toHaveCount(5);
  await expect(rows.first()).toHaveAttribute('aria-label', 'listen.address is 127.0.0.1:8080, won, Source: environment RICE_LISTEN, Revision 41, Permission epoch 7, 3 causes');
  await expect(tree.getByText('Source: unknown').first()).toBeVisible();
  await rows.first().focus();
  await page.keyboard.press('ArrowLeft');
  await expect(rows).toHaveCount(1);
  await page.keyboard.press('ArrowRight');
  await expect(rows).toHaveCount(5);
  await page.keyboard.press('ArrowDown');
  await expect(page.locator(':focus')).toHaveAttribute('aria-label', /^repository config, overridden/);
});

test('ImpactPreview: unknown is not zero; the gate stays closed until the acknowledgement and the exact phrase', async ({ page }) => {
  await openStory(page, 'graph-impactpreview--typed-phrase');
  await expect(page.getByText('Unknown', { exact: true })).toBeVisible();
  const confirm = page.getByRole('button', { name: 'Delete the source' });
  await expect(confirm).toBeDisabled();
  await page.getByText('I understand what this changes').click();
  await expect(confirm).toBeDisabled();
  await page.getByRole('textbox', { name: 'Type DELETE to confirm' }).fill('DELETE');
  await expect(confirm).toBeEnabled();
});

test('ImpactPreview: a blocker closes every part of the gate and says why', async ({ page }) => {
  await openStory(page, 'graph-impactpreview--blocked');
  await expect(page.getByText('Release 0.3.0 is running')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Delete the source' })).toBeDisabled();
  await expect(page.getByRole('checkbox', { name: 'I understand what this changes' })).toBeDisabled();
  await expect(page.getByText('Resolve the blockers to continue.')).toBeVisible();
});
