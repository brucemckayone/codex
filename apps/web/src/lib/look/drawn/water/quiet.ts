/**
 * Where Explore's drawing keeps off the page. Red is right under a word:
 * there even the water stops. Green is near words, and behind every card with
 * its picture: there the lines of the land stop, and fade in again slowly.
 * PURE; as the prototype has it (`front/explore/page.js`, `softly`).
 */
import type { Box } from '../land/boxes';
import { type HushMap, hush } from '../land/hush';

export interface QuietPlan {
  words: readonly Box[];
  cards: readonly Box[];
  /** The page. */
  W: number;
  H: number;
  /** Room round the words. */
  pad: number;
  /** How far the green fades. */
  wide: number;
}

export function quiet({ words, cards, W, H, pad, wide }: QuietPlan): HushMap {
  const map = hush({
    small: words,
    big: [...words, ...cards],
    W,
    H,
    pad,
    wide: 0,
  });
  return { ...map, out: softened(map, wide) };
}

/** The second number of each point the middle of those round it: along the rows, then the columns, twice over. */
function softened({ out, w, h }: HushMap, wide: number) {
  let a = out;
  for (let pass = 0; pass < 2; pass++)
    for (const [n, step, along, rows] of [
      [w, 1, w, h],
      [h, w, 1, w],
    ]) {
      const o = a.slice();
      for (let l = 0; l < rows; l++) {
        const at = (i: number) =>
          (l * along + Math.min(n - 1, Math.max(0, i)) * step) * 2 + 1;
        let s = 0;
        for (let i = -wide; i <= wide; i++) s += a[at(i)];
        for (let i = 0; i < n; i++) {
          o[at(i)] = s / (2 * wide + 1);
          s += a[at(i + wide + 1)] - a[at(i - wide)];
        }
      }
      a = o;
    }
  return a;
}
