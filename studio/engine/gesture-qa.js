/** Run synthetic touch events through the actual Focus V5 gesture state machine.
 * The scene contains only temporary demo data, restored in finally.
 * This does NOT emulate physical touch timing / iOS Safari.
 */
export function testGestures(scene) {
  const c = scene.controller,
    b = c.pockets[0]?.button,
    med = scene.med;
  if (!b || !med) throw Error('Need a pocket');
  const old = { taken: { ...med.taken }, foilTears: { ...med.foilTears } },
    pin = c.studioPin,
    swipe = c.onSwipe;
  const results = [];
  let id = 1000,
    cx = b.getBoundingClientRect().left + 10,
    cy = b.getBoundingClientRect().top + 10;
  function e(t, kind, x = cx, y = cy, pointer = id, primary = true) {
    t.dispatchEvent(
      new PointerEvent(kind, {
        bubbles: true,
        cancelable: true,
        pointerId: pointer,
        pointerType: 'touch',
        isPrimary: primary,
        button: 0,
        buttons: kind === 'pointerup' || kind === 'pointercancel' ? 0 : 1,
        clientX: x,
        clientY: y,
      }),
    );
  }
  const record = (name, pass) => results.push({ name, pass: !!pass });
  const empty = () => {
    delete med.taken[0];
    c.sync();
    c.reset(true);
  };
  try {
    c.studioPin = false;
    empty();
    id++;
    e(b, 'pointerdown');
    e(window, 'pointerup');
    b.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 }));
    record('Touch tap + follow-up click confirms exactly once', !!med.taken[0]);
    record(
      'Pressed variant exists',
      Number.isInteger(med.foilTears[0]) && b.querySelector('.foil-tear') !== null,
    );
    empty();
    id++;
    e(b, 'pointerdown');
    e(b, 'pointermove', cx + 26, cy + 15);
    const recognized = c.gesture?.moved;
    e(window, 'pointerup', cx + 26, cy + 15);
    record('Touch drag starting on a pill is tilt, not confirmation', recognized && !med.taken[0]);
    empty();
    id += 2;
    e(b, 'pointerdown');
    e(b, 'pointerdown', cx + 4, cy + 5, id + 1, false);
    e(window, 'pointerup');
    e(window, 'pointerup', cx + 4, cy + 5, id + 1, false);
    record('Multi-touch cancels confirmation', !med.taken[0]);
    empty();
    id++;
    e(b, 'pointerdown');
    e(window, 'pointercancel');
    record('Pointer cancel does not confirm', !med.taken[0]);
    empty();
    b.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 0 }));
    record('Keyboard-accessible activation', !!med.taken[0]);
    empty();
    let routed = 0;
    c.onSwipe = (d) => (routed = d);
    id++;
    e(b, 'pointerdown');
    e(b, 'pointermove', cx - 100, cy + 4);
    e(window, 'pointerup', cx - 100, cy + 4);
    record('Fast horizontal touch gesture routes to next blister, not dose', routed === 1 && !med.taken[0]);
  } finally {
    c.onSwipe = swipe;
    c.studioPin = pin;
    med.taken = old.taken;
    med.foilTears = old.foilTears;
    c.sync();
    c.reset(true);
    scene.applyObject(scene.style?.object);
    scene.onPack(scene);
  }
  return results;
}
