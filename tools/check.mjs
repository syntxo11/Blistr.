import { readFile, readdir, access } from 'node:fs/promises';
import { resolve, dirname, sep } from 'node:path';
import { spawnSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { ids } from '../src/engine/series.js';
import { art } from '../src/engine/vault.js';

const root = resolve('src');
const config = JSON.parse(await readFile('capacitor.config.json', 'utf8'));
assert.equal(config.webDir, 'dist');
assert.ok(!config.server?.url, 'iOS should start from local assets');
const manifest = JSON.parse(await readFile('src/manifest.webmanifest', 'utf8'));
assert.equal(manifest.id, './');
for (const icon of manifest.icons) await access(resolve(root, icon.src));
for (const id of ids) await access(resolve(root, art(id)));
let count = 0;
for (const directory of [
  'src',
  'tools',
  'material-studio/src',
  'portfolio',
  'tests',
  'browser',
  'material-studio/tests',
]) {
  const base = resolve(directory);
  for (const name of await readdir(base, { recursive: true })) {
    const file = resolve(base, name);
    if (!/\.(m?js)$/.test(file)) continue;
    const check = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
    assert.equal(check.status, 0, check.stderr);
    const code = await readFile(file, 'utf8');
    for (const [, path] of code.matchAll(/^import\s+(?:[^;'"]*?from\s*)?['"](\.[^'"]+)['"]/gm)) {
      const target = resolve(directory === 'portfolio' ? root : dirname(file), path);
      assert.ok(target.startsWith(process.cwd() + sep));
      await access(target);
    }
    count++;
  }
}
console.log(count + ' scripts checked. All ' + ids.length + ' visible skin previews are present.');
