/**
 * A photograph, engraved: a portal's cover becomes its drawing, in two inks
 * on a clear ground. Arithmetic on pixels and nothing else, with no import,
 * so the studio can run it in a web worker.
 *
 * How it is drawn. The photograph is made even and soft. Level lines are bent
 * over its light as over hills, so they go round what is in it. Each line
 * swells where it is dark and thins to nothing where it is light, the darkest
 * places close up, and on paper a second set crosses the shadows. At the edge
 * the lines run out one by one.
 *
 * On a dark ground it is drawn the other way round: the ink is the light.
 */

export type Rgb = readonly [red: number, green: number, blue: number];

export interface EngravingInks {
  /** The ground it will stand on. Not drawn: the drawing's ground is clear. */
  bare: Rgb;
  /** A line, and what it deepens to where it is closest (0 to 255 each). */
  line: Rgb;
  deep: Rgb;
}

export interface EngraveOptions {
  ground: 'paper' | 'dark';
  inks: EngravingInks;
}

/** So many lines from top to bottom, whatever the picture's size. */
const LINES = 104;

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (v: number, low = 0, high = 1) =>
  Math.min(high, Math.max(low, v));
/** 0 below `a`, 1 above `b`, and an easy curve between. */
const step = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
/** Always the same "chance", 0 to 1, for the same number. */
const chance = (n: number) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};
/** A slow, uneven wave, -0.5 to 0.5: a hand's drift. */
const wave = (t: number, seed: number) => {
  const i = Math.floor(t);
  const f = t - i;
  const eased = f * f * (3 - 2 * f);
  return mix(chance(i + seed * 57), chance(i + 1 + seed * 57), eased) - 0.5;
};

/** Three box passes: as good as a soft blur, at one cost for any radius. */
function blur(
  source: Float32Array,
  width: number,
  height: number,
  radius: number
): Float32Array {
  const down = Float32Array.from(source);
  const across = new Float32Array(width * height);
  const span = 2 * radius + 1;
  for (let pass = 0; pass < 3; pass++) {
    for (let y = 0; y < height; y++) {
      const row = y * width;
      let sum = 0;
      for (let x = -radius; x <= radius; x++) {
        sum += down[row + clamp(x, 0, width - 1)];
      }
      for (let x = 0; x < width; x++) {
        across[row + x] = sum / span;
        sum +=
          down[row + Math.min(width - 1, x + radius + 1)] -
          down[row + Math.max(0, x - radius)];
      }
    }
    for (let x = 0; x < width; x++) {
      let sum = 0;
      for (let y = -radius; y <= radius; y++) {
        sum += across[clamp(y, 0, height - 1) * width + x];
      }
      for (let y = 0; y < height; y++) {
        down[y * width + x] = sum / span;
        sum +=
          across[Math.min(height - 1, y + radius + 1) * width + x] -
          across[Math.max(0, y - radius) * width + x];
      }
    }
  }
  return down;
}

/** The photograph's light, 0 to 1, stretched and evened. */
function evenLight(
  rgb: ArrayLike<number>,
  width: number,
  height: number
): Float32Array {
  const count = width * height;
  const light = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    light[i] =
      (rgb[i * 3] * 0.3 + rgb[i * 3 + 1] * 0.59 + rgb[i * 3 + 2] * 0.11) / 255;
  }

  // From its own darkest to its own lightest, a few strays aside.
  const tally = new Uint32Array(256);
  for (const v of light) tally[(v * 255) | 0]++;
  const quantile = (q: number) => {
    let sum = 0;
    for (let i = 0; i < 256; i++) {
      sum += tally[i];
      if (sum >= q * count) return i / 255;
    }
    return 1;
  };
  const low = quantile(0.02);
  const high = Math.max(low + 0.12, quantile(0.985));
  for (let i = 0; i < count; i++) {
    light[i] = clamp((light[i] - low) / (high - low));
  }

  // Then each part against what is round it, so a murky photograph still has
  // shape, and the whole towards a middle light.
  const around = blur(light, width, height, Math.round(width / 9));
  const mean = light.reduce((sum, v) => sum + v, 0) / count;
  const lift = Math.log(0.5) / Math.log(clamp(mean, 0.12, 0.8));
  const even = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    even[i] = clamp(
      light[i] ** mix(1, lift, 0.75) + (light[i] - around[i]) * 0.55
    );
  }
  return even;
}

/**
 * Engrave a picture.
 *
 * @param rgb - Its pixels, three numbers each (0 to 255), row by row.
 * @returns RGBA pixels of the same size, as `ImageData` takes them. Draw it
 *   at twice the size it is kept at and bring it down: the lines are fine.
 */
export function engrave(
  rgb: ArrayLike<number>,
  width: number,
  height: number,
  { ground, inks }: EngraveOptions
): Uint8ClampedArray<ArrayBuffer> {
  const count = width * height;
  const gap = height / LINES;
  const dark = ground === 'dark';
  const even = evenLight(rgb, width, height);
  const fine = blur(even, width, height, Math.max(1, Math.round(gap * 0.2)));
  const hill = blur(even, width, height, Math.round(gap * 1.5));

  // A photograph that is mostly white keeps a hairline everywhere, or it
  // would be an empty box.
  const pale = fine.reduce((n, v) => n + (v > 0.86 ? 1 : 0), 0) / count;
  const least = dark ? 0 : step(0.3, 0.55, pale) * 0.13;

  // Whole numbers, cut and not rounded, then handed over as they are.
  const out = new Uint8Array(count * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      const light = dark ? 1 - fine[i] : fine[i];
      const u = x / width;
      const v = y / height;

      // The lines, bent over the light: which one this is, and how far from
      // its middle (0) towards the next (1).
      const at =
        (y +
          hill[i] * gap * 6.5 +
          wave(x / (gap * 9), 1) * gap * 0.9 +
          wave(x / (gap * 2.3), 2) * gap * 0.22) /
        gap;
      const line = Math.floor(at);
      const off = Math.abs(at - line - 0.5) * 2;
      const swell = 1 + wave(x / (gap * 3.1) + line * 7.3, 3) * 0.42;
      const want =
        clamp((1 - light) * (dark ? 0.93 : 1.13) - 0.05, least) * swell;
      let ink = step(0, 0.26, want - off + 0.02);

      // A second set across the shadows.
      if (light < 0.4 && !dark) {
        const cross = (x * 0.62 + y * 0.79 - hill[i] * gap * 5) / (gap * 0.94);
        const away = Math.abs(cross - Math.floor(cross) - 0.5) * 2;
        ink = Math.max(ink, step(0, 0.3, (0.4 - light) * 1.9 - away) * 0.95);
      }

      // The edge: the lines run out one by one, no two at the same place, and
      // each thins before it stops, as a pen lifts.
      const side = Math.min(u, 1 - u) * width;
      const top = Math.min(v, 1 - v) * height;
      const run =
        (0.35 + chance(line * 3.7 + (u < 0.5 ? 0 : 91))) * width * 0.085;
      const reach =
        height *
        (0.035 + 0.075 * (wave(x / (gap * 6), v < 0.5 ? 5 : 77) + 0.5));
      const rim =
        step(run * 0.55, run * 1.25, side) *
        step(reach * 0.35, reach * 1.3, top + (hill[i] - 0.5) * gap * 2);
      ink *= step(0, 0.45, rim - off * 0.55);

      const deepened = dark
        ? step(0.3, 0.95, want) * 0.8
        : step(0.72, 0.98, want) * 0.88;
      for (let k = 0; k < 3; k++) {
        out[i * 4 + k] = mix(inks.line[k], inks.deep[k], deepened);
      }
      out[i * 4 + 3] = clamp(ink) * 255;
    }
  }
  return new Uint8ClampedArray(out.buffer);
}
