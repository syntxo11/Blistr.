// Album tiles only. Keep the 800×1120 images and optical separation maps unchanged.
import { execFileSync } from 'node:child_process';
import { prints } from '../src/engine/prints.js';
import { mkdirSync, statSync } from 'node:fs';
const dir = 'src/assets/thumbs';
mkdirSync(dir, { recursive: true });
let full = 0,
  thumb = 0;
for (const { id } of prints) {
  const src = 'src/assets/art/' + id + '.webp',
    out = dir + '/' + id + '.webp';
  execFileSync('convert', [src, '-resize', '240x336', '-strip', '-quality', '88', out]);
  full += statSync(src).size;
  thumb += statSync(out).size;
}
console.log({ full, thumb });
