/**
 * Colours as numbers, for the pages that paint: in linear light, and as the
 * eye has them (OKLCH), so that nothing goes grey or pink on the way from one
 * to another. PURE.
 */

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
/** As a screen has them, for a shader that works in those; and back. */
export const coded = (c: Rgb): Rgb =>
  each(c, (v) => gam(Math.min(1, Math.max(0, v))));
export const uncoded = (c: Rgb): Rgb => each(c, lin);
export const lum = (c: Rgb): number =>
  0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
export const mixed = (a: Rgb, b: Rgb, k: number): Rgb =>
  each(a, (v, i) => v + ((b[i] ?? v) - v) * k);
export const scaled = (c: Rgb, k: number): Rgb => each(c, (v) => v * k);

/** Lightness, colourfulness and hue, as the eye has them (OKLCH). */
export function lch([r, g, b]: Rgb): Rgb {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const k = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    Math.hypot(a, k),
    Math.atan2(k, a),
  ];
}
/** Back again, whether a screen can show it or not. */
function shown(L: number, C: number, h: number): Rgb {
  const a = C * Math.cos(h);
  const b = C * Math.sin(h);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}
/** A colour no screen can show is held above nothing, or it would turn to magenta when light is added to it. */
export const fromLch = (L: number, C: number, h: number): Rgb =>
  each(shown(L, C, h), (v) => Math.max(0.0004, v));
/** The nearest a screen can show of the same lightness and hue: it gives up colourfulness before it clips. */
export function fittedLch(L: number, C: number, h: number): Rgb {
  for (let i = 0, c = C; i < 40; i++, c *= 0.95) {
    const colour = shown(L, c, h);
    if (colour.every((v) => v > -0.0005 && v < 1.0005)) return colour;
  }
  return shown(L, 0, h);
}
/** How well one is read on the other: 1 not at all, 21 black on white. */
export function contrast(a: Rgb, b: Rgb): number {
  const [x, y] = [lum(a), lum(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
/** From one colour to another, as an eye would go. */
export function blended(a: Rgb, b: Rgb, k: number): Rgb {
  const [l0, c0, h0] = lch(a);
  const [l1, c1, h1] = lch(b);
  const x = c0 * Math.cos(h0) * (1 - k) + c1 * Math.cos(h1) * k;
  const y = c0 * Math.sin(h0) * (1 - k) + c1 * Math.sin(h1) * k;
  return fromLch(l0 + (l1 - l0) * k, Math.hypot(x, y), Math.atan2(y, x));
}
