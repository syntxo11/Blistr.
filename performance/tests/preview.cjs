// Start the gh-pages checkout on http://127.0.0.1:4173/ before running.
// node performance/tests/preview.cjs [--bench] [--no-webgl]
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const software = process.argv.includes('--no-webgl');
async function run() {
  const browser = await chromium.launch({ headless: true, args: ['--enable-unsafe-swiftshader'] });
  try {
    const page = await browser.newPage({
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 3,
      hasTouch: true,
      isMobile: true,
      serviceWorkers: 'block',
      acceptDownloads: true,
    });
    const failures = [];
    page.on('pageerror', (err) => failures.push(err.message));
    page.on('response', (res) => {
      if (res.status() >= 400) failures.push(res.url());
    });
    if (software)
      await page.addInitScript(() => {
        for (const ctor of [window.HTMLCanvasElement, window.OffscreenCanvas].filter(Boolean)) {
          const get = ctor.prototype.getContext;
          ctor.prototype.getContext = function (name, ...args) {
            return name === 'webgl2' ? null : get.call(this, name, ...args);
          };
        }
      });
    const ready = async () => {
      await page.waitForSelector('#info:enabled');
      assert.equal(await page.locator('.pack-pocket').count(), 12);
      assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth));
    };
    await page.goto('http://127.0.0.1:4173/performance/');
    await ready();
    const pill = page.locator('.pack-pocket').first();
    await pill.tap();
    await page.waitForSelector('.pack-pocket.empty');
    const modes = software ? ['A'] : ['B', 'A', 'C'];
    for (const mode of modes) {
      const button = page.locator('[data-mode="' + mode + '"]');
      await button.tap();
      await ready();
      assert.equal(await button.getAttribute('aria-pressed'), 'true');
      assert.equal(await page.locator('.pack-pocket.empty').count(), 1);
      if (mode === 'C') assert.equal(await page.locator('.blister-card canvas').count(), 1);
    }
    await pill.tap();
    await page.waitForSelector('.pack-pocket.empty', { state: 'detached' });
    if (process.argv.includes('--bench')) {
      if (software) await page.tap('#play');
      else {
        await page.tap('#info');
        await page.tap('#all');
      }
      await page.waitForSelector('#results[open] #save:visible', { timeout: 300000 });
      const dl = page.waitForEvent('download');
      await page.tap('#save');
      const result = JSON.parse(
        await require('node:fs/promises').readFile(await (await dl).path(), 'utf8'),
      );
      assert.equal(result.complete, true);
      assert.equal(result.rows.length, software ? 1 : 9);
      for (const row of result.rows) {
        assert.ok(row.elapsedMs >= 4999);
        assert.equal(row.frameMs.length, row.submitMs.length);
        assert.ok(row.fps > 0 && row.opticalFps <= row.fps);
        console.log(row.name, row.mode, row.backend, row.fps, row.p95Ms);
      }
    }
    assert.deepEqual(failures, []);
    console.log('Preview passed');
  } finally {
    await browser.close();
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
