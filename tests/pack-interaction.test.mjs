import * as design from '../src/engine/collection-design.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import * as vault from '../src/engine/vault.js';
import * as materials from '../src/engine/materials.js';
import * as series from '../src/engine/series.js';

// Exercise the real pointer handlers and vault with a manual animation clock.
function element() {
  return {
    style: {
      setProperty(k, v) {
        this[k] = v;
      },
      removeProperty(k) {
        delete this[k];
      },
    },
    dataset: {},
    classList: {
      add(k) {
        this[k] = true;
      },
      remove(k) {
        this[k] = false;
      },
      toggle() {},
      contains(k) {
        return !!this[k];
      },
    },
    children: [],
    firstChild: {},
    addEventListener(k, f) {
      this['on' + k] = f;
    },
    setAttribute(k, v) {
      this[k] = v;
    },
    getAttribute(k) {
      return this[k];
    },
    toggleAttribute(k, v) {
      this[k] = v;
    },
    showModal() {
      this.open = true;
    },
    close() {
      this.open = false;
    },
    removeAttribute(k) {
      delete this[k];
    },
    append(...c) {
      this.children.push(...c);
    },
    replaceChildren(...c) {
      this.children = c;
    },
    querySelector: element,
    querySelectorAll: () => [],
    getAnimations: () => [],
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 160, height: 280 }),
    offsetWidth: 160,
    offsetHeight: 280,
    setPointerCapture() {},
    animate() {},
    focus() {},
  };
}
test('all four seals conceal rewards and cannot be cancelled after committing', async () => {
  let raw,
    closed = false,
    time = 100;
  globalThis.localStorage = { getItem: () => raw, setItem: (_, s) => (raw = s) };
  const frames = [],
    nodes = {},
    panel = element(),
    get = (id) => (nodes[id] ??= element());
  panel.querySelector = (k) => get(k.slice(1));
  const wrapper = () => ({
    reset() {
      this.skin = null;
      this.burstCount = 0;
    },
    touch() {},
    tint(c) {
      this.tone = c;
    },
    progress(p) {
      this.p = p;
    },
    setPrize(src) {
      assert.equal(vault.read().owned.length, this.before + 1);
      this.skin = src;
    },
    burst() {
      this.burstCount++;
    },
  });
  class Scene {
    controller = { paint() {} };
    inner = {};
    init() {
      return Promise.resolve();
    }
    setPose() {}
    destroy() {}
    setStyle() {}
  }
  const source = readFileSync('src/packs.js', 'utf8')
    .replace(/^import[^;]+;/gm, '')
    .replace('export function', 'function');
  const open = vm.runInNewContext(source + '\nopenCollection', {
    ...design,
    ...vault,
    ...materials,
    ...series,
    catalogue: vault.all,
    pools: series.series,
    wrapper,
    BlisterScene: Scene,
    matchMedia: () => ({ matches: false }),
    setTimeout: () => 1,
    clearTimeout() {},
    document: {
      createElement: element,
      createTextNode: (text) => ({ textContent: text }),
      addEventListener() {},
      removeEventListener() {},
    },
    Image: class {},
    navigator: { locks: { request: async (_, f) => f() } },
    performance: { now: () => time },
    requestAnimationFrame: (f) => frames.push(f),
  });
  open(panel, [], null, false, false, () => {
    closed = true;
  });
  const buttons = get('rack').children;
  function fire(b, type, x, y) {
    b['onpointer' + type]({ pointerId: 5, isPrimary: true, button: 0, clientX: x, clientY: y });
  }
  function tick() {
    time += 100;
    for (const f of frames.splice(0)) f(time);
  }
  get('shelf').onclick();
  const beforeInfo = raw;
  get('pack-info').onclick();
  assert.ok(get('pack-rules').open);
  assert.equal(get('rules-steps').children.length, 4);
  assert.equal(get('rules-steps').children[3]['data-current'], true);
  get('pack-rules').close();
  assert.equal(raw, beforeInfo);
  assert.equal(get('hint').textContent, 'Peel down from the corner');
  assert.equal(get('shop').hidden, false);
  assert.equal(get('shelf').textContent, 'Packs');
  assert.ok(!nodes['pack-time'] && !nodes['start-pack']);
  fire(buttons[3], 'down', 80, 110);
  fire(buttons[3], 'move', 10, 110);
  fire(buttons[3], 'up', 10, 110);
  assert.equal(buttons[0].dataset.place, 'center');
  for (const i of [0, 1, 3, 2]) {
    get('series-list').children[i].onclick();
    const b = buttons[i],
      before = vault.read().owned.length;
    b.foil.before = before;
    fire(b, 'down', 50, 40);
    fire(b, 'move', i === 0 ? 64 : 50, i === 0 ? 40 : i === 1 ? 26 : 54);
    if (i === 2) assert.equal(b.foil.p, 0);
    else assert.ok(b.foil.p > 0 && b.foil.p < 0.3);
    assert.equal(b.foil.skin, null);
    assert.equal(get('rarity').textContent, '');
    fire(b, 'cancel', 50, 40);
    assert.equal(vault.read().owned.length, before);
    assert.equal(b.foil.p, 0);
    assert.equal(get('shop').dataset.pulse, 'false');
    if (i === 2) {
      const initial = vault.read().pending[2];
      assert.match(get('hint').textContent, /4 times/);
      for (let j = 1; j <= 3; j++) {
        b.onclick({ detail: 0 });
        await new Promise((resolve) => setImmediate(resolve));
        const state = vault.read(),
          step = state.pending[2];
        assert.equal(step.token, initial.token);
        assert.equal(step.taps, j);
        assert.equal(state.owned.length, before);
        assert.equal(get('shop').dataset.pulse, 'true');
        assert.equal(panel.inert, false);
        assert.equal(b.foil.tone, series.colors[series.grade(step.id)]);
        assert.equal(b.foil.p, j / 4);
        assert.equal(b.foil.burstCount, 0);
        assert.ok(get('hint').textContent.endsWith(j + '/4'));
        if (j === 2) {
          get('prev').onclick();
          get('next').onclick();
          assert.equal(b.foil.p, 0.5);
          assert.deepEqual(vault.read().pending[2], step);
        }
      }
      b.onclick({ detail: 0 });
    } else {
      fire(b, 'down', 50, 40);
      fire(b, 'move', i === 0 ? 92 : 50, i === 0 ? 40 : i === 1 ? -20 : 120);
      fire(b, 'cancel', 50, 40);
    }
    get('next').onclick();
    get('quit').onclick();
    get('album').onclick();
    b.onclick({ detail: 0 });
    await new Promise((resolve) => setImmediate(resolve));
    if (i === 2) assert.equal(b.foil.p, 1);
    else assert.ok(b.foil.skin);
    assert.equal(b.foil.burstCount, 1);
    assert.equal(panel.inert, true);
    assert.equal(closed, false);
    assert.equal(b.dataset.place, 'center');
    assert.equal(get('shop').hidden, false);
    for (let n = 0; n < 11; n++) tick();
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(get('reward').hidden, false);
    assert.equal(panel.inert, false);
    assert.equal(vault.read().owned.length, before + 1);
    assert.equal(get('continue-pack').hidden, false);
    assert.equal(get('continue-pack').textContent, 'Continue');
    get('continue-pack').onclick();
    assert.equal(get('shop').hidden, false);
    assert.equal(b.dataset.place, 'center');
    assert.equal(vault.read().owned.length, before + 1);
  }
  for (const i of [1, 2, 0, 3]) {
    get('series-list').children[i].onclick();
    const b = buttons[i];
    assert.equal(b['aria-disabled'], 'false');
    if (i !== 2) b.onclick({ detail: 1, pointerType: 'touch' });
    assert.equal(panel.inert, false);
    assert.equal(b.foil.skin, null);
    assert.equal(get('shop').hidden, false);
  }
});
