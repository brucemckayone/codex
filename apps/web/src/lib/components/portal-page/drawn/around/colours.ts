/**
 * What light does to the ground and to what has been laid on it, in the
 * brand's own pair. PURE.
 */
import type { DrawnBrand } from '../brand';
import { fittedLch, hex, lch, type Rgb, rgb } from '../colour';
import { clamp } from './light';

/** How much light; how pale (0 the dark, 1 the words, 2 the paper); how much of the words' colour is in it, and how much of the paper's. */
type Mark = readonly [
  light: number,
  pale: number,
  words: number,
  paper: number,
];
/** The pale ground by day. Its shade stays a warm cream, and only the deepest of it is as red as the words: straight from cream to red looks like skin with cuts in it. */
const DAY: readonly Mark[] = [
  [0, 0.24, 0.46, 0.05],
  [0.16, 0.5, 0.6, 0.2],
  [0.3, 0.88, 0.6, 0.5],
  [0.44, 1.22, 0.42, 0.9],
  [0.58, 1.5, 0.22, 1.18],
  [0.72, 1.71, 0.1, 1.28],
  [0.86, 1.87, 0.03, 1.2],
  [1, 2, 0, 1],
  [1.12, 2.06, 0, 0.8],
];
/** The same ground when the light of a stage has gone: as red as the words, then a dark made of that red. */
const DUSK: readonly Mark[] = [
  [0, 0.02, 0.16, 0],
  [0.16, 0.2, 0.36, 0],
  [0.32, 0.46, 0.6, 0],
  [0.46, 0.72, 0.8, 0],
  [0.6, 0.94, 0.92, 0],
  [0.8, 1.14, 0.96, 0.1],
  [1.12, 1.4, 0.9, 0.3],
];
/** The layers that are the colour of the words by day too. */
const DEEP: readonly Mark[] = [
  [0, 0, 0.12, 0],
  [0.2, 0.13, 0.3, 0],
  [0.4, 0.34, 0.52, 0],
  [0.6, 0.56, 0.72, 0],
  [0.8, 0.78, 0.86, 0],
  [1, 0.95, 0.96, 0],
  [1.12, 1.06, 1, 0],
];
/** How light the dark is, and how much light the last of a ramp stands for. */
const NIGHT = 0.135;
const MOST = 1.12;
/** How many steps each ramp has. */
export const STEPS = 256;

export interface AroundColours {
  /** The three ramps for the shader, one under another: day, dusk, deep. */
  ramps: Uint8Array;
  /** The colour of so much light: on the ground (`late`: the day has gone), or on a layer that is red by day too. */
  of: (light: number, warm?: number, late?: number) => Rgb;
  paper: Rgb;
  words: Rgb;
  ink: Rgb;
  /** The last piece: the button's own. */
  last: Rgb;
  /** The dark, for what stands on it. */
  night: Rgb;
  /** A warm ground is parchment, and never quite even; a white one is smooth. */
  uneven: number;
}

export function aroundColours(brand: DrawnBrand): AroundColours {
  const [paper, words] = [rgb(brand.paper), rgb(brand.words)];
  const [paperL, paperC, paperH] = lch(paper);
  const [wordsL, wordsC, wordsH] = lch(words);
  const ramp = (marks: readonly Mark[]): Rgb[] =>
    Array.from({ length: STEPS }, (_, i) => {
      const x = (i / (STEPS - 1)) * MOST;
      let k = 0;
      while (k < marks.length - 2 && x > marks[k + 1][0]) k++;
      const [a, b] = [marks[k], marks[k + 1]];
      const t = clamp((x - a[0]) / (b[0] - a[0]));
      const [, pale, red, cream] = a.map((v, j) => v + (b[j] - v) * t);
      const L =
        pale < 1
          ? NIGHT + (wordsL - NIGHT) * pale
          : wordsL + (paperL - wordsL) * (pale - 1);
      const A =
        wordsC * Math.cos(wordsH) * red + paperC * Math.cos(paperH) * cream;
      const B =
        wordsC * Math.sin(wordsH) * red + paperC * Math.sin(paperH) * cream;
      return fittedLch(Math.min(0.995, L), Math.hypot(A, B), Math.atan2(B, A));
    });
  const [day, dusk, deep] = [DAY, DUSK, DEEP].map(ramp);
  const bytes = (colour: Rgb): number[] =>
    [1, 3, 5].map((at) => Number.parseInt(hex(colour).slice(at, at + 2), 16));
  return {
    ramps: Uint8Array.from([...day, ...dusk, ...deep].flatMap(bytes)),
    of(light, warm = 0, late = 0) {
      const at = Math.round((Math.sqrt(Math.max(0, light)) / MOST) * 255);
      const own = warm > 0.5 ? deep : late > 0.5 ? dusk : day;
      return own[Math.min(STEPS - 1, at)];
    },
    paper,
    words,
    ink: rgb(brand.ink),
    last: rgb(brand.primary),
    night: deep[36],
    uneven: clamp(paperC / 0.032),
  };
}
