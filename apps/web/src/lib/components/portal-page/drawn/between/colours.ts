/**
 * The slabs' colours: they are the brand's own ground, the big words and
 * everything dark come from the colour of its words, and there is one warm
 * light. PURE.
 */
import type { DrawnBrand } from '../brand';
import { fittedLch, hex, lch, type Rgb, rgb } from '../colour';

export interface BetweenColours {
  /** The stone in full light. */
  face: Rgb;
  /** What it is multiplied by with the light gone: in the dark stages, and on a pale slab. */
  deep: Rgb;
  warm: Rgb;
  /** The darkest part of a photograph. */
  duo: Rgb;
  /** The light through a day: white, then gold. It never goes orange. */
  day: readonly [Rgb, Rgb, Rgb, Rgb];
  /** The palest there is, and still the brand's ground: for words on dark stone. */
  lit: string;
}

/** Hues: where the light leans to, and where it goes. */
const AMBER = 1.12;
const GOLD = 1.33;
const FULL = 2 * Math.PI;
function turn(a: number, b: number, t: number): number {
  let d = ((b - a + Math.PI) % FULL) - Math.PI;
  if (d < -Math.PI) d += FULL;
  return a + d * t;
}
const off = (hue: number): number => Math.abs(turn(AMBER, hue, 1) - AMBER);
const each = (c: Rgb, f: (v: number) => number): Rgb => [
  f(c[0]),
  f(c[1]),
  f(c[2]),
];
/** Only what a colour does to light, not how bright it is. */
const even = (c: Rgb): Rgb => {
  const most = Math.max(...c);
  return each(c, (v) => Math.max(0, v) / most);
};

export function betweenColours(brand: DrawnBrand): BetweenColours {
  const [paperL, paperC, paperH] = lch(rgb(brand.paper));
  const [, wordsC, wordsH] = lch(rgb(brand.words));
  // The brand's own warmest colour, whatever that is, leaning towards amber.
  const [, warmC, warmH] = brand.lights
    .map((light) => lch(rgb(light)))
    .filter(([, c]) => c > 0.04)
    .sort((a, b) => off(a[2]) - off(b[2]))[0] ?? [0.7, 0.1, AMBER];
  const glow = fittedLch(
    0.78,
    Math.min(0.13, Math.max(0.11, warmC)),
    off(warmH) < 1.2 ? turn(warmH, GOLD, 0.2) : warmH
  );
  const ember = each(even(glow), (v) => Math.max(0.012, v));
  const hour = (k: number) => each(ember, (v) => v ** k);
  return {
    face: fittedLch(Math.min(0.985, paperL + 0.022), paperC, paperH),
    deep: even(fittedLch(0.36, Math.min(0.13, wordsC * 0.75), wordsH)),
    warm: even(
      fittedLch(
        0.52,
        Math.min(0.075, paperC + wordsC * 0.22),
        paperC < 0.012 ? wordsH : turn(paperH, wordsH, 0.4)
      )
    ),
    duo: fittedLch(0.5, Math.min(0.075, wordsC * 0.45), wordsH),
    day: [hour(0.03), hour(0.16), hour(0.3), hour(0.44)],
    lit: hex(fittedLch(Math.max(0.982, paperL), paperC * 0.62, paperH)),
  };
}

/** The light at an hour of the day, 0 to 1. */
export function hourOf(day: BetweenColours['day'], hour: number): Rgb {
  const x = Math.min(2.999, Math.max(0, hour * 3));
  const i = Math.floor(x);
  const [a, b] = [day[i], day[i + 1]];
  const k = x - i;
  return [
    a[0] + (b[0] - a[0]) * k,
    a[1] + (b[1] - a[1]) * k,
    a[2] + (b[2] - a[2]) * k,
  ];
}
