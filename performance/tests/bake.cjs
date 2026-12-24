// From the gh-pages checkout, start a local static server on port 4173 first.
const { chromium } = require('playwright'),
  sharp = require('sharp');
const path = require('node:path');
process.chdir(path.join(__dirname, '..', '..'));
(async () => {
  const url = 'http://127.0.0.1:4173/';
  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.CHROMIUM_PATH,
    args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'],
  });
  try {
    const page = await browser.newPage({
      viewport: { width: 512, height: 512 },
      deviceScaleFactor: 3,
      reducedMotion: 'reduce',
    });
    await page.goto(url + 'icon.svg');
    await page.route('**/bake.html', (route) =>
      route.fulfill({
        contentType: 'text/html',
        body: `<!doctype html><link rel="stylesheet" href="vendor/focus-blister.css"><link rel="stylesheet" href="skin.css"><script src="focus-pack.js"></script><style>*{box-sizing:border-box;animation:none!important;transition:none!important} body{margin:0}button{background:none;border:none} .atlas{display:grid;grid-template-columns:repeat(4,108px);grid-template-rows:repeat(4,108px);width:432px;height:432px;--pocket-unit:94px}.atlas .pack-pocket{grid-area:auto}.atlas .foil-tear{fill:none} </style><div class="atlas studio-pack studio-rendered has-pocket-optics"></div>`,
      }),
    );
    await page.goto(url + 'bake.html');
    for (const id of [23, 20, 43]) {
      await page.evaluate(async (id) => {
        const { BlisterScene } = await import('./engine/blister.js'),
          { sanitizeStyle, visibleStyle, PRESETS } = await import('./engine/materials.js');
        const med = {
          id: 'perf',
          packNumber: 1,
          shape: 'round',
          color: 'ivory',
          foil: 'holo',
          count: 12,
          layout: 3,
          taken: {},
          foilTears: {},
          demo: true,
        };
        const obj = visibleStyle(sanitizeStyle(PRESETS[id])).object;
        const sample = Object.assign(Object.create(BlisterScene.prototype), {
          med,
          card: document.querySelector('.atlas'),
        });
        const pocket = () => {
          const div = document.createElement('div');
          div.innerHTML = BlistrPack.packHTML(med);
          return div;
        };
        const a = sample.card;
        a.replaceChildren(pocket().querySelector('button'));
        for (let i = 0; i < 12; i++) {
          med.taken[i] = '2026-01-01';
          med.foilTears[i] = i % 8;
        }
        const tear = pocket();
        a.append(...tear.querySelectorAll('button'), tear.querySelector('.foil-material-defs'));
        sample.applyObject(obj);
      }, id);
      const png = await page.screenshot({
        clip: { x: 0, y: 0, width: 432, height: 432 },
        omitBackground: true,
      });
      await sharp(png)
        .resize(1024, 1024)
        .webp({ lossless: true, effort: 5 })
        .toFile('performance/plates/' + id + '.webp');

      // Keep exactly the same static tiles. Isolate the moving pieces for the
      // transition shader, with the original CSS, tear masks and tint intact.
      await page.evaluate(() => {
        const grid = document.querySelector('.atlas');
        const [solid, ...used] = grid.querySelectorAll('button');
        const separate = (button, part) => {
          for (const node of [...button.children]) if (!node.classList.contains(part)) node.remove();
          const item = button.firstElementChild;
          if (!item) throw Error('Missing pocket layer ' + part);
          item.style.transform = 'none';
          item.style.opacity = '1';
          return button;
        };
        // 0 is the well, 1..12 are the torn foils, 13 the pill and 14 the film.
        grid.append(
          separate(solid.cloneNode(true), 'pocket-pill'),
          separate(solid.cloneNode(true), 'pocket-film'),
        );
        separate(solid, 'pocket-well');
        for (const button of used) separate(button, 'pocket-pressed');
      });
      const parts = await page.screenshot({
        clip: { x: 0, y: 0, width: 432, height: 432 },
        omitBackground: true,
      });
      await sharp(parts)
        .resize(1024, 1024)
        .webp({ lossless: true, effort: 5 })
        .toFile('performance/plates/parts-' + id + '.webp');
    }
    for (const name of ['ginkgo', 'hinode']) {
      const src = 'assets/art/' + name + '-front.webp';
      const blurred = await sharp(src).resize(400, 560).extractChannel(3).blur(3.4).png().toBuffer();
      await sharp(blurred)
        .webp({ lossless: true })
        .toFile('performance/plates/' + name + '-cast.webp');
    }
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
