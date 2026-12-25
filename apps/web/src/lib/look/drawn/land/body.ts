/**
 * Someone, facing us, arms open to the sun. No face, no hair, no clothes, no
 * outline: this only says how round they are at every point, and the page's
 * own rings swell where they pass over them (`someone` in `./shader`).
 * Everything is a share of their height; x from the middle of the belly, y
 * down from the crown. Ported as it was (`front/elements/body.js`).
 */
import type { Point } from './boxes';
import { clamp, mix, soft } from './ease';

/** How wide the arms go: `near` is the same gesture, drawn in for a narrow screen. */
export type Way = 'wide' | 'near';
interface Pose {
  spine: Point[];
  head: [number, number, number];
  knee: [Point, Point];
  ankle: [Point, Point];
  toe: [Point, Point];
}
interface Arms {
  arm: [[Point, Point, Point], [Point, Point, Point]];
  hand: Point;
}
/** From, to, how thick at each, and how softly it joins the rest. */
type Part = [Point, Point, number, number, number];
export interface Someone {
  w: number;
  h: number;
  out: Float32Array<ArrayBuffer>;
}

export const NAVEL: Point = [0, 0.415];
export const BOX: [number, number, number, number] = [-0.62, -0.12, 1.24, 1.2];
const { sin, cos, exp, abs, min, max, hypot, round, ceil } = Math;
const smin = (a: number, b: number, k: number) => {
  const h = max(k - abs(a - b), 0) / k;
  return min(a, b) - h * h * k * 0.25;
};
const cap = (
  x: number,
  y: number,
  a: Point,
  b: Point,
  ra: number,
  rb: number
) => {
  const u = b[0] - a[0],
    v = b[1] - a[1],
    t = clamp(((x - a[0]) * u + (y - a[1]) * v) / (u * u + v * v));
  return hypot(x - a[0] - u * t, y - a[1] - v * t) - (ra + (rb - ra) * t);
};
const oval = (
  x: number,
  y: number,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  q: number
) => {
  const a = x - cx,
    b = y - cy,
    c = cos(q),
    s = sin(q),
    u = a * c + b * s,
    v = -a * s + b * c;
  return (hypot(u / rx, v / ry) - 1) * min(rx, ry);
};
const along = (list: Point[], y: number) => {
  let i = 0;
  while (i < list.length - 2 && y > list[i + 1][0]) i++;
  const [a, b] = [list[i], list[i + 1]];
  return mix(a[1], b[1], soft(a[0], b[0], y));
};

const HALF: Point[] = [
  [0.17, 0.055],
  [0.2, 0.081],
  [0.235, 0.095],
  [0.275, 0.095],
  [0.32, 0.086],
  [0.365, 0.08],
  [0.41, 0.082],
  [0.455, 0.089],
  [0.5, 0.094],
  [0.54, 0.091],
];
/* Their weight is on the leg to the left of the picture; the other knee is easy. The middle of the body follows a slow curve. */
const POSE: Pose = {
  spine: [
    [0.1, 0.012],
    [0.2, 0.006],
    [0.3, -0.007],
    [0.425, 0],
    [0.53, 0.012],
  ],
  head: [0.02, 0.054, 0.17],
  knee: [
    [-0.052, 0.722],
    [0.08, 0.7],
  ],
  ankle: [
    [-0.072, 0.925],
    [0.108, 0.908],
  ],
  toe: [
    [-0.094, 0.972],
    [0.146, 0.952],
  ],
};
const ARMS: Record<Way, Arms> = {
  wide: {
    arm: [
      [
        [-0.094, 0.2],
        [-0.235, 0.205],
        [-0.385, 0.112],
      ],
      [
        [0.106, 0.196],
        [0.245, 0.222],
        [0.392, 0.142],
      ],
    ],
    hand: [0.72, 0.62],
  },
  near: {
    arm: [
      [
        [-0.094, 0.198],
        [-0.218, 0.194],
        [-0.338, 0.086],
      ],
      [
        [0.106, 0.194],
        [0.226, 0.208],
        [0.346, 0.11],
      ],
    ],
    hand: [0.86, 0.78],
  },
}; // a narrow screen: the same gesture, drawn in a little
export const SOLES: Point[] = [
  [-0.086, 0.966],
  [0.132, 0.946],
];

function shape(way: Way) {
  const P = { ...POSE, ...ARMS[way] },
    parts: Part[] = [],
    mid = (y: number) => along(P.spine, clamp(y, 0.1, 0.53));
  for (const i of [0, 1] as const) {
    const s = i ? 1 : -1,
      [S, E, W] = P.arm[i];
    // the arm is one bend, not two sticks
    const C: Point = [
        2 * E[0] - (S[0] + W[0]) / 2,
        2 * E[1] - (S[1] + W[1]) / 2,
      ],
      N = 7,
      thick = [0.041, 0.0375, 0.034, 0.031, 0.0305, 0.028, 0.0235, 0.0195];
    const bend = (t: number, k: 0 | 1) =>
      (1 - t) * (1 - t) * S[k] +
      2 * t * (1 - t) * mix(E[k], C[k], 0.8) +
      t * t * W[k];
    const on = (t: number): Point => [bend(t, 0), bend(t, 1)];
    for (let n = 0; n < N; n++)
      parts.push([on(n / N), on((n + 1) / N), thick[n], thick[n + 1], 0.012]);
    parts.push([
      [mid(0.29) + s * 0.062, 0.285],
      [S[0] * 0.99, S[1] + 0.014],
      0.03,
      0.03,
      0.04,
    ]);
    parts.push([
      [mid(0.16) + s * 0.012, 0.158],
      [mix(mid(0.18), S[0], 0.86), S[1] - 0.004],
      0.022,
      0.032,
      0.036,
    ]);
    // the hand: a palm and fingers that stay together at the root and only part near their ends, a thumb a little away
    const a = P.hand[i],
      d = [s * cos(a), -sin(a)],
      n = [d[1] * -s, d[0] * s],
      at = (u: number, v: number): Point => [
        W[0] + d[0] * u + n[0] * v,
        W[1] + d[1] * u + n[1] * v,
      ];
    parts.push([at(0.0, 0), at(0.044, 0.001), 0.0195, 0.0275, 0.02]);
    for (const [v, q, l] of [
      [-0.017, -0.2, 0.05],
      [-0.0055, -0.05, 0.066],
      [0.0065, 0.09, 0.062],
      [0.0175, 0.27, 0.044],
    ])
      parts.push([
        at(0.056, v),
        at(0.056 + cos(q) * l, v + sin(q) * l),
        0.0118,
        0.0068,
        0.014,
      ]);
    parts.push([at(0.018, -0.016), at(0.05, -0.052), 0.0135, 0.0085, 0.02]);
    // the leg
    const K = P.knee[i],
      A = P.ankle[i],
      T = P.toe[i],
      hip: Point = [mid(0.5) + s * 0.048, 0.5],
      calf: Point = [mix(K[0], A[0], 0.34) + s * 0.006, mix(K[1], A[1], 0.34)],
      th: Point = [mix(hip[0], K[0], 0.5) + s * 0.007, mix(hip[1], K[1], 0.5)];
    parts.push(
      [hip, th, 0.056, 0.054, 0.03],
      [th, K, 0.054, 0.0385, 0.02],
      [K, calf, 0.0385, 0.041, 0.016],
      [calf, A, 0.041, 0.023, 0.02]
    );
    const ball: Point = [mix(A[0], T[0], 0.62), mix(A[1], T[1], 0.72)];
    parts.push(
      [A, ball, 0.024, 0.028, 0.016],
      [ball, T, 0.028, 0.024, 0.014],
      [
        [T[0] - 0.013, T[1] + 0.001],
        [T[0] + 0.013, T[1] + 0.001],
        0.014,
        0.014,
        0.012,
      ]
    );
  }
  const [hx, hy, q] = P.head,
    chin: Point = [hx - sin(q) * 0.03, hy + cos(q) * 0.027];
  return {
    P,
    d: (x: number, y: number) => {
      let d = smin(
        oval(x, y, hx, hy, 0.05, 0.057, q),
        oval(x, y, chin[0], chin[1], 0.037, 0.034, q),
        0.03
      );
      d = smin(d, cap(x, y, chin, [mid(0.18), 0.18], 0.0245, 0.034), 0.014);
      const w = along(HALF, clamp(y, 0.17, 0.54)),
        dy = max(0.17 - y, y - 0.53, 0),
        dx = abs(x - mid(y)) - w;
      d = smin(d, dy > 0 ? hypot(max(dx, 0), dy) : dx * 0.97, 0.034);
      for (const [a, b, ra, rb, k] of parts) {
        if (
          x < min(a[0], b[0]) - 0.14 ||
          x > max(a[0], b[0]) + 0.14 ||
          y < min(a[1], b[1]) - 0.14 ||
          y > max(a[1], b[1]) + 0.14
        )
          continue;
        d = smin(d, cap(x, y, a, b, ra, rb), k);
      }
      return d;
    },
  };
}
/** `n` points to their height. Four numbers a point: how round (the rings bow by it), how much the line swells, how far it is turned from the sun, how near the body is. */
export function body(n: number, way: Way = 'wide'): Someone {
  const w = ceil(BOX[2] * n),
    h = ceil(BOX[3] * n),
    { P, d } = shape(way),
    sd = new Float32Array(w * h),
    X = (i: number) => BOX[0] + (i + 0.5) / n,
    Y = (j: number) => BOX[1] + (j + 0.5) / n;
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) sd[j * w + i] = min(0.4, d(X(i), Y(j)));
  const once = (a: Float32Array, r: number) => {
    const o = new Float32Array(a.length),
      p = new Float32Array(a.length),
      m = 2 * r + 1;
    for (let j = 0; j < h; j++) {
      let s = 0;
      for (let i = -r; i <= r; i++) s += a[j * w + clamp(i, 0, w - 1)];
      for (let i = 0; i < w; i++) {
        o[j * w + i] = s / m;
        s += a[j * w + min(w - 1, i + r + 1)] - a[j * w + max(0, i - r)];
      }
    }
    for (let i = 0; i < w; i++) {
      let s = 0;
      for (let j = -r; j <= r; j++) s += o[clamp(j, 0, h - 1) * w + i];
      for (let j = 0; j < h; j++) {
        p[j * w + i] = s / m;
        s += o[min(h - 1, j + r + 1) * w + i] - o[max(0, j - r) * w + i];
      }
    }
    return p;
  };
  const blur = (a: Float32Array, share: number) => {
    const r = max(1, round(share * n));
    return once(once(a, r), r);
  };
  const high = blur(
      sd.map((v) => (v < 0 ? 1 - exp(v / 0.019) : 0)),
      0.0068
    ),
    slope = new Float32Array(w * h),
    k = n * 0.03;
  for (let j = 1; j < h - 1; j++)
    for (let i = 1; i < w - 1; i++) {
      const q = j * w + i;
      slope[q] = clamp(
        0.52 -
          (high[q + w] - high[q - w]) * 0.5 * k * 0.95 -
          (high[q + 1] - high[q - 1]) * 0.5 * k * 0.42
      );
    } // the sun is above, a little to the left
  const shade = blur(slope, 0.005),
    near = blur(
      sd.map((v) => soft(0.03, -0.02, v)),
      0.03
    ),
    edge = blur(
      sd.map((v) => soft(0.006, -0.008, v)),
      0.0025
    ),
    out = new Float32Array(w * h * 4);
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const q = j * w + i,
        x = X(i),
        y = Y(j),
        reach = min(...P.arm.map((a) => hypot(x - a[2][0], y - a[2][1]))),
        hand = soft(0.17, 0.05, reach),
        head = soft(0.17, 0.12, y) * soft(0.1, 0.05, abs(x - P.head[0])),
        hips = exp(-((x / 0.09) ** 2) - ((y - 0.53) / 0.07) ** 2);
      out[q * 4] = high[q];
      out[q * 4 + 1] = max(
        soft(0.02, 0.56, high[q]),
        hand * edge[q] * mix(0.8, 0.5, soft(0.05, 0.13, reach))
      );
      out[q * 4 + 2] = mix(
        mix(
          mix(soft(0.16, 0.86, shade[q]), 0.46, 0.45 * head),
          0.34,
          0.85 * hips
        ),
        0.55,
        0.4 * hand
      );
      out[q * 4 + 3] = near[q];
    }
  return { w, h, out };
}
