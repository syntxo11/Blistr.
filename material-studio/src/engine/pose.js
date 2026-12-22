// Physical pose remains independent from optical response (engine/renderer.js).
export class PoseController {
  constructor(el, { onPose = () => {}, onEnd = () => {}, limits = [23, 26] } = {}) {
    this.el = el;
    this.cb = onPose;
    this.onEnd = onEnd;
    this.limits = limits;
    this.pos = { x: 0, y: 0 };
    this.target = { x: 0, y: 0 };
    this.active = null;
    this.raf = 0;
    this.last = 0;
    this.pinned = false;
    this.down = (e) => {
      if ((e.pointerType === 'mouse' && e.button !== 0) || this.active) return;
      this.active = { id: e.pointerId, x: e.clientX, y: e.clientY, pose: { ...this.pos } };
      this.el.setPointerCapture?.(e.pointerId);
      this.el.classList.add('dragging');
    };
    this.move = (e) => {
      const p = this.active;
      if (!p || p.id !== e.pointerId) return;
      let dx = e.clientX - p.x,
        dy = e.clientY - p.y;
      if (Math.hypot(dx, dy) < (e.pointerType === 'touch' ? 6 : 4)) return;
      this.set(p.pose.x - dy * 0.15, p.pose.y + dx * 0.16);
    };
    this.up = (e) => {
      if (this.active?.id !== e.pointerId) return;
      this.active = null;
      this.el.classList.remove('dragging');
      if (!this.pinned) this.set(0, 0);
      this.onEnd();
    };
    this.key = (e) => {
      const del = { ArrowLeft: [0, -8], ArrowRight: [0, 8], ArrowUp: [-8, 0], ArrowDown: [8, 0] };
      if (del[e.key]) {
        e.preventDefault();
        this.set(this.target.x + del[e.key][0], this.target.y + del[e.key][1]);
      } else if (e.key === 'Home') {
        e.preventDefault();
        this.set(0, 0);
      }
    };
    el.addEventListener('pointerdown', this.down);
    el.addEventListener('pointermove', this.move);
    el.addEventListener('pointerup', this.up);
    el.addEventListener('pointercancel', this.up);
    el.addEventListener('lostpointercapture', this.up);
    el.addEventListener('keydown', this.key);
  }
  set(x, y, instant = false) {
    this.target = {
      x: Math.max(-this.limits[0], Math.min(this.limits[0], x)),
      y: Math.max(-this.limits[1], Math.min(this.limits[1], y)),
    };
    if (instant || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      this.pos = { ...this.target };
      this.cb(this.pos.x, this.pos.y);
      return;
    }
    if (!this.raf) this.raf = requestAnimationFrame((t) => this.tick(t));
  }
  pin(on) {
    this.pinned = on;
  }
  tick(t) {
    this.raf = 0;
    const dt = this.last ? Math.min(65, t - this.last) : 16;
    this.last = t;
    const a = 1 - Math.exp(-dt / (this.active ? 18 : 58));
    for (const k of ['x', 'y']) {
      this.pos[k] += (this.target[k] - this.pos[k]) * a;
      if (Math.abs(this.pos[k] - this.target[k]) < 0.045) this.pos[k] = this.target[k];
    }
    this.cb(this.pos.x, this.pos.y);
    if (this.pos.x !== this.target.x || this.pos.y !== this.target.y)
      this.raf = requestAnimationFrame((t) => this.tick(t));
    else this.last = 0;
  }
  destroy() {
    if (this.raf) cancelAnimationFrame(this.raf);
    for (const [event, fn] of [
      ['pointerdown', this.down],
      ['pointermove', this.move],
      ['pointerup', this.up],
      ['pointercancel', this.up],
      ['lostpointercapture', this.up],
      ['keydown', this.key],
    ])
      this.el.removeEventListener(event, fn);
  }
}
