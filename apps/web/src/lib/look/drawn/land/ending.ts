/**
 * From under both feet the roots go down, and grow together into a word. From
 * the foot of the word finer ones run on to every way out. Ported as it was
 * (`front/elements/ending.js`).
 */
import type { Box, Point } from './boxes';
import { seeded } from './ease';
import { grower, type Line, lay, type RootMap } from './roots';

export interface EndPlan {
  W: number;
  H: number;
  k: number;
  /** x, y, half width: where they leave. */
  soles: [number, number, number][];
  /** On the upper and the lower edges of the letters. */
  tops: Point[];
  feet: Point[];
  /** x, y, and the side it is come at from: where each one ends. */
  links: [number, number, number][];
  words: readonly Box[];
  phone: boolean;
  gw: number;
  rows: number;
  seed?: number;
}

export function ending({
  W,
  H,
  k,
  soles,
  tops,
  feet,
  links,
  words,
  phone,
  gw,
  rows,
  seed = 23,
}: EndPlan): RootMap {
  const rand = seeded(seed),
    step = 7 * k,
    all: Line[] = [],
    inWords = (x: number, y: number, e: number) =>
      words.some(
        ([a, b, w, h]) =>
          x > a - e && x < a + w + e && y > b - e && y < b + h + e
      ),
    grow = grower({ rand, step, k, words, inWords, H, phone, all, most: 2 });
  const run = (
    a: Point,
    b: Point,
    r0: number,
    r1: number,
    { late = 0.1, out = 0, into = 0, wob = 9 } = {}
  ) => {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]),
      n = Math.max(12, Math.ceil((L * 1.08) / step)),
      m = L * 0.46,
      f = rand() * 6,
      g = rand() * 6,
      pts: Point[] = [],
      r: number[] = [],
      P: Point[] = [
        a,
        [a[0] + Math.sin(out) * m, a[1] + Math.cos(out) * m],
        [b[0] - Math.sin(into) * m, b[1] - Math.cos(into) * m],
        b,
      ];
    for (let i = 0; i <= n; i++) {
      const t = i / n,
        u = 1 - t,
        e = Math.min(1, t * 6, u * 6),
        w = wob * k * e;
      const on = (q: 0 | 1) =>
        u ** 3 * P[0][q] +
        3 * u * u * t * P[1][q] +
        3 * u * t * t * P[2][q] +
        t ** 3 * P[3][q] +
        w *
          (0.65 * Math.sin((t * L * 0.017) / k + (q ? g : f)) +
            0.35 * Math.sin((t * L * 0.043) / k + f * 2)) *
          (q ? 0.35 : 1);
      pts.push([on(0), on(1)]);
      r.push(r0 + (r1 - r0) * t ** 0.8);
    }
    const me: Line = { pts, r, late, s: rand() * 900, main: true };
    all.push(me);
    return me;
  };
  // each place on top of the word is reached from the nearer foot; the spread is even, and they cross a little, as roots do
  const order = [...tops].sort((a, b) => a[0] - b[0]);
  order.forEach((t, i) => {
    const v = (i + 0.5) / order.length,
      s = soles[(v * soles.length) | 0],
      q = (v * soles.length) % 1,
      x = s[0] + (q - 0.5) * 2 * s[2],
      d = (t[0] - x) / (t[1] - s[1]);
    const me = run(
      [x, s[1] - 3 * k],
      t,
      (4.6 - 1.6 * Math.abs(q - 0.5)) * k,
      (2.2 + rand() * 1.4) * k,
      {
        late: 0.06 + rand() * 0.2,
        out: Math.max(-1.25, Math.min(1.25, d * 0.95)),
        into: d * 0.22,
        wob: 11,
      }
    );
    const N = me.pts.length;
    let side = d > 0 ? 1 : -1;
    for (
      let j = Math.round(N * (0.14 + rand() * 0.12));
      j < N * 0.8;
      j += Math.round(((70 + rand() * 120) * k) / step)
    ) {
      grow(me, j, side, (90 + rand() * 230) * k, 1);
      side = -side;
    }
  });
  // along the ground from the outer sides of the feet
  for (const [s, side] of [
    [soles[0], -1],
    [soles[soles.length - 1], 1],
  ] as const)
    for (let i = 0; i < 3; i++) {
      const me = run(
        [s[0] + side * s[2] * 0.9, s[1] - 4 * k],
        [
          s[0] + side * (180 + i * 120 + rand() * 60) * k,
          s[1] + (34 + i * 58) * k,
        ],
        (3.4 - i * 0.5) * k,
        0.4 * k,
        {
          out: side * (1.42 - i * 0.2),
          into: side * 1.0,
          late: 0.12 + i * 0.07,
        }
      );
      grow(me, Math.round(me.pts.length * 0.3), -side, 150 * k, 1);
      grow(me, Math.round(me.pts.length * 0.55), side, 120 * k, 1);
    }
  for (const [x, y, side] of links) {
    let best: Point = feet[0],
      cost = 1e9;
    for (const f of feet) {
      const d =
        Math.abs(f[0] - x) +
        (words.some(([a, , w]) => f[0] > a - 14 && f[0] < a + w + 14)
          ? 260 * k
          : 0) +
        rand() * 40 * k;
      if (d < cost) {
        cost = d;
        best = f;
      }
    }
    const me = run([best[0], best[1] - 8 * k], [x, y], 2.3 * k, 0.55 * k, {
      late: 0.22 + rand() * 0.2,
      out: Math.max(-0.7, Math.min(0.7, (x - best[0]) / (y - best[1] + 1))),
      into: side ? -side * 1.3 : ((x - best[0]) / (y - best[1] + 1)) * 0.3,
      wob: 10,
    });
    let q = 1;
    for (
      let j = Math.round(me.pts.length * 0.2);
      j < me.pts.length * 0.8;
      j += Math.round(((90 + rand() * 110) * k) / step)
    ) {
      grow(me, j, q, (60 + rand() * 120) * k, 2);
      q = -q;
    }
  }
  for (const f of feet)
    if (rand() > 0.35)
      grow(
        {
          pts: [
            [f[0], f[1] - 22 * k],
            [f[0], f[1] - 14 * k],
            [f[0], f[1] - 6 * k],
            [f[0], f[1] - 2 * k],
          ],
          r: [1.6 * k, 1.6 * k, 1.6 * k, 1.6 * k],
          late: 0.3,
          s: 0,
          main: true,
        },
        3,
        rand() > 0.5 ? 1 : -1,
        (50 + rand() * 110) * k,
        2
      );
  return lay(all, { W, H, k, gw, rows });
}
