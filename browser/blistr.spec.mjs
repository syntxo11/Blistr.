import { test, expect } from '@playwright/test';
const errors = new WeakMap();
test.beforeEach(({ page }) => {
  const problems = [];
  errors.set(page, problems);
  page.on('pageerror', (err) => problems.push(err.message));
  page.on('response', (r) => {
    if (r.status() >= 400) problems.push(r.status() + ' ' + r.url());
  });
});
test.afterEach(({ page }) => expect(errors.get(page)).toEqual([]));
for (const width of [320, 390, 430]) {
  test('Tabs and schedule at ' + width + 'px', async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('./');
    await expect(page.locator('#pack-stage .blister-card')).toBeVisible();
    for (const name of ['reminders', 'calendar', 'home']) {
      await page.locator('.nav-item[data-tab="' + name + '"]').click();
      await expect(page.locator('#screen-' + name)).toBeVisible();
      expect(
        await page.locator('.nav-item svg').evaluateAll((nodes) =>
          nodes.map((el) => {
            const b = el.getBoundingClientRect();
            return [b.width, b.height];
          }),
        ),
      ).toEqual([
        [24, 24],
        [24, 24],
        [24, 24],
      ]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    }
    await expect(page.locator('#home-plan')).toContainText('0 of 2 taken');
  });
}
test('A confirmation and its reversal survive reloads', async ({ page }) => {
  await page.goto('./');
  const pocket = page.locator('#pack-stage [data-pill="0"]');
  await pocket.click();
  await expect(page.locator('#pack-remaining')).toContainText('11 left');
  await page.waitForTimeout(500);
  await page.reload();
  await expect(pocket).toHaveClass(/empty/);
  await pocket.click();
  await expect(page.locator('#pack-remaining')).toContainText('12 left');
  await page.waitForTimeout(500);
  await page.reload();
  await expect(pocket).not.toHaveClass(/empty/);
});
test('Favorite a skin and inspect pack instructions', async ({ page }) => {
  await page.goto('./');
  await page.locator('#edit-pack').click();
  await page.locator('#skins').click();
  const closet = page.locator('#wardrobe');
  const favorite = closet.locator('button.heart').first();
  await favorite.click();
  await expect(favorite).toHaveAttribute('aria-pressed', 'true');
  await closet.locator('#shelf').click();
  await closet.locator('#pack-info').click();
  await expect(closet.locator('#pack-rules')).toBeVisible();
  await closet.locator('#rules-close').click();
  await expect(closet.locator('#pack-rules')).toBeHidden();
});
test('The viewer changes art and optics without touching the profile', async ({ page }) => {
  await page.goto('./inside.html');
  await expect(page.locator('#mode')).not.toHaveText('Loading…');
  await page.locator('button[data-id="34"]').click();
  await expect(page.locator('#stage .blister-card')).toBeVisible();
  const metal = page.locator('[value="metal"]');
  await page.locator('[value="art"]').uncheck();
  await expect(metal).toBeDisabled();
  await page.locator('[value="dome"]').uncheck();
  await expect(page.locator('.no-dome')).toHaveCount(1);
  await page.locator('#angle').press('End');
  await expect(page.locator('#degrees')).toHaveText('26°');
  await page.locator('#reset').click();
  await expect(metal).toBeEnabled();
  expect(await page.evaluate(() => localStorage.length)).toBe(0);
});
test('Both Studio editors load under the project prefix', async ({ page }) => {
  await page.goto('./studio/#blister');
  await expect(page.locator('.blister-card').first()).toBeVisible();
  await page.goto('./studio/packs.html');
  await expect(page.frameLocator('iframe').first().locator('#rack')).toBeAttached();
});

test('The project-scoped service worker can reopen a cached demo offline', async ({ page, context }) => {
  await page.goto('./');
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller)
      await new Promise((resolve) =>
        navigator.serviceWorker.addEventListener('controllerchange', resolve, { once: true }),
      );
  });
  await expect.poll(() => page.evaluate(async () => Boolean(await caches.match('./app.js')))).toBe(true);
  await context.setOffline(true);
  try {
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.locator('#medicine-strip')).toContainText('Tablets');
    await page.locator('.nav-item[data-tab="calendar"]').click();
    await expect(page.locator('#screen-calendar')).toBeVisible();
  } finally {
    await context.setOffline(false);
  }
});
