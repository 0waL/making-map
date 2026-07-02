// Seeded PRNG (mulberry32) and classic 2D Perlin/fBm noise.

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class PerlinNoise2D {
  constructor(seed = 1) {
    const rand = mulberry32(seed);
    const p = new Uint8Array(256);
    for (let i = 0; i < 256; i++) p[i] = i;
    for (let i = 255; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      const tmp = p[i];
      p[i] = p[j];
      p[j] = tmp;
    }
    this.perm = new Uint8Array(512);
    for (let i = 0; i < 512; i++) this.perm[i] = p[i & 255];
  }

  static fade(t) {
    return t * t * t * (t * (t * 6 - 15) + 10);
  }

  static lerp(t, a, b) {
    return a + t * (b - a);
  }

  static grad(hash, x, y) {
    const h = hash & 7;
    const u = h < 4 ? x : y;
    const v = h < 4 ? y : x;
    return (h & 1 ? -u : u) + (h & 2 ? -2 * v : 2 * v);
  }

  // Raw gradient noise, roughly in [-1, 1].
  noise(x, y) {
    const X = Math.floor(x) & 255;
    const Y = Math.floor(y) & 255;
    x -= Math.floor(x);
    y -= Math.floor(y);
    const u = PerlinNoise2D.fade(x);
    const v = PerlinNoise2D.fade(y);
    const perm = this.perm;
    const aa = perm[X + perm[Y]];
    const ab = perm[X + perm[Y + 1]];
    const ba = perm[X + 1 + perm[Y]];
    const bb = perm[X + 1 + perm[Y + 1]];
    const x1 = PerlinNoise2D.lerp(u, PerlinNoise2D.grad(aa, x, y), PerlinNoise2D.grad(ba, x - 1, y));
    const x2 = PerlinNoise2D.lerp(u, PerlinNoise2D.grad(ab, x, y - 1), PerlinNoise2D.grad(bb, x - 1, y - 1));
    return PerlinNoise2D.lerp(v, x1, x2);
  }

  // Fractal Brownian motion: f(x,y) = sum(amplitude_i * noise(freq_i * x, freq_i * y)), normalized to [-1, 1].
  fbm(x, y, { octaves = 4, persistence = 0.5, lacunarity = 2, scale = 0.08 } = {}) {
    let amplitude = 1;
    let frequency = 1;
    let sum = 0;
    let maxAmp = 0;
    for (let i = 0; i < octaves; i++) {
      sum += this.noise(x * scale * frequency, y * scale * frequency) * amplitude;
      maxAmp += amplitude;
      amplitude *= persistence;
      frequency *= lacunarity;
    }
    return maxAmp > 0 ? sum / maxAmp : 0;
  }
}
