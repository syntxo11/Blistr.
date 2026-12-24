// Mirror the pocket transitions in vendor/focus-blister.css. Fractions in CSS
// keyframes apply the timing curve to each segment, including the settle.
function easing(x1, y1, x2, y2) {
  const at = (a, b, t) => 3 * t * (1 - t) * ((1 - t) * a + t * b) + t * t * t;
  return (x) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let lo = 0,
      hi = 1;
    for (let i = 0; i < 14; i++) {
      const t = (lo + hi) * 0.5;
      if (at(x1, x2, t) < x) lo = t;
      else hi = t;
    }
    return at(y1, y2, (lo + hi) * 0.5);
  };
}
const appear = easing(0.18, 0.7, 0.26, 1);
const shrink = easing(0.24, 0.79, 0.34, 1);
const ease = easing(0.25, 0.1, 0.25, 1);
const rip = easing(0.22, 0.77, 0.26, 1);
const seal = easing(0.2, 0.77, 0.25, 1);
const depress = easing(0.25, 0.76, 0.3, 1);
const rebound = easing(0.2, 0.72, 0.26, 1);
const mix = (from, to, t) => from + (to - from) * t;
const empty = { pill: 0.72, opacity: 0.15, tear: 1, foil: 1, film: 0.93, plastic: 0.23, dome: 1 };
const full = { pill: 1, opacity: 1, tear: 0.78, foil: 0, film: 0.988, plastic: 1, dome: 0 };

export function beginMotion(pressed, previous) {
  // An interrupted gesture resumes at the last displayed geometry.
  const from = previous?.current ?? (pressed ? full : empty);
  return { pressed, from, current: { ...from }, start: null, duration: pressed ? 370 : 340 };
}

export function updateMotion(state, elapsed) {
  const { pressed, from, current: v } = state;
  if (pressed) {
    const breakAt = 370 * 0.38;
    const a = depress(elapsed / breakAt);
    const b = depress((elapsed - breakAt) / (370 - breakAt));
    v.pill = mix(from.pill, 0.71, shrink(elapsed / 280));
    v.opacity = mix(from.opacity, 0, ease(elapsed / 170));
    const reveal = rip(elapsed / 270);
    v.tear = mix(from.tear, 1, reveal);
    v.foil = mix(from.foil, 1, reveal);
    v.film = mix(mix(from.film, 0.88, a), 0.93, b);
    v.plastic = mix(mix(from.plastic, 0.82, a), 0.23, b);
    v.dome = mix(from.dome, 1, ease(elapsed / 280));
  } else {
    const peak = 340 * 0.7;
    const rise = appear(elapsed / peak);
    v.pill = mix(mix(from.pill, 1.035, rise), 1, appear((elapsed - peak) / (340 - peak)));
    v.opacity = mix(from.opacity, 1, rise);
    v.tear = mix(from.tear, 0.82, seal(elapsed / 360));
    v.foil = mix(from.foil, 0, ease(elapsed / 250));
    v.film = mix(from.film, 0.988, rebound(elapsed / 280));
    v.plastic = mix(from.plastic, 1, ease(elapsed / 280));
    v.dome = mix(from.dome, 0, ease(elapsed / 280));
  }
  return v;
}
