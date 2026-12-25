/**
 * A drawing made at twice the size, brought down to the size it is kept at.
 *
 * It keeps four inks and six strengths. Nobody can see the difference, and the
 * server keeps pictures without loss, so it is what keeps a drawing at about
 * 150 to 350 KB instead of 600 to 900 (the limit is
 * `COVER_ENGRAVING_MAX_STORED_BYTES`).
 */
import type { Ink } from './inks';

const TONES = 4;
const STRENGTHS = 6;

/** The nearest of `count` even steps between 0 and 1. */
const nearest = (value: number, count: number): number =>
  Math.round(value * (count - 1)) / (count - 1);

const between = (value: number): number => Math.min(1, Math.max(0, value));

/**
 * `drawn` is RGBA, `width * 2` by `height * 2`; the answer is RGBA, `width` by
 * `height`. Where nothing is drawn, all four numbers are 0.
 */
export function bringDown(
  drawn: Uint8ClampedArray,
  width: number,
  height: number,
  { line, deep, most }: Ink
): Uint8ClampedArray<ArrayBuffer> {
  const out = new Uint8ClampedArray(width * height * 4);
  const row = width * 2 * 4;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const corner = y * 2 * row + x * 2 * 4;
      let strength = 0;
      let green = 0;
      for (const at of [corner, corner + 4, corner + row, corner + row + 4]) {
        const alpha = drawn[at + 3];
        strength += alpha;
        green += drawn[at + 1] * alpha;
      }
      const clear = nearest(strength / (4 * 255), STRENGTHS);
      if (clear === 0) continue;
      // How deep the ink is, read back from its green: in both sets of inks
      // that is where `line` and `deep` differ enough to tell.
      const depth = (green / strength - line[1]) / (deep[1] - line[1]) / most;
      const tone = nearest(between(depth), TONES) * most;
      const to = (y * width + x) * 4;
      for (let k = 0; k < 3; k += 1) {
        out[to + k] = line[k] + (deep[k] - line[k]) * tone;
      }
      out[to + 3] = clear * 255;
    }
  }
  return out;
}
