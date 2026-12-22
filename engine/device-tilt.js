// DeviceOrientation uses intrinsic Z-X'-Y'' angles. Compare the screen normal
// against the axes at rest, including phones held upright and alpha wrap.
const rad = Math.PI / 180,
  deg = 180 / Math.PI;
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export function axes(e) {
  if (!Number.isFinite(e.beta) || !Number.isFinite(e.gamma)) return null;
  const a = (Number.isFinite(e.alpha) ? e.alpha : 0) * rad,
    b = e.beta * rad,
    g = e.gamma * rad;
  const A = Math.cos(a),
    B = Math.cos(b),
    G = Math.cos(g),
    u = Math.sin(a),
    v = Math.sin(b),
    w = Math.sin(g);
  return {
    right: [A * G - u * v * w, u * G + A * v * w, -B * w],
    up: [-u * B, A * B, v],
    normal: [A * w + u * v * G, u * w - A * v * G, B * G],
  };
}
function response(d, limit) {
  const m = Math.max(0, Math.abs(d) - 0.55);
  if (!m) return 0;
  return Math.sign(d) * limit * Math.tanh((m * 0.78) / limit);
}
export function angles(base, now, screenAngle = 0) {
  const n = now.normal,
    z = Math.max(0.01, dot(n, base.normal));
  const hor = Math.atan2(dot(n, base.right), z) * deg,
    ver = Math.atan2(-dot(n, base.up), z) * deg;
  const c = Math.cos(screenAngle * rad),
    s = Math.sin(screenAngle * rad);
  return { x: response(ver * c - hor * s, 14), y: response(hor * c + ver * s, 16) };
}
// The controller already interpolates targets on its rendering frame.
// Listen only while a visible 3D view actually wants motion.
export function phoneTilt(env, enabled, changed) {
  const api = env.DeviceOrientationEvent;
  const supported = !!api && env.isSecureContext !== false;
  const doc = env.document;
  let active = !!enabled && supported,
    ref = null,
    last = null,
    view = null,
    card = null;
  let live = false,
    watch = 0,
    orientation = 0,
    checking = false,
    status = '';
  const angle = () => env.screen?.orientation?.angle ?? env.orientation ?? 0;
  function reset() {
    ref = last = null;
    orientation = angle();
  }
  function check() {
    env.clearTimeout(watch);
    watch = env.setTimeout(() => {
      if (live && !ref) {
        status = 'unavailable';
        active = false;
        checking = false;
        sync();
        changed();
      }
    }, 4000);
  }
  function move(e) {
    if (!active || !live || doc.hidden) return;
    const basis = axes(e);
    if (!basis) return;
    env.clearTimeout(watch);
    if (checking) {
      checking = false;
      sync();
      changed();
    }
    if (!view || view.isVisible === false || !view.card) return;
    if (view.lift?.inert) {
      reset();
      return;
    }
    if (view.gesture || view.previewDrag) {
      last = null;
      return;
    }
    if (orientation !== angle() || view.card !== card) {
      reset();
      card = view.card;
    }
    if (!ref) {
      ref = basis;
      view.targetLight(0, 0);
      return;
    }
    const p = angles(ref, basis, orientation);
    if (
      last &&
      Math.abs(last.x - p.x) < 0.09 &&
      Math.abs(last.y - p.y) < 0.09 &&
      (p.x !== 0 || last.x === 0) &&
      (p.y !== 0 || last.y === 0)
    )
      return;
    last = p;
    view.targetLight(p.x, p.y);
  }
  function sync() {
    const wanted = active && !doc.hidden && (checking || !!view);
    if (live === wanted) return;
    live = wanted;
    reset();
    if (live) {
      env.addEventListener('deviceorientation', move, { passive: true });
      check();
    } else {
      env.removeEventListener('deviceorientation', move);
      env.clearTimeout(watch);
    }
  }
  doc.addEventListener('visibilitychange', sync);
  return {
    supported,
    get enabled() {
      return active;
    },
    get status() {
      return status;
    },
    attach(controller) {
      if (view === controller) return;
      const previous = view;
      view = controller;
      card = null;
      reset();
      if (previous && active && previous.isVisible) previous.targetLight(0, 0);
      sync();
    },
    async set(yes) {
      status = '';
      if (yes && supported) {
        // Called directly from the switch gesture, never on page load.
        try {
          if (typeof api.requestPermission === 'function' && (await api.requestPermission()) !== 'granted')
            status = 'denied';
        } catch {
          status = 'denied';
        }
      }
      if (active && (!yes || status)) view?.targetLight(0, 0);
      active = !!yes && supported && !status;
      checking = active;
      reset();
      sync();
      changed();
      return active;
    },
  };
}
