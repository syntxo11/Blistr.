// Horizontal local coordinates. Bake the pigment, fill and normal field once.
// During a drag share one lit raster between all occupied pockets.
const { abs, min, max, sqrt, floor } = Math;
const sat = (x) => min(1, max(0, x));
const mix = (a, b, t) => a + (b - a) * t;
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const falloff = Float32Array.from({ length: 1025 }, (_, i) => Math.exp(-i / 128));
const beam = (x) => falloff[min(1024, floor(x * 128))];
const sq = (x) => x * x;
function noise(i, j) {
  let t = Math.imul(i, 374761393) + Math.imul(j, 668265263);
  t = Math.imul(t ^ (t >>> 13), 1274126177);
  return ((t ^ (t >>> 16)) >>> 0) / 4294967296;
}
// The straight central section varies from a sphere to a long caplet.
// The two shells of a hard capsule overlap by a small, rounded lip.
const middle = {
  chalk: 0,
  sugar: 0,
  layers: 0,
  film: 0.55,
  pressed: 0.25,
  almond: 0,
  solid: 0.565,
  beads: 0.515,
  powder: 0.47,
  gel: 0.035,
  oil: 0.46,
  pearl: 0,
  milky: 0.15,
};
const finishes = {
  gel: [0.76, 0.75, 0.845],
  oil: [0.88, 0.93, 0.76],
  pearl: [0.82, 0.8, 0.87],
  milky: [0.59, 0.08, 1],
  beads: [0.68, 0.04, 1],
  powder: [0.58, 0.025, 1],
  solid: [0.38, 0, 1],
  film: [0.27, 0, 1],
  almond: [0.35, 0, 1],
  sugar: [0.51, 0, 1],
  pressed: [0.065, 0, 1],
  chalk: [0.033, 0, 1],
  layers: [0.1, 0, 1],
};
const cache = new Map();
export function raster(f, hex, secondary, n) {
  const profile = f.profile,
    ratio = f.width / f.length,
    w = n,
    h = Math.round(w * ratio);
  const [gloss, transmission, opacity] = finishes[profile];
  const gel = f.family === 3,
    cap = f.seat === 'capsule',
    oil = profile === 'oil',
    pearl = profile === 'pearl';
  const pressed = profile === 'pressed',
    chalk = profile === 'chalk',
    layers = profile === 'layers';
  const flat = middle[profile],
    tint = rgb(hex),
    ivory = rgb(secondary || '#f5f2e7');
  // A warm liquid should retain its amber edge, but the glass itself
  // must not turn a blue or neutral fill green.
  const warm = sat((tint[0] - tint[2] - 15) / 75);
  const transmissionTint = (oil ? [1.21, 1.08, 0.64] : pearl ? [1.04, 0.87, 0.88] : [1.13, 1.065, 0.97]).map(
    (gain) => mix(1.075, gain, warm),
  );
  const base = new Uint8ClampedArray(w * h * 4),
    normals = new Float32Array(w * h * 3);
  // One packed sheet of fine, differently sized pellets inside the clear body.
  // Positions stay in tablet space at either canvas resolution and during tilt.
  const pellets = profile === 'beads' ? makePellets(w, h) : null;
  for (let j = 0, k = 0, p = 0; j < h; j++)
    for (let i = 0; i < w; i++, k += 4, p += 3) {
      const x = ((i + 0.5) * 2) / w - 1,
        y = ((j + 0.5) * 2) / h - 1;
      const joint = x - 0.042 + 0.051 * y * y;
      const lower = cap && joint > 0,
        diameter = lower ? 0.936 : 1;
      const side = lower ? 1 - (1 - flat) * diameter : flat;
      const u = Math.sign(x) * max(0, (abs(x) - side) / (1 - side));
      const v = y / diameter,
        r2 = u * u + v * v;
      if (r2 >= 1) continue;
      const r = sqrt(r2),
        z = sqrt(1 - r2),
        edge = 1 - z;
      const aa = sat((1 - r) * h * 0.5);
      const a = (u * ratio) / (1 - side),
        b = v,
        inv = 1 / sqrt(a * a + b * b + z * z);
      const nx = a * inv,
        ny = b * inv,
        nz = z * inv;
      normals[p] = nx;
      normals[p + 1] = ny;
      normals[p + 2] = nz;
      const grain = noise(i, j) - 0.5;
      let alpha = 1;
      if (gel) {
        // The centre looks through a longer optical path than the edge. A thin
        // coloured wall and an inner return of transmitted light sit below the
        // specular reflection. Air bubbles and printed dots are intentionally absent.
        const density = oil ? 1.24 : pearl ? 1.36 : profile === 'milky' ? 0.12 : 0.91;
        const back = beam(sq((z - 0.62) / 0.31)) * sat(0.57 - 0.53 * ny - 0.35 * nx);
        const shade =
          0.955 +
          0.067 * v -
          0.018 * nx -
          0.28 * edge ** 3 -
          0.155 * beam(sq((z - 0.33) / 0.115)) -
          0.19 * transmission * back;
        const wall = beam(sq((z - 0.215) / 0.063));
        const meniscus = beam(sq((z - 0.43) / 0.053));
        const shoulder = beam(sq((z - 0.62) / 0.26)) * (0.48 + 0.38 * ny + 0.19 * nx);
        const bounce = transmission * (0.19 * wall + 0.3 * shoulder + 0.24 * meniscus * sat(0.58 + ny));
        const light = sat(0.71 * nz - 0.16 * nx - 0.43 * ny);
        const matte = 0.82 + 0.21 * light - 0.08 * edge;
        for (let c = 0; c < 3; c++) {
          const ink = tint[c];
          const dye = ink / 255;
          const absorb = Math.pow(dye, 0.65 + density * (0.38 + 0.96 * z));
          const body = min(255, 255 * absorb * transmissionTint[c]);
          const milk = ink * matte + 4;
          const value = mix(milk, body * shade, transmission);
          base[k + c] = mix(value, 247, bounce) + grain * 1.6;
        }
        alpha = opacity + (1 - opacity) * edge - 0.13 * transmission * beam(sq((z - 0.71) / 0.21));
        // A plump, gently curved body between the sealed ends of the long softgel.
        if (oil) {
          const curve = 0.24 * x * (1 - abs(u));
          const a = nx + curve,
            inv = 1 / sqrt(a * a + ny * ny + nz * nz);
          normals[p] = a * inv;
          normals[p + 1] = ny * inv;
          normals[p + 2] = nz * inv;
        }
      } else if (cap) {
        const lip = beam(sq((joint - 0.013) / 0.021)),
          shine = beam(sq((joint + 0.014) / 0.016));
        const face = 0.845 + 0.165 * nz - 0.088 * ny - 0.054 * nx - 0.1 * edge * edge;
        const powder = profile === 'powder',
          bead = profile === 'beads';
        const clear = powder || (bead && lower);
        const powderLevel = y + 0.66 + 0.095 * x + 0.018 * noise(i >> 2, 33);
        const clearWall = sat((1 - z) * 1.58);
        for (let c = 0; c < 3; c++) {
          let ink = lower && !clear ? mix(tint[c], ivory[c], 0.09) : tint[c];
          if (clear) {
            const under = powder ? tint[c] + grain * 23.5 : pellets[k + c];
            const occupied = powder ? sat(powderLevel * 47) * sat((z - 0.29) * 24) : sat((z - 0.3) * 30);
            const shell = mix([185, 202, 201][c], tint[c], 0.25);
            ink = mix(shell, under, occupied * (1 - 0.38 * clearWall));
            ink += 24 * beam(sq((z - 0.32) / 0.065)) - 20 * edge ** 3;
            alpha = 0.64 + 0.36 * occupied + 0.25 * edge;
          }
          base[k + c] = ink * (face - 0.155 * lip) + 23 * shine + grain * 1.2;
        }
      } else {
        const diffuse = sat(0.78 * nz - 0.23 * nx - 0.43 * ny);
        const bevel = sat((r - 0.845) / 0.155);
        const tablet = chalk || pressed || layers;
        const face = tablet
          ? 1.013 -
            0.032 * r -
            0.023 * v -
            0.013 * u -
            0.115 * bevel -
            0.105 * edge * edge -
            0.1 * bevel * (0.76 * ny + 0.28 * nx)
          : 0.817 + 0.225 * diffuse - 0.068 * edge;
        const powder = noise(floor((i * 120) / w), floor((j * 120) / w)) - 0.5;
        const speck = noise(floor((x + 0.005 * powder) * 53), floor((y + 0.015 * grain) * ratio * 53));
        const graininess = tablet ? grain * 13 + powder * 9 : grain * 2;
        const fleck = pressed
          ? speck > 0.91
            ? -48 * speck
            : speck < 0.1
              ? 29
              : 0
          : chalk && speck > 0.964
            ? -22
            : 0;
        const seam = sat(0.5 + (sqrt(x * x + sq((y + 0.128) / 0.86)) - 0.94) * 65);
        for (let c = 0; c < 3; c++) {
          const dye = layers
            ? mix(ivory[c], tint[c], seam)
            : pressed
              ? mix(tint[c], ivory[c], 0.46)
              : tint[c];
          base[k + c] = dye * face + graininess + fleck + (tablet ? 5 * beam(sq((r - 0.857) / 0.028)) : 0);
        }
      }
      base[k + 3] = 255 * aa * min(1, alpha);
    }
  return { base, normals, w, h, gloss, transmission, cap, oil, warm };
}
function makePellets(w, h) {
  const a = new Uint8ClampedArray(w * h * 4);
  const inks = [
    [242, 237, 213],
    [225, 193, 142],
    [242, 236, 221],
    [248, 247, 237],
    [195, 212, 214],
  ];
  // Jitter a close-packed bed. Each sphere shades independently inside the shell.
  for (let row = -1; row <= 16; row++)
    for (let col = -1; col < 16; col++) {
      const seed = noise(col + 3, row + 9);
      const x = w * 0.44 + h * ((col + 0.5 * (row & 1)) * 0.081 + 0.019 * seed);
      const y = h * (0.071 * row + 0.016 * noise(row + 20, col + 3));
      const radius = h * (0.039 + 0.007 * noise(col + 3, row + 8));
      const ink = inks[floor(seed * inks.length)];
      for (let j = max(0, floor(y - radius - 1)); j < min(h, y + radius + 1); j++) {
        for (let i = max(0, floor(x - radius - 1)); i < min(w, x + radius + 1); i++) {
          const u = (i + 0.5 - x) / radius,
            v = (j + 0.5 - y) / radius,
            d = sq(u) + sq(v);
          if (d > 1.18) continue;
          const z = sqrt(max(0, 1 - d));
          const k = 4 * (i + w * j),
            light = 0.72 + 0.31 * z - 0.1 * u - 0.16 * v;
          for (let c = 0; c < 3; c++) a[k + c] = ink[c] * light;
        }
      }
    }
  for (let k = 0; k < a.length; k += 4)
    if (!a[k]) {
      a[k] = 147;
      a[k + 1] = 137;
      a[k + 2] = 122;
    }
  return a;
}
// Two strip lights and soft fill. Compute in normal space so the bright
// region follows the shoulders of the shell as the view rotates.
export function light(tile, out, tx = 0, ty = 0) {
  const { base, normals, gloss, transmission, cap, oil, warm } = tile;
  const ax = -0.226 - tx * 0.22,
    ay = -0.628 + ty * 0.216;
  const width = cap ? 0.37 : 0.34,
    blueLoss = warm * (oil ? 0.64 : 0.2);
  for (let p = 0, k = 0; k < out.length; k += 4, p += 3) {
    if (!base[k + 3]) {
      out[k + 3] = 0;
      continue;
    }
    const x = normals[p],
      y = normals[p + 1],
      z = normals[p + 2];
    const dx = x - ax,
      dy = y - ay - 0.16 * dx * dx;
    const soft = beam(sq(dx / 0.49) + sq(dy / 0.273));
    const edge = beam(sq((z - 0.27) / 0.064));
    const key = beam(sq(dx / width) ** 2 + sq(dy / (oil ? 0.059 : 0.078)));
    const strip = beam(sq((x - 0.48 + tx * 0.28) / 0.46) + sq((y - 0.61 - ty * 0.16) / 0.068));
    const returnLight =
      beam(sq((z - 0.58 + ty * 0.11 - tx * 0.13 * x) / (oil ? 0.078 : 0.101))) *
      sat(0.4 + 0.46 * y + 0.21 * x);
    const fresnel = beam(sq((z - 0.14) / 0.14));
    const reflected =
      gloss * (0.31 * soft + 0.83 * key + 0.32 * strip + 0.36 * edge * sat(-y - x * 0.6) + 0.17 * fresnel);
    const through = transmission * (oil ? 0.58 : 0.46) * returnLight;
    const g = sat(reflected + through);
    out[k] = mix(base[k], 255, g);
    out[k + 1] = mix(base[k + 1], 254, g);
    out[k + 2] = mix(base[k + 2], 253, g - through * blueLoss);
    out[k + 3] = mix(base[k + 3], min(255, 1.45 * base[k + 3]), g);
  }
}
// Cache by geometry and pigment, never by tilt. Limit retained pixel buffers
// to the active gallery plus a few macro/pack surfaces.
let bytes = 0;
export function master(f, hex, secondary, n = 160, tx = 0, ty = 0) {
  const key = [f.id, hex, secondary, n].join('/');
  let entry = cache.get(key);
  if (!entry) {
    const tile = raster(f, hex, secondary, n),
      canvas = document.createElement('canvas');
    canvas.width = n;
    canvas.height = tile.h;
    const ctx = canvas.getContext('2d'),
      image = ctx.createImageData(n, tile.h);
    const size = tile.w * tile.h * 24;
    while (cache.size && bytes + size > 12 * 1024 * 1024) {
      const old = cache.keys().next().value;
      bytes -= cache.get(old).size;
      cache.delete(old);
    }
    bytes += size;
    entry = { tile, canvas, ctx, image, size };
  } else cache.delete(key);
  cache.set(key, entry);
  if (entry.x !== tx || entry.y !== ty) {
    light(entry.tile, entry.image.data, tx, ty);
    entry.ctx.putImageData(entry.image, 0, 0);
    entry.x = tx;
    entry.y = ty;
  }
  return entry.canvas;
}

// One shared lit texture, copied into the existing cells without encoding a URL.
export function stamp(art, source) {
  const c = art.getContext('2d');
  c.globalCompositeOperation = 'copy';
  c.drawImage(source, 0, 0, art.width, art.height);
}
