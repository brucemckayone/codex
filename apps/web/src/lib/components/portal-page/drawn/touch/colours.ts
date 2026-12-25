/**
 * Every colour of "Where you touch", from the brand's pair. The place is the
 * ground (cream), the wall is earth in the colour of the words (red), and the
 * dark is made from that earth. The dawn has the brand's own lights, stays
 * low, and happens once. Linear light throughout: the shader adds light to
 * these. PURE, so the server writes the wall's colour into the page.
 */
import type { DrawnBrand } from '../brand';

export type Rgb = readonly [number, number, number];

const lin = (v: number): number =>
  v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
const gam = (v: number): number =>
  v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055;
const each = (c: Rgb, f: (v: number, i: number) => number): Rgb => [
  f(c[0], 0),
  f(c[1], 1),
  f(c[2], 2),
];

export const rgb = (hex: string): Rgb =>
  each([1, 3, 5], (at) =>
    lin(Number.parseInt(hex.slice(at, at + 2), 16) / 255)
  );
export const hex = (c: Rgb): string =>
  `#${c
    .map((v) =>
      Math.round(255 * gam(Math.min(1, Math.max(0, v))))
        .toString(16)
        .padStart(2, '0')
    )
    .join('')}`;
export const lum = (c: Rgb): number =>
  0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
export const mixed = (a: Rgb, b: Rgb, k: number): Rgb =>
  each(a, (v, i) => v + ((b[i] ?? v) - v) * k);
export const scaled = (c: Rgb, k: number): Rgb => each(c, (v) => v * k);

/** Lightness, colourfulness and hue, as the eye has them (OKLCH). */
function lch([r, g, b]: Rgb): Rgb {
  const l = Math.cbrt(0.4122 * r + 0.5363 * g + 0.0815 * b);
  const m = Math.cbrt(0.2119 * r + 0.6807 * g + 0.1074 * b);
  const s = Math.cbrt(0.0883 * r + 0.2817 * g + 0.63 * b);
  const a = 1.978 * l - 2.4286 * m + 0.4506 * s;
  const k = 0.0259 * l + 0.7828 * m - 0.8087 * s;
  return [
    0.2105 * l + 0.7936 * m - 0.0041 * s,
    Math.hypot(a, k),
    Math.atan2(k, a),
  ];
}
/** Back again. A colour no screen can show is held above nothing, or it would turn to magenta when light is added to it. */
function from(L: number, C: number, h: number): Rgb {
  const a = C * Math.cos(h);
  const b = C * Math.sin(h);
  const l = (L + 0.3963 * a + 0.2158 * b) ** 3;
  const m = (L - 0.1056 * a - 0.0639 * b) ** 3;
  const s = (L - 0.0895 * a - 1.2915 * b) ** 3;
  return each(
    [
      4.0767 * l - 3.3077 * m + 0.231 * s,
      -1.2684 * l + 2.6098 * m - 0.3413 * s,
      -0.0042 * l - 0.7034 * m + 1.7076 * s,
    ],
    (v) => Math.max(0.0004, v)
  );
}
/** Only what a colour does to light, not how bright it is. */
const even = (c: Rgb): Rgb => scaled(c, 1 / lum(c));

export interface TouchColours {
  /** The wall, by how deep in it is: 0 in daylight, 1 at the lowest point. */
  wall: (deep: number) => Rgb;
  paper: Rgb;
  words: Rgb;
  ink: Rgb;
  low: Rgb;
  mid: Rgb;
  high: Rgb;
  /** What this earth does to white light. */
  clay: Rgb;
  leaf: Rgb;
  /** What the tree is drawn in: the darker red, and at the end the full one. */
  drawn: Rgb;
  full: Rgb;
  /** The dawn: low, middle, high. */
  lights: readonly [Rgb, Rgb, Rgb];
}

export function touchColours(brand: DrawnBrand): TouchColours {
  const paper = rgb(brand.paper);
  const words = rgb(brand.words);
  const [, c, h] = lch(words);
  const warm = (k: number) => Math.min(k, c * 0.75);
  const [a, b, d] = brand.lights
    .map((light) => lch(rgb(light)))
    .sort((x, y) => y[0] - x[0]) as [Rgb, Rgb, Rgb];
  return {
    wall: (deep) =>
      from(
        0.425 - 0.232 * deep ** 0.8,
        warm(0.105 - 0.045 * deep),
        h + 0.07 * (1 - deep)
      ),
    paper,
    words,
    ink: rgb(brand.ink),
    low: from(0.2, warm(0.07), h),
    mid: from(0.5, warm(0.085), h + 0.18),
    high: paper,
    clay: even(from(0.68, warm(0.066), h + 0.24)),
    leaf: [1.1, 0.985, 0.4],
    drawn: from(0.385, Math.min(0.15, c * 0.85), h),
    full: words,
    lights: [
      from(0.88, Math.min(a[1], 0.105), a[2]),
      from(0.76, Math.min(b[1], 0.115), b[2]),
      from(0.66, Math.min(d[1], 0.105), d[2]),
    ],
  };
}
