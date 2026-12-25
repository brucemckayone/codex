/**
 * Every colour of "Where you touch", from the brand's pair. The place is the
 * ground (cream), the wall is earth in the colour of the words (red), and the
 * dark is made from that earth. The dawn has the brand's own lights, stays
 * low, and happens once. Linear light throughout: the shader adds light to
 * these. PURE, so the server writes the wall's colour into the page.
 */
import type { DrawnBrand } from '../brand';
import { fromLch, lch, lum, type Rgb, rgb, scaled } from '../colour';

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
      fromLch(
        0.425 - 0.232 * deep ** 0.8,
        warm(0.105 - 0.045 * deep),
        h + 0.07 * (1 - deep)
      ),
    paper,
    words,
    ink: rgb(brand.ink),
    low: fromLch(0.2, warm(0.07), h),
    mid: fromLch(0.5, warm(0.085), h + 0.18),
    high: paper,
    clay: even(fromLch(0.68, warm(0.066), h + 0.24)),
    leaf: [1.1, 0.985, 0.4],
    drawn: fromLch(0.385, Math.min(0.15, c * 0.85), h),
    full: words,
    lights: [
      fromLch(0.88, Math.min(a[1], 0.105), a[2]),
      fromLch(0.76, Math.min(b[1], 0.115), b[2]),
      fromLch(0.66, Math.min(d[1], 0.105), d[2]),
    ],
  };
}
