import { test, expect } from '@playwright/test';

test('Today and the skin preview share a single-canvas renderer and preserve tears', async ({ page }) => {
  await page.goto('./');
  const stage = page.locator('#pack-stage');
  const output = stage.locator('[data-renderer="C"] canvas.unified-output');
  const pocket = stage.locator('[data-pill="1"]');
  const tear = pocket.locator('.pocket-pressed');
  await expect(output).toBeVisible();
  await expect(stage.locator('canvas')).toHaveCount(1);
  await pocket.click();
  await expect(pocket).toHaveAttribute('aria-pressed', 'true');
  await expect(tear).toHaveAttribute('data-tear-variant', /^[0-7]$/);
  const variant = await tear.getAttribute('data-tear-variant');
  await page.locator('#edit-pack').click();
  await page.locator('#skins').click();
  const wardrobe = page.locator('#wardrobe');
  await wardrobe.locator('[data-skin="43"]').click();
  const preview = wardrobe.locator('#preview');
  await expect(preview.locator('canvas.unified-output')).toBeVisible();
  await expect(preview.locator('canvas')).toHaveCount(1);
  await expect(preview.locator('.empty')).toHaveCount(1);
  await wardrobe.locator('#wear').click();
  await wardrobe.locator('[role="menuitem"]').first().click();
  await expect(page.locator('#closet')).toBeHidden();
  await expect(output).toBeVisible();
  await expect(tear).toHaveAttribute('data-tear-variant', variant);
  await page.reload();
  await expect(output).toBeVisible();
  await expect(tear).toHaveAttribute('data-tear-variant', variant);
  await pocket.click();
  await expect(page.locator('#pack-remaining')).toContainText('12 left');
  await expect(tear).not.toHaveAttribute('data-tear-variant', variant);
});

test('The tracker retains usable buttons without WebGL 2', async ({ page }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (name, ...args) {
      return name === 'webgl2' ? null : original.call(this, name, ...args);
    };
  });
  await page.goto('./');
  const card = page.locator('#pack-stage [data-renderer="layers"]');
  await expect(card).toBeVisible();
  await expect(card).not.toHaveClass(/exploded-pack/);
  const pocket = card.locator('[data-pill="1"]');
  await pocket.click();
  await expect(pocket).toHaveAttribute('aria-pressed', 'true');
  await pocket.click();
  await expect(pocket).toHaveAttribute('aria-pressed', 'false');
});
