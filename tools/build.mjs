import { build } from 'esbuild';
import { cp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { sep } from 'node:path';

process.chdir(fileURLToPath(new URL('../', import.meta.url)));
const site = process.argv.includes('--site');
const out = site ? '_site' : 'dist';
await rm(out, { recursive: true, force: true });
await cp('src', out, { recursive: true });
await build({
  entryPoints: ['src/platform/haptics.js'],
  bundle: true,
  format: 'esm',
  platform: 'browser',
  target: ['safari16', 'chrome110'],
  outfile: out + '/platform/haptics.js',
});
if (site) {
  // Separate preview origin and cache from native user state.
  await cp('portfolio', out, { recursive: true });
  await cp('material-studio/src', out + '/studio', { recursive: true });
  for (const dir of ['assets', 'licenses'])
    await cp('src/' + dir, out + '/studio/' + dir, { recursive: true });
  const shell = ['./'];
  const firstPack =
    /^(?:assets\/(?:[^/]+\.rgba|(?:thin-film-lut|spectrum|Gradient-[23]|ilett-ramp|ilett-mask)\.png|goellner\/glitter.png|(?:art|masks|thumbs)\/hinode[^/]*|masks\/coatings\.png|optics\/(?:round|hinode-cast)\.webp))$/;
  const hash = createHash('sha256');
  for (const name of (await readdir('src', { recursive: true, withFileTypes: true }))
    .filter((e) => e.isFile())
    .map((e) => [e.parentPath, e.name].join(sep).split(sep).slice(1).join('/'))
    .sort()) {
    hash.update(name).update(await readFile(out + '/' + name));
    if (
      firstPack.test(name) ||
      (!name.startsWith('assets/') && !name.startsWith('licenses/') && name !== 'sw.js')
    )
      shell.push('./' + name);
  }
  const worker = (await readFile('src/sw.js', 'utf8'))
    .replace('__BUILD__', hash.digest('hex').slice(0, 16))
    .replace(/\/\*SHELL\*\/\s*\[\]/, JSON.stringify(shell));
  if (worker.includes('/*SHELL*/') || !worker.includes('"./app.js"')) throw Error('Missing app shell');
  await writeFile(out + '/sw.js', worker);
  await writeFile(out + '/.nojekyll', '');
} else {
  // WKWebView loads bundled resources using capacitor://localhost.
  await rm(out + '/sw.js');
}
console.log('Blistr built in ' + out + '/');
