/**
 * The river. It only ever goes down, so it is a list: for every few pixels of
 * the page, where it is, how wide, how far it has come, and which way it
 * leans. It is planned round the words, never through them. Ported as it was
 * (`front/elements/thread.js`).
 */
import type { Box } from './boxes';

/** [y, x] in order down the page; `lean`: which way it is going at the first. */
export type Way = [number, number][] & { lean?: number };

export interface RiverPlan {
  /** How wide the page is. */
  vw: number;
  k: number;
  points: Way;
  lean: number;
  /** [y, half its width]. */
  widths: Way;
  /** Kept clear of. */
  words: readonly Box[];
  margin?: number;
  wander?: number;
  least_?: number;
  /** Below this its width is uneven. */
  wild?: number;
}

export interface River {
  /** Four numbers for every STEP pixels. */
  out: Float32Array<ArrayBuffer>;
  cols: number;
  rows: number;
  n: number;
  y0: number;
  y1: number;
}

export const STEP = 4;
const soft = (t) => t * t * (3 - 2 * t);
/** Through every point, and never past one: between two places at the same x it stays there. */
function through(p: Way) {
  const n = p.length,
    d = [],
    m = [];
  for (let i = 0; i < n - 1; i++)
    d.push((p[i + 1][1] - p[i][1]) / (p[i + 1][0] - p[i][0]));
  for (let i = 0; i < n; i++)
    m.push(
      i === 0
        ? (p.lean ?? d[0])
        : i === n - 1
          ? 0
          : d[i - 1] * d[i] <= 0
            ? 0
            : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i])
    );
  let i = 0;
  return (y) => {
    while (i < n - 2 && y > p[i + 1][0]) i++;
    while (i > 0 && y < p[i][0]) i--;
    const h = p[i + 1][0] - p[i][0],
      t = Math.min(1, Math.max(0, (y - p[i][0]) / h)),
      u = 1 - t;
    return (
      p[i][1] * (1 + 2 * t) * u * u +
      m[i] * h * t * u * u +
      p[i + 1][1] * t * t * (3 - 2 * t) -
      m[i + 1] * h * t * t * u
    );
  };
}
const ease = (a: Float64Array, r: number) => {
  let o = a;
  for (let pass = 0; pass < 2; pass++) {
    const s = new Float64Array(o.length + 1);
    for (let i = 0; i < o.length; i++) s[i + 1] = s[i] + o[i];
    const q = new Float64Array(o.length);
    for (let i = 0; i < o.length; i++) {
      const e = Math.min(r, i, o.length - 1 - i);
      q[i] = (s[i + e + 1] - s[i - e]) / (2 * e + 1);
    }
    o = q;
  }
  return o;
};
export function river({
  vw,
  k,
  points,
  lean,
  widths,
  words,
  margin = 8,
  wander = 1,
  least_ = 0.18,
  wild = 1e9,
}: RiverPlan): River {
  points.lean = lean;
  const y0 = points[0][0],
    y1 = points[points.length - 1][0],
    n = Math.ceil((y1 - y0) / STEP) + 1,
    at = through(points),
    wide = through(widths),
    Y = (i) => y0 + i * STEP;
  const near = (y, x) => {
    let c = Math.min(x, vw - x);
    for (const [a, b, w, h] of words)
      if (y > b - 12 && y < b + h + 12)
        c = Math.min(c, x < a + w / 2 ? a - x : x - a - w);
    return c;
  };
  let x = Float64Array.from({ length: n }, (_, i) => at(Y(i)));
  // it wanders a little wherever there is room to
  const room = ease(
    Float64Array.from({ length: n }, (_, i) =>
      Math.min(1, Math.max(0, (near(Y(i), x[i]) - 46 * k) / (120 * k)))
    ),
    18
  );
  x = x.map((v, i) => {
    const s = Y(i) / k,
      a = Math.min(1, i / 40) * Math.min(1, (n - 1 - i) / 60);
    return (
      v +
      a *
        wander *
        (least_ + (1 - least_) * room[i]) *
        k *
        (17 * Math.sin(s * 0.0093 + 1) + 8 * Math.sin(s * 0.0231 + 2.4))
    );
  });
  {
    const e = ease(x, 9),
      edge = 14;
    x = x.map((v, i) => {
      const t = Math.min(1, i / edge, (n - 1 - i) / edge);
      return v + (e[i] - v) * soft(Math.max(0, t));
    });
  }
  const w = ease(
    Float64Array.from({ length: n }, (_, i) => {
      const c = near(Y(i), x[i]);
      const s = Y(i) / k,
        uneven =
          Y(i) > wild
            ? 1 + 0.17 * Math.sin(s * 0.0127) + 0.13 * Math.sin(s * 0.0291 + 1)
            : 1;
      return Math.max(2.2 * k, Math.min(wide(Y(i)) * uneven, c - margin));
    }),
    9
  );
  const cols = 1024,
    rows = Math.ceil(n / cols),
    out = new Float32Array(cols * rows * 4);
  let far = 0;
  for (let i = 0; i < n; i++) {
    const s =
      (x[Math.min(n - 1, i + 1)] - x[Math.max(0, i - 1)]) /
      (STEP * (i === 0 || i === n - 1 ? 1 : 2));
    if (i) far += Math.hypot(x[i] - x[i - 1], STEP);
    out.set([x[i], w[i], far, s], i * 4);
  }
  return { out, cols, rows, n, y0, y1 };
}
