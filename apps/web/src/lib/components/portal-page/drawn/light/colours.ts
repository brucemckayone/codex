/**
 * Every colour of "One light", from the brand: the day is its paper, the dark
 * is nearly black in the hue of its words, and between them is its own red
 * light. The small warmth that the words hold is the brand's evening. PURE, so
 * the server writes the words' colours into the page.
 */
import type { DrawnBrand } from '../brand';
import { blended, contrast, fittedLch, lch, type Rgb, rgb } from '../colour';

/** From no light at all to all of it. */
type Ramp = readonly Rgb[];

export interface LightColours {
  /** The dark, and what it is at the lowest point. */
  dark: Rgb;
  pit: Rgb;
  /** Words in the dark: large ones, the ones by the lowest point, small ones, and quiet ones. */
  pale: Rgb;
  warm: Rgb;
  say: Rgb;
  quiet: Rgb;
  /** Your own warmth, in the dark and by day. */
  own: Rgb;
  high: Rgb;
  /** What light does to the dark side of an edge: by day, at the return, when it is cold, and your own. */
  bone: Ramp;
  red: Ramp;
  cold: Ramp;
  mine: Ramp;
  /** The day as it goes, and the morning as it comes. */
  dusk: Ramp;
  dawn: Ramp;
}

const gap = (a: number, b: number): number => {
  const d = (b - a) % (2 * Math.PI);
  if (d > Math.PI) return d - 2 * Math.PI;
  return d < -Math.PI ? d + 2 * Math.PI : d;
};

export function lightColours(brand: DrawnBrand): LightColours {
  const paper = rgb(brand.paper);
  const [, C, H] = lch(rgb(brand.primary));
  const [, secondC, secondH] = lch(rgb(brand.lights[1]));
  const [, , highH] = lch(rgb(brand.lights[2]));
  const turned = gap(H, secondH);
  // The light's own hue once it has bounced: the brand's, turned a little towards its second light.
  const hue = Math.abs(turned) < 1 && secondC > 0.08 ? H + turned * 0.62 : H;
  const mid = H + gap(H, hue) * 0.6;
  const much = Math.min(1, C / 0.16);
  const dark = fittedLch(0.128, 0.008, H);
  const pit = fittedLch(0.085, 0.008, hue);
  /** A step of the brand's own light. */
  const step = (L: number, c: number, h: number) => fittedLch(L, c * much, h);
  // The evening: from the brand's second light, low, to its third, high.
  const rise = gap(secondH, highH);
  const turn = Math.abs(rise) < 1.2 ? rise : 0.5;
  const evening = Math.min(1, Math.max(0.35, secondC / 0.17));
  const glow = (L: number, c: number, t: number) =>
    fittedLch(L, c * evening, secondH - 0.12 + (turn + 0.12) * t);
  const towards = (from: Rgb, t: number) => blended(from, paper, t);
  // Each step up from the dark is lighter than the last, however light the dark is.
  const [low] = lch(dark);
  const [lowest] = lch(pit);
  const up = (L: number, from: number, by: number) => Math.max(L, from + by);

  return {
    dark,
    pit,
    pale: step(0.955, 0.024, hue + 0.3),
    warm: step(0.83, 0.062, hue + 0.15),
    say: step(0.86, 0.026, hue + 0.2),
    quiet: readable(step(0.75, 0.034, hue + 0.15), dark),
    own: fittedLch(0.85, Math.max(0.115 * evening, 0.075), secondH + 0.28),
    high: fittedLch(0.58, Math.min(0.2, C), mid),
    bone: [
      dark,
      step(up(0.165, low, 0.022), 0.02, mid),
      step(up(0.22, low, 0.06), 0.04, mid),
      step(0.33, 0.082, mid),
      step(0.6, 0.1, hue + 0.25),
      step(0.86, 0.085, hue + 0.5),
    ],
    red: [
      dark,
      step(up(0.165, low, 0.022), 0.032, H),
      step(up(0.25, low, 0.075), 0.088, H),
      step(0.44, 0.165, H),
      step(0.64, 0.18, mid),
      step(0.91, 0.066, hue + 0.4),
    ],
    cold: [
      pit,
      step(up(0.14, lowest, 0.02), 0.008, mid),
      step(up(0.19, lowest, 0.06), 0.016, mid),
      step(0.32, 0.028, hue),
      step(0.57, 0.036, hue + 0.1),
      step(0.92, 0.016, hue + 0.3),
    ],
    mine: [
      dark,
      glow(up(0.165, low, 0.022), 0.028, 0.1),
      glow(up(0.245, low, 0.07), 0.06, 0.1),
      glow(0.45, 0.115, 0.16),
      glow(0.73, 0.145, 0.3),
      glow(0.91, 0.075, 0.8),
    ],
    // The day is the brand's paper. Its evening colours are only where the dark is coming.
    dusk: [
      glow(0.3, 0.085, 0),
      glow(0.46, 0.125, 0.08),
      glow(0.62, 0.15, 0.2),
      glow(0.745, 0.14, 0.42),
      towards(glow(0.83, 0.115, 0.7), 0.3),
      towards(glow(0.89, 0.07, 0.9), 0.65),
      towards(glow(0.92, 0.05, 0.96), 0.92),
      paper,
    ],
    dawn: [
      step(0.2, 0.075, H - 0.12),
      step(0.34, 0.135, H - 0.05),
      step(0.5, 0.2, H),
      step(0.635, 0.2, mid),
      step(0.775, 0.145, hue + 0.32),
      towards(step(0.87, 0.095, hue + 0.62), 0.25),
      towards(step(0.91, 0.06, hue + 0.7), 0.8),
      paper,
    ],
  };
}

/** The same colour, light enough to be read there. */
function readable(colour: Rgb, on: Rgb): Rgb {
  const [L, c, h] = lch(colour);
  let own = colour;
  for (let more = 0.01; contrast(own, on) < 4.6 && L + more < 1; more += 0.01)
    own = fittedLch(L + more, c, h);
  return own;
}

/** A colour part of the way along a ramp, for a flat ground. */
export function along(ramp: Ramp, t: number): Rgb {
  const at = Math.min(1, Math.max(0, t)) * (ramp.length - 1);
  const i = Math.min(ramp.length - 2, Math.floor(at));
  return blended(ramp[i], ramp[i + 1], at - i);
}
