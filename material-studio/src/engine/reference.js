import { setPrint, tiltPrint } from './prints.js';
import { MaterialEngine } from './renderer.js';
import { rgb } from './materials.js';
import { PoseController } from './pose.js';
/** An original neutral optical specimen, NOT a game card. Three depth planes
 * and a vector subject with no externally supplied copyrighted artwork. */
function specimen() {
  return `<div class="coupon" tabindex="0" role="group" aria-label="Зразок optical laminate; стрілки для нахилу, Home для скидання">
 <div class="plane coupon-face"></div><div class="plane coupon-under"></div>
 <div class="plane coupon-art">
 <svg viewBox="0 0 320 440" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
  <defs>
    <linearGradient id="ceramic" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#fdffff"/><stop offset=".34" stop-color="#92c5cd"/><stop offset=".62" stop-color="#436777"/><stop offset=".85" stop-color="#c3e6e6"/><stop offset="1" stop-color="#3e6576"/></linearGradient>
    <linearGradient id="edge" x1=".1" y1=".1" x2=".85" y2=".98"><stop stop-color="#6b5c3a"/><stop offset=".26" stop-color="#e9dbb0"/><stop offset=".52" stop-color="#8e835b"/><stop offset=".77" stop-color="#faf0d7"/><stop offset="1" stop-color="#806c49"/></linearGradient>
    <radialGradient id="lens" cx=".32" cy=".28" r=".75"><stop stop-color="#efffff" stop-opacity=".91"/><stop offset=".22" stop-color="#9ae0e1" stop-opacity=".64"/><stop offset=".55" stop-color="#1c6474" stop-opacity=".42"/><stop offset=".91" stop-color="#276c7d" stop-opacity=".55"/><stop offset="1" stop-color="#aef4ee" stop-opacity=".6"/></radialGradient>
    <linearGradient id="body" x1="0" y1=".12" x2=".94" y2=".85"><stop stop-color="#f8ffff"/><stop offset=".42" stop-color="#afd5da"/><stop offset=".68" stop-color="#759baf"/><stop offset=".9" stop-color="#d9f2ee"/><stop offset="1" stop-color="#8ea6af"/></linearGradient>
    <radialGradient id="shade" cx=".5" cy=".5"><stop stop-color="#11262d" stop-opacity=".6"/><stop offset="1" stop-color="#11262d" stop-opacity="0"/></radialGradient>
    <linearGradient id="etched" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#f4fbfa" stop-opacity=".72"/><stop offset=".5" stop-color="#a2d1d3" stop-opacity=".16"/><stop offset="1" stop-color="#1b5d73" stop-opacity=".48"/></linearGradient>
  </defs>
  <ellipse cx="161" cy="258" rx="122" ry="86" fill="url(#shade)" opacity=".56"/>
  <path d="M32 204 C54 137 92 122 160 106 C229 91 274 117 289 168 C300 213 267 285 194 317 C112 353 56 316 32 260" fill="none" stroke="#e7f2eb" opacity=".35" stroke-width="1.2"/>
  <path d="M24 245 C66 291 119 322 198 303 C257 288 305 231 294 177" fill="none" stroke="#d6edf0" opacity=".38" stroke-width="1"/>
  <g transform="translate(160 210) rotate(-25)">
   <ellipse cx="0" cy="8" rx="109" ry="103" fill="#294a55" opacity=".50"/>
   <ellipse cx="0" cy="0" rx="109" ry="103" fill="url(#edge)" stroke="#e6e0c6" stroke-width="1.1"/>
   <ellipse cx="0" cy="-2" rx="104" ry="98" fill="url(#ceramic)" stroke="#f5ffff" stroke-width=".9"/>
   <ellipse cx="0" cy="-2" rx="91" ry="85" fill="#285a68" stroke="#477680" stroke-width="1.4"/>
   <ellipse cx="0" cy="-2" rx="88" ry="82" fill="url(#lens)" stroke="#d7f9f6" stroke-width="1.35"/>
   <g opacity=".82">
    <path d="M-72 -34C-52 -60 -4 -75 36 -59" fill="none" stroke="#efffff" stroke-width="4" stroke-linecap="round"/>
    <path d="M-74 -28C-67 -39 -61 -46 -55 -50" fill="none" stroke="#fff" stroke-width="1.7" stroke-linecap="round"/>
    <path d="M-70 39C-24 86 36 76 69 42" fill="none" stroke="#b1fbf6" stroke-opacity=".62" stroke-width="2.1"/>
   </g>
   <path d="M-74 0C-43 -26 -22 -34 0 -17S47 14 74 -15L74 13C43 41 24 35 0 18S-44 12 -74 30Z" fill="url(#body)" stroke="url(#edge)" stroke-width="1.8" transform="rotate(11)"/>
   <path d="M-72 6C-38 -14 -24 -26 0 -7S45 25 75 -7" stroke="#f8ffff" fill="none" opacity=".85" stroke-width="1.4"/>
   <g stroke="url(#etched)" fill="none" stroke-width=".6">
    ${Array.from({ length: 20 }, (_, i) => {
      let a = (i * TAU) / 20,
        x = Math.cos(a),
        y = Math.sin(a);
      return (
        '<path d="M' +
        (x * 94).toFixed(2) +
        ' ' +
        (y * 88 - 2).toFixed(2) +
        ' L' +
        (x * 101).toFixed(2) +
        ' ' +
        (y * 95 - 2).toFixed(2) +
        '"/>'
      );
    }).join('')}
   </g>
   <circle cx="0" cy="-2" r="8" fill="#ecf5f0" stroke="#91abac"/>
   <circle cx="0" cy="-2" r="2.5" fill="#365b66"/>
  </g>
  <g fill="none" stroke="#d4edf0" stroke-opacity=".44" stroke-width=".75"><path d="M19 55H52 M19 55V88 M301 55H268 M301 55V88 M19 371H52 M19 371V338 M301 371H268 M301 371V338"/><path d="M160 48V61 M160 377V390 M13 213H26 M294 213H307"/></g>
 </svg></div>
 <div class="plane coupon-top"></div>
 <div class="plane coupon-ink"><div class="coupon-kicker">LAMINATE SPECIMEN / 001</div><div class="coupon-ink-bottom"><div><small>BLISTR RESEARCH</small><br><strong>Optic 01</strong></div><small>PHASE<br>STUDY</small></div></div>
 </div>`;
}
const TAU = Math.PI * 2;
export class ReferenceScene {
  constructor(stage, { onPose, onInfo, onFrame }) {
    Object.assign(this, { stage, onPose, onInfo, onFrame });
    this.pose = { x: 0, y: 0 };
    this.pinned = false;
    this.stage.dataset.scene = 'reference';
    stage.innerHTML = specimen();
    this.card = stage.querySelector('.coupon');
    this.slots = ['.coupon-face', '.coupon-under', '.coupon-top'].map((q) => this.card.querySelector(q));
    this.controller = new PoseController(this.card, { onPose: (x, y) => this.applyPose(x, y) });
    this.engine = new MaterialEngine({ slots: this.slots, onInfo, onFrame });
    this.resize = new ResizeObserver(() => this.fit());
    this.resize.observe(stage);
    this.fit();
  }
  async init() {
    await this.engine.init();
    return this;
  }
  fit() {
    const availW = this.stage.clientWidth - 20,
      availH = this.stage.clientHeight - (matchMedia('(max-width:760px)').matches ? 56 : 94);
    const w = Math.max(100, Math.min(availW * 0.94, availH * 0.7142857, 406));
    this.card.style.width = w + 'px';
    this.card.style.height = w / 0.7142857 + 'px';
    this.engine?.measureSize();
    this.engine?.request(true);
    if (this.engine?.ready) this.engine.report();
  }
  applyPose(x, y, immediate = false) {
    this.pose = { x, y };
    if (this.style?.art || this.style?.engraving) tiltPrint(this.card, x, y, this.style.artDepth);
    this.card.style.transform =
      'rotateX(' +
      x.toFixed(3) +
      'deg) rotateY(' +
      y.toFixed(3) +
      'deg) rotateZ(' +
      (y * 0.045).toFixed(3) +
      'deg)';
    this.card.style.setProperty('--shift-x', (-y * 0.26).toFixed(2) + 'px');
    this.card.style.setProperty('--shift-y', (x * 0.23).toFixed(2) + 'px');
    this.engine.setPose(x, y, immediate);
    this.onPose?.(x, y);
  }
  setPose(x, y, instant = false) {
    this.controller.set(x, y, instant);
  }
  pin(on) {
    this.pinned = on;
    this.controller.pin(on);
  }
  setStyle(style) {
    this.style = style;
    this.card.classList.toggle('no-art', style.removed?.includes('art') || style.hidden?.includes('art'));
    setPrint(this.card, style);
    tiltPrint(this.card, this.pose.x, this.pose.y, style.artDepth);
    this.card.style.setProperty('--ink', style.object.print);
    this.card.style.setProperty('--object-tint', style.object.tint);
    const art = this.card.querySelector('.coupon-art');
    art.style.filter =
      'saturate(' +
      (1 - style.object.roughness * 0.52) +
      ') contrast(' +
      (1.15 - style.object.roughness * 0.25) +
      ')';
    art.style.setProperty('--art-relief', style.object.relief);
    const base = rgb(style.object.tint),
      stops = this.card.querySelectorAll('#body stop');
    for (const [i, st] of Array.from(stops).entries()) {
      if (!st.dataset.orig) st.dataset.orig = st.getAttribute('stop-color');
      const other = rgb(st.dataset.orig);
      const t = i === 0 ? 0.32 : 0.62;
      st.setAttribute(
        'stop-color',
        '#' +
          other
            .map((v, k) =>
              Math.round((v * (1 - t) + base[k] * t) * 255)
                .toString(16)
                .padStart(2, '0'),
            )
            .join(''),
      );
    }
    this.slots[1].style.setProperty('--surface-z', style.object.rearZ + 'px');
    this.slots[2].style.setProperty('--surface-z', style.object.frontZ + 'px');
    this.engine.setStyle(style);
  }
  explode(on) {
    this.card.classList.toggle('exploded', on);
  }
  destroy() {
    this.resize.disconnect();
    this.controller.destroy();
    this.engine.destroy();
    this.card.remove();
  }
}
