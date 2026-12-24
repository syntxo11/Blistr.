// Optional offline asset build. Run with Node 24, Playwright Chromium and Sharp.
// Only the original CSS, SVG geometry and print alpha are used as source art.
import { readFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const sharp = require('sharp');
const src = process.argv[2] || 'src';
const out = join(src, 'assets/optics');
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
try {
  const page = await browser.newPage({ viewport: { width: 324, height: 216 }, deviceScaleFactor: 3 });
  await page.setContent(
    '<!doctype html><meta charset=utf-8><div class="atlas studio-pack studio-rendered has-pocket-optics"></div>',
  );
  for (const file of ['vendor/focus-blister.css', 'skin.css'])
    await page.addStyleTag({ content: await readFile(join(src, file), 'utf8') });
  await page.addStyleTag({
    content: `
    *{box-sizing:border-box;animation:none!important;transition:none!important}
    body{margin:0}button{background:none;border:none}
    .atlas{display:grid;grid-template-columns:repeat(3,108px);grid-template-rows:repeat(2,108px);
      width:324px;height:216px;--pocket-unit:94px;--pocket-long:94px;--studio-roughness:.5;--studio-relief:1}
    .atlas .pack-pocket{grid-area:auto}
  `,
  });
  await page.addScriptTag({ path: join(src, 'focus-pack.js') });
  for (const shape of ['round', 'capsule', 'oblong', 'softgel']) {
    for (const wide of shape === 'round' ? [false] : [false, true]) {
      await page.evaluate(
        ({ shape, wide }) => {
          const node = document.createElement('div');
          node.innerHTML = BlistrPack.packHTML({
            id: 'atlas',
            shape,
            count: 1,
            layout: 2,
            name: '',
            color: 'ivory',
            taken: { 0: true },
            foilTears: { 0: 0 },
          });
          const atlas = document.querySelector('.atlas');
          atlas.replaceChildren();
          atlas.classList.toggle('horizontal-pockets', wide);
          // Two end points let the GPU reconstruct the pigment in linear combinations
          // of the CSS channels, without a separate file for each pill and well tint.
          for (const [i, layer] of ['well', 'well', 'pill', 'pill', 'film', 'pressed'].entries()) {
            const button = node.querySelector('button').cloneNode(true);
            button.classList.remove('empty');
            const tint = i % 2 ? 255 : 0;
            const color = (base, amount) =>
              'rgb(' + base.map((k) => Math.round(tint * (1 - amount) + k * amount)).join(',') + ')';
            for (const [name, value] of Object.entries({
              well: color([0, 0, 0], 0),
              pill: color([0, 0, 0], 0),
              'pill-light': color([255, 255, 255], 0.58),
              'pill-mid': color([255, 255, 255], 0.22),
              'pill-shadow': color([52, 68, 61], 0.3),
              'pill-dark': color([52, 68, 61], 0.48),
            }))
              button.style.setProperty('--studio-' + name, value);
            const part = button.querySelector('.pocket-' + layer);
            button.replaceChildren(part);
            if (layer === 'pressed') part.replaceChildren(document.createElement('i'));
            Object.assign(part.style, { transform: 'none', opacity: 1 });
            atlas.append(button);
          }
        },
        { shape, wide },
      );
      const png = await page.screenshot({ omitBackground: true });
      await sharp(png)
        .resize(768, 512)
        .webp({ lossless: true, effort: 5 })
        .toFile(join(out, shape + (wide ? '-wide' : '') + '.webp'));
    }
  }
  const { prints } = await import(pathToFileURL(join(src, 'engine/prints.js')));
  for (const { id } of prints) {
    const alpha = await sharp(join(src, 'assets/art', id + '-front.webp'))
      .resize(400, 560)
      .extractChannel(3)
      .blur(3.4)
      .png()
      .toBuffer();
    await sharp(alpha)
      .webp({ lossless: true })
      .toFile(join(out, id + '-cast.webp'));
  }
} finally {
  await browser.close();
}
