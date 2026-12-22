import { crystal } from './pulse.js';
// Orthographic cross sections of the foil. Work in a fixed manufacturing space.
const clamp = (x) => Math.min(1, Math.max(0, x));
const plate = (w, h) => {
  const a = document.createElement('canvas');
  a.width = w;
  a.height = h;
  return a.getContext('2d');
};
const pic = (src) => {
  const img = new Image();
  img.src = './assets/' + src;
  return img;
};
let sun, logo;
function gradient(c, x, y, u, v, colors) {
  const g = c.createLinearGradient(x, y, u, v);
  colors.forEach((s, i) => g.addColorStop(i / (colors.length - 1), s));
  return g;
}
function print(id) {
  const peel = id === 'peel',
    wild = id === 'wild',
    w = 480,
    h = peel ? 670 : 820,
    c = plate(w, h);
  const fill = (f, x = 0, y = 0, a = w, b = h) => {
    c.fillStyle = f;
    c.fillRect(x, y, a, b);
  };
  const label = (s, y, size, color = '#ffffff', x = w / 2) => {
    c.fillStyle = color;
    c.textAlign = 'center';
    c.font = 'bold ' + size + 'px Arial';
    c.fillText(s, x, y);
  };
  if (peel) {
    fill(gradient(c, 0, 0, w, h, ['#a6babb', '#fcfffe', '#a2c6c1', '#ceddeb', '#f2eafb', '#91b6bd']));
    for (let i = 0; i < 670; i += 3) fill('#ffffff2b', 0, i, w, 1);
    for (let j = 0; j < 4; j++)
      for (let i = 0; i < 3; i++) {
        const x = 89 + 151 * i,
          y = 105 + 153 * j,
          g = c.createRadialGradient(x - 9, y - 12, 9, x, y, 64);
        ['#ffffff40', '#c3cecd22', '#57737742', '#ffffffc0', '#6c868750', '#ffffff00'].forEach((col, n) =>
          g.addColorStop([0, 0.78, 0.85, 0.9, 0.95, 1][n], col),
        );
        fill(g, x - 66, y - 66, 132, 132);
      }
    c.save();
    c.translate(240, 335);
    c.rotate(-0.16);
    fill('#15332e', -139, -48, 278, 96);
    if (logo.naturalWidth) c.drawImage(logo, -111, -33, 64, 64);
    label('blistr', 20, 60, '#edfff8', 31);
    c.restore();
    label('S E A L E D     /     0 4', 644, 13, '#264540');
    return c.canvas;
  }
  fill('#171a1f');
  if (wild) {
    if (sun.naturalWidth) c.drawImage(sun, 0, 36, w, h - 72);
    fill(gradient(c, 0, 430, 0, 800, ['#12121700', '#151122f0']), 0, 430, w, 390);
    label('Voyage', 677, 102);
    label('J A P A N    /    0 1', 720, 19);
    if (logo.naturalWidth) c.drawImage(logo, 195, 163, 90, 90);
  } else {
    for (let i = -1; i < 10; i++) {
      c.save();
      c.translate(i * 84, 180);
      c.rotate(0.52);
      fill('#ffffff09', 0, 0, 45, 710);
      c.restore();
    }
    c.save();
    c.translate(240, 420);
    c.rotate(-0.18);
    fill('#cdff40', -149, -147, 298, 294);
    c.filter = 'brightness(.1)';
    if (logo.naturalWidth) c.drawImage(logo, -115, -113, 231, 231);
    c.restore();
    label('blistr', 697, 71);
    label('S I G N A L    /    0 1', 737, 17, '#cdff40');
    fill('#c9ff42', 0, 137, w, 3);
    label('R I P    →', 110, 16, '#cdff40', 130);
  }
  for (let i = 0; i < 2; i++) {
    const y = i ? 772 : 0;
    fill(wild ? '#ac866b' : '#242527', 0, y, w, 48);
    for (let j = 0; j < w; j += 6)
      fill(gradient(c, j, 0, j + 6, 0, ['#0008', '#fff5', '#0006']), j, y, 6, 48);
    fill(gradient(c, 0, y, 0, y + 48, ['#fff3', '#0004', '#fff4', '#0006']), 0, y, w, 48);
  }
  for (let j = 0; j < 2; j++) {
    c.save();
    if (j) {
      c.translate(w, 0);
      c.scale(-1, 1);
    }
    fill(gradient(c, 0, 0, 49, 0, ['#08080dbb', '#fff5', '#0004', '#fff2', '#0000']), 0, 48, 50, 724);
    for (let k = 0; k < 15; k++) {
      let y = 53 + k * 51,
        a = 42 + 36 * Math.sin(5 * k + j),
        d = 38 * Math.sin(k * 7.9);
      c.beginPath();
      c.moveTo(0, y);
      c.quadraticCurveTo(a, y + 6, a + 48, y + d);
      c.lineTo(0, y + 25);
      c.fillStyle = gradient(c, 0, y, 0, y + 25, ['#0004', '#fff3', '#0000']);
      c.fill();
    }
    c.restore();
  }
  return c.canvas;
}
export function wrapper(b, id, reduced) {
  sun ??= pic('art/hinode.webp');
  logo ??= pic('mark.svg');
  const c = b.querySelector('canvas').getContext('2d'),
    peel = id === 'peel',
    pulse = id === 'pulse',
    signal = id === 'signal';
  c.canvas.width = 600;
  c.canvas.height = pulse ? 600 : peel ? 790 : 940;
  let sheet,
    prize,
    color = '#ffffff',
    x = 0.5,
    y = 0.5,
    force = 0,
    aim = 0,
    p = 0,
    v = 0,
    target = 0,
    af = 0,
    previous = 0,
    burst = 0,
    px = 0.5,
    py = 0.5;

  const request = () => {
    if (!af) af = requestAnimationFrame(frame);
  };
  Promise.all([logo, sun].map((i) => i.decode().catch(() => {}))).then(() => {
    if (!pulse) sheet = print(id);
    request();
  });
  function frame(now) {
    af = 0;
    let dt = Math.max(0.01, Math.min(2, (now - previous) / 16.67));
    previous = now;
    for (let n = 0; n < 4; n++) {
      v += (((target - p) * (pulse ? 0.062 : 0.29) - v * (pulse ? 0.35 : 0.65)) * dt) / 4;
      p += (v * dt) / 4;
    }
    force += (aim - force) * (1 - Math.pow(0.55, dt));
    if (reduced.matches) {
      p = target;
      v = 0;
      force = 0;
    }
    const a = clamp(p),
      w = 480,
      h = peel ? 670 : 820;
    c.resetTransform();
    c.clearRect(0, 0, c.canvas.width, c.canvas.height);
    c.save();
    c.translate(60, 60);
    const active = b.dataset.place === 'center' && !b.closest('section')?.hidden;
    const out = burst ? clamp((now - burst - 340) / 600) : 0;
    if (pulse) {
      px += (x - px) * 0.19;
      py += (y - py) * 0.19;
      crystal(c, reduced.matches ? 0 : now, reduced.matches ? target : a, px, py, force, color, out);
    } else if (sheet) {
      c.save();
      c.beginPath();
      c.roundRect(0, 0, w, h, peel ? 30 : 8);
      c.clip();
      // The lining, common to every reward, is the only layer beneath an
      // uncommitted seal. Old prizes and rarity never leak on a partial drag.
      if (a > 0.001 && !prize?.naturalWidth) {
        c.fillStyle = gradient(c, 0, 0, w, h * 0.48, ['#313b41', '#98a6ac', '#dde6e7', '#68757e', '#26333b']);
        c.fillRect(0, 0, w, h);
        c.fillStyle = '#18252b2e';
        for (let i = 0; i < w; i += 7) c.fillRect(i, 0, 1, h);
      }
      if (prize?.naturalWidth && b.dataset.place === 'center' && (peel || a > 0.01)) {
        c.save();
        if (!peel) {
          c.translate(w / 2, signal ? 139 : 93);
          c.rotate((signal ? -0.065 : 0.065) * Math.sin(a * Math.PI));
          c.translate(-w / 2, -a * 45);
        }
        const pad = peel ? 0 : 18,
          ww = w - pad * 2,
          hh = peel ? h : 640;
        c.beginPath();
        c.roundRect(pad, 0, ww, hh, 26);
        c.clip();
        const scale = Math.max(ww / prize.naturalWidth, hh / prize.naturalHeight);
        const iw = prize.naturalWidth * scale,
          ih = prize.naturalHeight * scale;
        c.drawImage(prize, (w - iw) / 2, (hh - ih) / 2, iw, ih);
        const light = gradient(c, -w + a * w * 1.7, 0, a * w * 1.7, hh / 3, [
          '#fff0',
          '#fff0',
          '#ffffff66',
          '#fff0',
          '#fff0',
        ]);
        c.fillStyle = light;
        c.fillRect(0, 0, w, hh);
        c.lineWidth = 12;
        c.strokeStyle = color;
        c.stroke();
        c.restore();
      }
      if (peel) {
        const edge = 12 + a * 855;
        c.translate(480, 0);
        c.rotate(0.46);
        c.beginPath();
        c.rect(-950, edge, 1250, 970);
        c.clip();
        c.rotate(-0.46);
        c.translate(-480, 0);
        c.drawImage(sheet, 0, 0);
        c.translate(480, 0);
        c.rotate(0.46);
        const r = 31 + 85 * Math.sin(a * Math.PI) + force * 15;
        c.fillStyle = gradient(c, 0, edge, 0, edge + r * 1.52, [
          '#567173',
          '#bacbdb',
          '#ffffff',
          '#c3d6ce',
          '#748b92',
          '#19292b90',
          '#0000',
        ]);
        c.fillRect(-950, edge, 1250, r * 1.52);
        c.fillStyle = color;
        c.globalAlpha = clamp(a * 3);
        c.shadowBlur = 24;
        c.shadowColor = color;
        c.fillRect(-950, edge, 1250, 6);
        c.restore();
      } else {
        c.restore();
        const cut = signal ? 139 : 93;
        // Curvature local to contact and an advancing tear front.
        const seam = new Path2D();
        for (let i = 0; i < w; i += 4) {
          const u = i / w,
            contact = force * Math.exp(-32 * (u - x) ** 2);
          // A small drag should immediately lift the torn side of the seal.
          // Keep the other end attached until the tear front reaches it.
          const lift = signal ? clamp((a - u + 0.015) * 4.2) * Math.sqrt(a) : Math.min(a * 3, 1);
          const shift = (signal ? Math.max(0, a - 0.3) ** 2 * 172 : a * (315 + 34 * u)) + out * out * 690;
          const pinch = contact * 19 * (0.5 - y);
          const d = shift + (signal ? 0 : pinch);
          c.drawImage(sheet, i, cut, 4, h - cut, i, cut + d, 4.35, h - cut - (signal ? 0 : contact * 15));
          const bend = lift * (signal ? 57 + 18 * (1 - u) : 50 + 7 * Math.sin(4 * u)) + out * (125 + 220 * u);
          c.globalAlpha = signal ? 1 - out : 1 - a;
          c.drawImage(sheet, i, 0, 4, cut, i, (signal ? 0 : pinch) - bend, 4.35, cut);
          c.globalAlpha = 1;
          if (lift > 0.01) {
            seam.rect(i, cut + d - 3, 4.4, 6);
            c.fillStyle = color;
            c.globalAlpha = lift;
            c.fillRect(i, cut + d - 3, 4.4, 6);
            c.globalAlpha = 1;
          }
        }
        if (a > 0.01) {
          c.save();
          c.fillStyle = color;
          c.globalAlpha = clamp(a * 1.6);
          c.shadowBlur = 14;
          c.shadowColor = color;
          c.fill(seam);
          c.restore();
        }
      }
      c.globalCompositeOperation = 'source-atop';
      const spot = x * w + (a - 0.5) * 140;
      c.fillStyle = gradient(c, spot - 135, 0, spot + 110, 80, ['#0000', '#fff1', '#ffffff38', '#0000']);
      c.fillRect(-60, -60, 600, 940);
      if (force > 0.01) {
        const g = c.createRadialGradient(x * w, y * h, 0, x * w, y * h, 130);
        g.addColorStop(0, '#0006');
        g.addColorStop(0.38, '#fff5');
        g.addColorStop(1, '#fff0');
        c.globalAlpha = force;
        c.fillStyle = g;
        c.fillRect(0, 0, w, h);
      }
    }
    c.restore();
    if (
      !reduced.matches &&
      b.isConnected &&
      ((active && (pulse || burst) && out < 1) ||
        Math.abs(target - p) + Math.abs(v) + Math.abs(force - aim) > 0.002)
    )
      request();
  }
  return {
    setPrize(src, tint) {
      color = tint;
      prize = pic(src);
      prize.onload = request;
      request();
    },
    tint(tone) {
      color = tone;
      request();
    },
    progress(f, manual = false) {
      target = f;
      if (manual) {
        p = f;
        v = 0;
      }
      request();
    },
    touch(u, t, f) {
      x = clamp(u);
      y = clamp(t);
      aim = f;
      request();
    },
    burst() {
      burst = performance.now();
      request();
    },
    reset() {
      prize = null;
      color = '#ffffff';
      burst = 0;
      px = py = 0.5;
      target = p = v = aim = force = 0;
      x = y = 0.5;
      request();
    },
  };
}
