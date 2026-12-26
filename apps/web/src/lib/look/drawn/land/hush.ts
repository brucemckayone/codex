/**
 * Where the words are, as a soft picture of the whole page, so the drawing
 * can go quiet behind them. Red is small words, green the one big name.
 * Coarse on purpose: a screen reads it smoothly, and it fades over a long
 * distance, so no patch is ever seen. Ported as it was (`front/kit/quiet.js`,
 * and `softly` in `front/elements/page.js`).
 */
import type { Box } from './boxes';

export interface HushPlan {
  small: readonly Box[];
  big: readonly Box[];
  /** The page. */
  W: number;
  H: number;
  /** Room round the small words. */
  pad: number;
  /** How far it fades. */
  wide: number;
}
/** Two numbers a point. */
export interface HushMap {
  out: Uint8Array<ArrayBuffer>;
  w: number;
  h: number;
}

export function hush({ small, big, W, H, pad, wide }: HushPlan): HushMap {
  const cell = W < 700 ? 6 : 10;
  const w = Math.ceil(W / cell);
  const h = Math.min(4096, Math.ceil(H / cell));
  const cy = H / h;
  const cx = W / w;
  let a = new Float32Array(w * h * 2);
  const put = (list: readonly Box[], ch: number, p: number) => {
    for (const [x, y, ww, hh] of list)
      for (
        let j = Math.max(0, Math.floor((y - p) / cy));
        j <= Math.min(h - 1, (y + hh + p) / cy);
        j++
      )
        for (
          let i = Math.max(0, Math.floor((x - p) / cx));
          i <= Math.min(w - 1, (x + ww + p) / cx);
          i++
        )
          a[(j * w + i) * 2 + ch] = 1;
  };
  put(small, 0, pad);
  put(big, 1, 0);
  for (let pass = 0; pass < 2; pass++) {
    const o = new Float32Array(a.length);
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++)
        for (let ch = 0; ch < 2; ch++) {
          let s = 0;
          let n = 0;
          for (let v = -1; v <= 1; v++)
            for (let u = -1; u <= 1; u++) {
              const x = i + u;
              const y = j + v;
              if (x < 0 || y < 0 || x >= w || y >= h) continue;
              s += a[(y * w + x) * 2 + ch];
              n++;
            }
          o[(j * w + i) * 2 + ch] = s / n;
        }
    a = o;
  }
  const out = new Uint8Array(w * h * 2);
  for (let i = 0; i < out.length; i++) out[i] = Math.round(a[i] * 255);
  return { out: fade(out, w, h, wide), w, h };
}

/** Along the rows and then the columns, twice over. */
function fade(
  map: Uint8Array<ArrayBuffer>,
  w: number,
  h: number,
  wide: number
): Uint8Array<ArrayBuffer> {
  let a = map;
  for (let pass = 0; pass < 2; pass++)
    for (const [n, step, along, rows] of [
      [w, 1, w, h],
      [h, w, 1, w],
    ]) {
      const o = new Uint8Array(a.length);
      for (let l = 0; l < rows; l++)
        for (let ch = 0; ch < 2; ch++) {
          const at = (i: number) =>
            (l * along + Math.min(n - 1, Math.max(0, i)) * step) * 2 + ch;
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
