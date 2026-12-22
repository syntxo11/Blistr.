// Faceted solid. Right-handed object space, camera on positive Z.
// Each arm is a separate sector so that it can separate on the last beat.
const { sin, cos, PI, pow } = Math,
  TAU = 2 * PI;
const sat = (x) => Math.max(0, Math.min(x, 1));
const sub = (a, b) => a.map((v, i) => v - b[i]);
const cross = ([x, y, z], [u, v, w]) => [y * w - z * v, z * u - x * w, x * v - y * u];
function unit(a) {
  const l = Math.hypot(...a) || 1;
  return a.map((v) => v / l);
}
export function cut() {
  const faces = [];
  const edge = (i, r, z) => {
    const a = (i * PI) / 4,
      d = r * (i % 2 ? 0.457 : 1);
    return [d * cos(a), d * sin(a), z];
  };
  for (let i = 0; i < 8; i++) {
    const group = Math.floor((i + 1) / 2) % 4;
    function add(points, metal, band) {
      faces.push({ points, metal, group, band });
    }
    const wall = (r, z, R, Z, metal, band, flip = false) => {
      const a = edge(i, r, z),
        b = edge(i + 1, r, z),
        c = edge(i + 1, R, Z),
        d = edge(i, R, Z);
      for (const tri of [
        [a, b, c],
        [a, c, d],
      ])
        add(flip ? tri.reverse() : tri, metal, band);
    };
    wall(207, -21, 207, 21, true, 0);
    for (const s of [-1, 1]) {
      const w = (r, z, R, Z, m, k) => wall(r, z * s, R, Z * s, m, k, s < 0);
      w(207, 21, 195, 34, true, 1);
      w(195, 34, 173, 32, true, 2);
      w(173, 32, 166, 25, true, 3);
      w(166, 25, 122, 56, false, 4);
      w(122, 56, 82, 69, false, 5);
      w(82, 69, 72, 76, true, 6);
      w(72, 76, 59, 75, true, 7);
      const tri = [edge(i, 59, 75 * s), edge(i + 1, 59, 75 * s), [0, 0, 103 * s]];
      add(s < 0 ? tri.reverse() : tri, false, 8);
    }
  }
  return faces;
}
const solid = cut();
export function rotate([x, y, z], a, b, c) {
  const X = x * cos(b) + z * sin(b),
    Z = z * cos(b) - x * sin(b);
  const Y = y * cos(a) - Z * sin(a);
  return [X * cos(c) - Y * sin(c), Y * cos(c) + X * sin(c), Z * cos(a) + y * sin(a)];
}
const rgb = (hex) =>
  [1, 3, 5].map((i) => parseInt(hex.length === 4 ? hex[(i + 1) / 2].repeat(2) : hex.slice(i, i + 2), 16));
function mix(a, b, x) {
  return a.map((v, i) => v + (b[i] - v) * sat(x));
}
const css = (a) => 'rgb(' + a.map(Math.round).join(',') + ')';
const white = [255, 255, 255],
  gold = [255, 189, 78];
function shade(n, metal, base, k) {
  const [x, y, z] = n,
    f = 1 - z;
  const broad = sat(0.49 - x * 0.48 - y * 0.61 + z * 0.13);
  const sky = pow(sat(0.95 - Math.abs(x * 0.48 + y * 0.84 + 0.22)), 6);
  const key = pow(sat(-x * 0.41 - y * 0.31 + z * 0.858), 30);
  const edge = pow(sat(0.84 * x + 0.45 * y + 0.3 * z), 12);
  let tone = metal ? mix([64, 24, 16], gold, broad) : mix([24, 9, 65], base, broad * 0.82);
  if (!metal)
    tone = mix(tone, k === 8 ? white : [61, 234, 255], k === 8 ? 0.35 : 0.24 + 0.24 * sin(9 * x + 3 * y));
  const bright = mix(tone, white, 0.1 + sky * 0.75 + key * 0.99 + edge * 0.86 + f * f * 0.38);
  return [css(mix(tone, [13, 6, 40], 0.32)), css(bright), css(mix(bright, white, metal ? 0.55 : 0.31))];
}
function flare(c, x, y, r, color) {
  c.save();
  c.translate(x, y);
  c.fillStyle = color;
  c.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i * PI) / 4,
      l = i % 2 ? r * 0.18 : r;
    c.lineTo(cos(a) * l, sin(a) * l * 1.35);
  }
  c.closePath();
  c.fill();
  c.restore();
}
export function crystal(c, now, a, x, y, pressure, tint, out) {
  const t = now * 0.001,
    escape = out * out;
  const pitch = 0.19 * Math.cos(t * 1.6) + 0.14 + (y - 0.5) * 1.25;
  const yaw = 0.48 * sin(t * 1.28) + a * 4 * PI + (x - 0.5) * 1.9 + out * 2.7;
  const roll = 0.17 * sin(t * 0.94) + a * PI * 0.5 + escape * 0.84;
  const size = (1 - 0.15 * pressure + 0.09 * a) * (1 - 0.12 * out);
  const base = mix([162, 112, 255], rgb(tint), sat(a * 2.2));
  const faces = [];
  c.save();
  c.translate(240, 240 + sin(t * 1.9) * 9);
  c.scale(size, size);
  const glow = c.createRadialGradient(0, 0, 4, 0, 0, 243);
  glow.addColorStop(0, css(base));
  glow.addColorStop(1, 'transparent');
  c.globalAlpha = 0.35 + 0.26 * a;
  c.fillStyle = glow;
  c.fillRect(-245, -245, 490, 490);
  c.globalAlpha = 1;
  for (const { points, metal, group, band } of solid) {
    const tri = points.map((pt) => {
      const [u, v, w] = rotate(pt, pitch, yaw, roll);
      const phi = (group * PI) / 2 + roll;
      return [u + escape * cos(phi) * 310, v + escape * sin(phi) * 310, w];
    });
    const [A, B, C] = tri,
      n = unit(cross(sub(B, A), sub(C, A)));
    if (n[2] * 880 < n[0] * A[0] + n[1] * A[1] + n[2] * A[2]) continue;
    const xy = tri.map(([u, v, w]) => [(u * 880) / (880 - w), (v * 880) / (880 - w)]);
    faces.push({ xy, n, metal, band, z: A[2] + B[2] + C[2] });
  }
  faces.sort((a, b) => a.z - b.z);
  for (const { xy, n, metal, band } of faces) {
    const [A, B, C] = xy,
      [lo, hi, rim] = shade(n, metal, base, band);
    const g = c.createLinearGradient(...A, ...C);
    g.addColorStop(0, lo);
    g.addColorStop(0.76, hi);
    g.addColorStop(1, rim);
    c.beginPath();
    c.moveTo(...A);
    c.lineTo(...B);
    c.lineTo(...C);
    c.closePath();
    c.fillStyle = g;
    c.fill();
    c.strokeStyle = g;
    c.lineWidth = 1.1;
    c.stroke();
    c.strokeStyle = metal ? '#fff5ce77' : '#f3ffff4a';
    c.lineWidth = 0.65;
    c.stroke();
  }
  for (let i = 0; i < 24; i++) {
    const angle = i * 2.4 + t * (i % 2 ? 0.32 : -0.24),
      r = 148 + (76 * (i % 7)) / 6 + out * 90;
    c.globalAlpha = pow(0.5 + 0.5 * sin(i * 3.1 + t * 2.5), 2);
    flare(c, r * cos(angle), r * sin(angle), i % 4 ? 2 : 6, i % 2 ? '#ffedb5' : '#e0eaff');
  }
  c.restore();
}
