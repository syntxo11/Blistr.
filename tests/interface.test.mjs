import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const css = readFileSync(new URL('../src/interface.css', import.meta.url), 'utf8');
const colors = (selector) => {
  const block = css.split(selector)[1].split('}')[0];
  return Object.fromEntries(
    [...block.matchAll(/--([\w-]+):\s*#([a-f0-9]{6})\s*;/gi)].map((m) => [m[1], m[2]]),
  );
};
const lum = (hex) => {
  const rgb = hex
    .match(/../g)
    .map((pair) => parseInt(pair, 16) / 255)
    .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
};
const pairs = [
  ['ink', 'bg'],
  ['ink', 'surface'],
  ['muted', 'bg'],
  ['muted', 'surface'],
  ['muted', 'surface-soft'],
  ['accent-ink', 'surface'],
  ['accent-ink', 'selection'],
  ['accent-ink', 'lens'],
  ['accent-ink', 'bg'],
  ['warm', 'surface'],
  ['danger', 'surface'],
  ['schedule-ink', 'schedule-fill'],
  ['white', 'calendar-pick'],
  ['accent', 'surface'],
];
for (const dark of [false, true])
  for (const increased of [false, true]) {
    const vars = {
      white: 'ffffff',
      ...colors(':root {'),
      ...(dark && colors(':root[data-theme=dark] {')),
      ...(increased && colors(':root.high-contrast{')),
      ...(dark && increased && colors(':root.high-contrast[data-theme=dark]{')),
    };
    test('semantic text pairs ' + (dark ? 'dark' : 'light') + (increased ? ' increased' : ''), (t) => {
      const scores = pairs.map(([fore, back]) => {
        const a = lum(vars[fore]),
          b = lum(vars[back]),
          ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
        assert.ok(ratio >= 4.5, fore + ' on ' + back + ' ' + ratio.toFixed(2));
        return ratio;
      });
      t.diagnostic(scores.length + ' pairs, minimum ' + Math.min(...scores).toFixed(2));
    });
  }
