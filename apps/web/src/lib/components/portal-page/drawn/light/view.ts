/**
 * What the page asks of whatever paints it. `ground.ts` paints with WebGL,
 * `plain.ts` with a flat canvas where there is none; the page does not know
 * which it is talking to. Everything is in pixels of the page.
 */
import type { Sky } from './way';

/** A photograph that has come, and what light has to know of it. */
export interface Photograph {
  width: number;
  height: number;
  /** Its darkest; what brings its brightest to 1; and what makes any photograph seen equally well. */
  lo: number;
  range: number;
  even: number;
  /** When it came, so that it can come slowly. */
  since: number;
}

/** One on the screen. */
export interface Hung {
  src: string;
  x: number;
  y: number;
  w: number;
  h: number;
  /** Which part of it: from where, and how much, in shares of it. */
  cut: readonly [x: number, y: number, w: number, h: number];
  gain: number;
  /** How much of it is there, and how far it still has to come before it is in its place, in screens. */
  there: number;
  coming: number;
}

/** Your own warmth: from where to where, how high, how far it reaches, and how much of it there is. */
export interface Warmth {
  x0: number;
  x1: number;
  y: number;
  reach: number;
  a: number;
}

export interface Seen {
  sky: Sky;
  /** Whether the day, and the morning, are on the screen at all: no light, no picture. */
  lit: readonly [day: number, morn: number];
  /** How far the light falls on a picture. */
  reach: number;
  /** How far down the page the paper is that is seen. */
  paper: number;
  /** Two of each at most. */
  pictures: readonly Hung[];
  own: readonly Warmth[];
}

export interface LightView {
  /** high: with the part that a phone's own bars may hide. sharp: how many of the screen's own dots to one pixel. */
  size(width: number, high: number, sharp: number): void;
  /** Asks for a photograph; `come` runs when it is there. One that does not come is as if there were none. */
  picture(src: string, come: () => void): void;
  /** Null until it is there. */
  known(src: string): Photograph | null;
  draw(seen: Seen): void;
  destroy(): void;
}

/** Its darkest and its brightest, and how bright it is in between. */
export function toneOf(
  image: ImageBitmap
): Pick<Photograph, 'lo' | 'range' | 'even'> {
  const small = document.createElement('canvas');
  small.width = small.height = 48;
  const g = small.getContext('2d', { willReadFrequently: true });
  if (!g) return { lo: 0, range: 1, even: 1 };
  g.drawImage(image, 0, 0, 48, 48);
  const { data } = g.getImageData(0, 0, 48, 48);
  const all: number[] = [];
  for (let i = 0; i < data.length; i += 4)
    all.push(
      (0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]) / 255
    );
  all.sort((a, b) => a - b);
  // All but the darkest and the brightest two in a hundred.
  const lo = all[46];
  const range = 1 / Math.max(0.08, all[2257] - lo);
  const seen = (v: number) => Math.min(1, Math.max(0, (v - lo) * range));
  const mean = all.reduce((sum, v) => sum + seen(v) ** 1.87, 0) / all.length;
  return {
    lo,
    range,
    even: Math.min(1.5, Math.max(0.6, 0.3 / Math.max(0.01, mean))),
  };
}
