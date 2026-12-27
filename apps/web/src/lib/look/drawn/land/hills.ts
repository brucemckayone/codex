/**
 * The land: one great mountainside on the left and one on the right, and
 * nothing else. Each is a single outline: its peaks, which only ever stand
 * against the sky, then one long slope that is the shore of the lake, then the
 * edge of the fall, straight down to the pool. The shader repeats that outline
 * inward, so the lines of the peak are the lines of the slope are the lines of
 * the cliff. Two shoulders lie in front of each, inside its outline, and have
 * no peaks at all. Ported as it was (`front/elements/land.js`).
 *
 * A place is [across, how far down]: across is a share of the width from that
 * side's own edge; down is below 0 in screens above the horizon, 0 to 1 from
 * the horizon to the lip, 1 to 2 from the lip to the pool. `gap` stands for
 * the edge of the fall.
 */
import { seeded } from './ease';

type Place = [number | 'gap', number];
type Sides = Record<'left' | 'right', Place[][]>;
/** x, y in page pixels, and whether it is a peak, which stays sharp. */
type Corner = [number, number, boolean?];
interface Outline {
  f: Float64Array;
  n: number;
  m: number;
  box: Float64Array;
  last: number;
}
export interface HillPlan {
  vw: number;
  vh: number;
  horizon: number;
  lip: number;
  pool: number;
  /** Half the width of the fall. */
  gap: number;
  top: number;
  bottom: number;
  /** Page pixels to a point. */
  step: number;
  narrow: boolean;
}
export interface HillMap {
  w: number;
  h: number;
  out: Float32Array<ArrayBuffer>;
}

const G = 'gap';
const WIDE: Sides = {
  left: [
    [
      [-0.14, -0.3],
      [-0.03, -0.42],
      [0.03, -0.335],
      [0.098, -0.565],
      [0.162, -0.24],
      [0.2, -0.272],
      [0.243, -0.12],
      [0.292, 0],
      [0.281, 0.07],
      [0.262, 0.16],
      [0.259, 0.26],
      [0.264, 0.36],
      [0.266, 0.45],
      [0.3, 0.55],
      [0.324, 0.64],
      [0.33, 0.72],
      [0.368, 0.82],
      [0.392, 0.92],
      [G, 1],
      [G, 1.5],
      [G, 2.1],
    ],
    [
      [-0.12, -0.16],
      [-0.02, -0.12],
      [0.05, -0.03],
      [0.1, 0.1],
      [0.14, 0.27],
      [0.18, 0.45],
      [0.236, 0.64],
      [0.3, 0.83],
      [0.345, 1],
      [0.35, 1.5],
      [0.338, 2.1],
    ],
    [
      [-0.12, 0.2],
      [-0.02, 0.27],
      [0.05, 0.42],
      [0.1, 0.58],
      [0.16, 0.76],
      [0.228, 0.92],
      [0.252, 1.02],
      [0.262, 1.5],
      [0.24, 2.1],
    ],
  ],
  right: [
    [
      [-0.14, -0.44],
      [-0.06, -0.5],
      [0.028, -0.3],
      [0.066, -0.345],
      [0.098, -0.255],
      [0.158, -0.47],
      [0.216, -0.205],
      [0.252, -0.12],
      [0.296, 0],
      [0.284, 0.08],
      [0.266, 0.16],
      [0.262, 0.25],
      [0.272, 0.34],
      [0.292, 0.43],
      [0.297, 0.53],
      [0.318, 0.62],
      [0.352, 0.72],
      [0.36, 0.81],
      [0.39, 0.91],
      [G, 1],
      [G, 1.5],
      [G, 2.1],
    ],
    [
      [-0.12, -0.24],
      [-0.02, -0.17],
      [0.06, -0.05],
      [0.112, 0.12],
      [0.15, 0.31],
      [0.196, 0.5],
      [0.252, 0.7],
      [0.312, 0.87],
      [0.35, 1],
      [0.342, 1.5],
      [0.35, 2.1],
    ],
    [
      [-0.12, 0.08],
      [-0.02, 0.16],
      [0.052, 0.32],
      [0.1, 0.5],
      [0.15, 0.68],
      [0.206, 0.86],
      [0.24, 1],
      [0.236, 1.5],
      [0.262, 2.1],
    ],
  ],
};
/* A narrow screen: the slopes are narrower, never gone, and the lake opens into a bay where the words are. */
const NARROW: Sides = {
  left: [
    [
      [-0.4, -0.2],
      [-0.1, -0.29],
      [-0.012, -0.15],
      [0.07, -0.2],
      [0.152, -0.085],
      [0.225, 0],
      [0.18, 0.05],
      [0.13, 0.12],
      [0.11, 0.2],
      [0.112, 0.4],
      [0.15, 0.58],
      [0.205, 0.76],
      [0.26, 0.9],
      [G, 1],
      [G, 1.5],
      [G, 2.1],
    ],
    [
      [-0.3, -0.1],
      [-0.05, -0.06],
      [0.03, 0.03],
      [0.055, 0.2],
      [0.06, 0.4],
      [0.1, 0.62],
      [0.15, 0.82],
      [0.21, 1],
      [0.215, 1.5],
      [0.2, 2.1],
    ],
    [
      [-0.3, 0.3],
      [-0.04, 0.42],
      [0.03, 0.6],
      [0.07, 0.8],
      [0.115, 1],
      [0.12, 1.5],
      [0.1, 2.1],
    ],
  ],
  right: [
    [
      [-0.4, -0.1],
      [-0.08, -0.13],
      [0.0, -0.195],
      [0.07, -0.245],
      [0.156, -0.1],
      [0.23, 0],
      [0.186, 0.05],
      [0.136, 0.12],
      [0.108, 0.22],
      [0.11, 0.42],
      [0.156, 0.6],
      [0.21, 0.78],
      [0.264, 0.91],
      [G, 1],
      [G, 1.5],
      [G, 2.1],
    ],
    [
      [-0.3, -0.12],
      [-0.05, -0.08],
      [0.036, 0.05],
      [0.058, 0.22],
      [0.064, 0.44],
      [0.11, 0.66],
      [0.17, 0.86],
      [0.22, 1],
      [0.21, 1.5],
      [0.216, 2.1],
    ],
    [
      [-0.3, 0.2],
      [-0.04, 0.34],
      [0.03, 0.54],
      [0.076, 0.76],
      [0.125, 1],
      [0.115, 1.5],
      [0.13, 2.1],
    ],
  ],
};
/** The corners of a line, broken again and again by hand: rough where it is rock against the sky, quiet where it is a shore. */
function broken(
  p: Corner[],
  rough: (y: number) => number,
  r: () => number
): Corner[] {
  let l = p;
  for (let pass = 0; pass < 6; pass++) {
    const o: Corner[] = [l[0]];
    for (let i = 1; i < l.length; i++) {
      const [a, b] = [l[i - 1], l[i]],
        w = b[0] - a[0],
        h = b[1] - a[1],
        len = Math.hypot(w, h),
        at: Corner = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      if (len > 15) {
        const d = (r() - 0.5) * len * rough(at[1]);
        at[0] -= (h / len) * d;
        at[1] += (w / len) * d;
        o.push(at);
      }
      o.push(b);
    }
    l = o;
  }
  return l;
}
/** Round the corners of the slope a little, so it is one line and not a row of straight ones. */
function eased(p: Corner[]): Corner[] {
  const o: Corner[] = [p[0]];
  for (let i = 1; i < p.length - 1; i++) {
    const [a, b, c] = [p[i - 1], p[i], p[i + 1]];
    if (b[2]) {
      o.push(b);
      continue;
    }
    for (const t of [0.2, 0.5, 0.8]) {
      const u = 1 - t,
        s = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2],
        e = [(b[0] + c[0]) / 2, (b[1] + c[1]) / 2];
      o.push([
        u * u * s[0] + 2 * u * t * b[0] + t * t * e[0],
        u * u * s[1] + 2 * u * t * b[1] + t * t * e[1],
      ]);
    }
  }
  o.push(p[p.length - 1]);
  return o;
}
/** For every few pixels: how far inside each of the three outlines of its own side it is (below 0: outside). All in page pixels. */
export function hills({
  vw,
  vh,
  horizon,
  lip,
  pool,
  gap,
  top,
  bottom,
  step,
  narrow,
}: HillPlan): HillMap {
  const T = narrow ? NARROW : WIDE,
    w = Math.ceil(vw / step) + 1,
    h = Math.ceil((bottom - top) / step) + 1,
    out = new Float32Array(w * h * 4),
    Y = (d: number) =>
      d < 0
        ? horizon + d * vh
        : d <= 1
          ? horizon + d * (lip - horizon)
          : lip + (d - 1) * (pool - lip),
    half = vw / 2;
  const make = (side: keyof Sides, seed: number) =>
    T[side].map((line, i) => {
      const r = seeded(seed + i * 17),
        p = line.map(([x, d]): Corner => {
          const a =
            x === G ? half - gap * (1 + 0.16 * Math.max(0, d - 1)) : x * vw;
          return [side === 'left' ? a : vw - a, Y(d), i === 0 && d < -0.13];
        });
      return broken(
        eased(p),
        (y) =>
          y < horizon
            ? i
              ? 0.1
              : narrow
                ? 0.13
                : 0.2
            : y < lip - 20
              ? 0.11
              : 0.09,
        r
      );
    });
  const lines = [make('left', 5), make('right', 41)],
    GROUP = 12;
  /* the pieces of a line in handfuls, each with the box round it, so far ones are passed over at once */
  const sides = lines.map((s) =>
    s.map((l): Outline => {
      const n = l.length - 1,
        f = new Float64Array(n * 4),
        m = Math.ceil(n / GROUP),
        box = new Float64Array(m * 4);
      for (let i = 0; i < n; i++)
        f.set([l[i][0], l[i][1], l[i + 1][0], l[i + 1][1]], i * 4);
      for (let g = 0; g < m; g++) {
        const q = l.slice(g * GROUP, Math.min(n, (g + 1) * GROUP) + 1);
        box.set(
          [
            Math.min(...q.map((v) => v[0])),
            Math.min(...q.map((v) => v[1])),
            Math.max(...q.map((v) => v[0])),
            Math.max(...q.map((v) => v[1])),
          ],
          g * 4
        );
      }
      return { f, n, m, box, last: 0 };
    })
  );
  let best = 0,
    cross = 0;
  const group = (
    s: Outline,
    g: number,
    x: number,
    y: number,
    right: boolean
  ) => {
    const { f, n } = s;
    let hit = false;
    for (let q = g * GROUP, e = Math.min(n, q + GROUP); q < e; q++) {
      const z = q * 4,
        ax = f[z],
        ay = f[z + 1],
        ux = f[z + 2] - ax,
        uy = f[z + 3] - ay,
        px = x - ax,
        py = y - ay;
      let t = (px * ux + py * uy) / (ux * ux + uy * uy);
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const dx = px - ux * t,
        dy = py - uy * t,
        d = dx * dx + dy * dy;
      if (d < best) {
        best = d;
        hit = true;
      }
      if (ay > y !== ay + uy > y) {
        const X = ax + (py / uy) * ux;
        if (right ? X < x : X > x) cross++;
      }
    }
    if (hit) s.last = g;
  };
  for (let j = 0; j < h; j++) {
    const y = top + j * step;
    for (let i = 0; i < w; i++) {
      const x = i * step,
        right = x > half,
        three = sides[right ? 1 : 0],
        o = (j * w + i) * 4;
      for (let c = 0; c < 3; c++) {
        const s = three[c],
          B = s.box,
          first = s.last;
        best = 1e12;
        cross = 0;
        group(s, first, x, y, right);
        for (let g = 0; g < s.m; g++) {
          if (g === first) continue;
          const z = g * 4,
            dx = Math.max(B[z] - x, x - B[z + 2], 0),
            dy = Math.max(B[z + 1] - y, y - B[z + 3], 0);
          if (dx * dx + dy * dy < best || dy === 0) group(s, g, x, y, right);
        }
        /* inside: going towards the middle of the page you leave it once more than you come in */
        out[o + c] = Math.sqrt(best) * (cross % 2 ? 1 : -1);
      }
    }
  }
  return { w, h, out };
}
