/**
 * Where the water of Explore runs. It is always the same few ribbons, lying
 * side by side. While they touch they are one water. Any of them can come
 * away on its own path and, if it likes, come back. For every STEP pixels
 * down the page each ribbon has a left edge, a right edge, how far the water
 * has come, and how many lines it carries. Turning the water to one of them
 * only shares it out differently (`edges`).
 *
 * Where they run (`flow`) is worked out once for a page, in a worker, and is
 * plain numbers so that it can be handed over. Sharing them out is little
 * work, and is done on the page, a frame at a time, while the water turns.
 *
 * PURE, and ported as it was (`front/explore/water.js`): a number changed
 * here changes the picture that was approved.
 */
import type { Box } from '../land/boxes';

/** [y, x], or [y, how wide], in order down the page. */
export type Way = [number, number][];

/** One that comes away from the rest. */
export interface Ribbon {
  points: Way;
  /** It parts from the rest between these two. */
  leave: number;
  left: number;
  /** And is one with them again between these. Without them it does not return. */
  back?: number;
  home?: number;
  /** How far it swings from side to side, in pixels. */
  sway?: number;
}

export interface StreamsPlan {
  /** How large everything is drawn; 1 on a window 1440 wide. */
  k: number;
  /** The water while it is one, all the way down. */
  body: Way;
  /** Which way it is going at the very top. */
  lean?: number;
  /** [y, half its width]. */
  widths: Way;
  /** From left to right. Null stays with the rest all the way. */
  ribbons: readonly (Ribbon | null)[];
  /** Half the width of one by itself. */
  arm: number;
  /** Kept clear of. */
  boxes: readonly Box[];
  margin?: number;
  inset?: number;
  wander?: number;
  smooth?: number;
  turn?: number;
}

type Line = Float64Array<ArrayBuffer>;

/** One of them, a number for every STEP pixels down. */
interface Course {
  /** Its middle. */
  X: Line;
  /** 0 while it is with the rest, 1 where it runs by itself. */
  part: Line;
  swell: Line;
  /** The room beside it. Null for the one that never leaves the rest. */
  free: Line | null;
  far: Line;
  L: Line;
}

export interface Flow {
  /** The map they are written in (`edges`), in points. */
  cols: number;
  rows: number;
  /** How many steps down, and how many ribbons. */
  n: number;
  N: number;
  /** How many steps one row of the map holds. */
  per: number;
  y0: number;
  arm: number;
  /** Half the width of the water while it is one, and how much wider that is where it goes sideways. */
  W: Line;
  LB: Line;
  courses: Course[];
}

export const STEP = 4;

const soft = (at: number) => {
  const t = Math.min(1, Math.max(0, at));
  return t * t * (3 - 2 * t);
};

/** Through every point, and never past one: between two places at the same x it stays there. */
function through(p: Way, lean?: number): (y: number) => number {
  const n = p.length;
  const d: number[] = [];
  for (let i = 0; i < n - 1; i++)
    d.push((p[i + 1][1] - p[i][1]) / (p[i + 1][0] - p[i][0]));
  const m = p.map((_, i) => {
    if (i === 0) return lean ?? d[0];
    if (i === n - 1 || d[i - 1] * d[i] <= 0) return 0;
    return (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i]);
  });
  let i = 0;
  return (y) => {
    while (i < n - 2 && y > p[i + 1][0]) i++;
    while (i > 0 && y < p[i][0]) i--;
    const h = p[i + 1][0] - p[i][0];
    const t = Math.min(1, Math.max(0, (y - p[i][0]) / h));
    const u = 1 - t;
    return (
      p[i][1] * (1 + 2 * t) * u * u +
      m[i] * h * t * u * u +
      p[i + 1][1] * t * t * (3 - 2 * t) -
      m[i + 1] * h * t * t * u
    );
  };
}

/** Each one the middle of those round it, twice over; the ends stay. */
function ease(a: Line, r: number): Line {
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
}

/** How far a place is from the nearest thing beside it. Asked for down the page, in order. */
function clearOf(boxes: readonly Box[], k: number) {
  const sorted = [...boxes].sort((a, b) => a[1] - b[1]);
  const tall = Math.max(0, ...boxes.map(([, , , h]) => h)) + 30;
  let from = 0;
  return (y: number, x: number): number => {
    let c = 150 * k;
    if (from && sorted[from - 1][1] > y - tall) from = 0;
    while (from < sorted.length && sorted[from][1] < y - tall) from++;
    for (let q = from; q < sorted.length; q++) {
      const [left, top, w, h] = sorted[q];
      if (top > y + 14) break;
      if (y < top + h + 14)
        c = Math.min(c, x < left + w / 2 ? left - x : x - left - w);
    }
    return c;
  };
}

export function flow({
  k,
  body,
  lean = 0,
  widths,
  ribbons,
  arm,
  boxes,
  margin = 14,
  inset = margin,
  wander = 1,
  smooth = 20,
  turn = 12,
}: StreamsPlan): Flow {
  const y0 = body[0][0];
  const y1 = body[body.length - 1][0];
  const n = Math.ceil((y1 - y0) / STEP) + 1;
  const N = ribbons.length;
  const Y = (i: number) => y0 + i * STEP;
  const line = (f: (i: number) => number) =>
    Float64Array.from({ length: n }, (_, i) => f(i));
  const wide = through(widths);
  const near = clearOf(boxes, k);

  /** A way down through its points, wandering a little wherever there is room to. */
  const path = (points: Way, r: number, own?: (s: number) => number) => {
    const at = through(points, lean);
    const x = line((i) => at(Y(i)));
    const room = ease(
      line((i) =>
        Math.min(1, Math.max(0, (near(Y(i), x[i]) - 60 * k) / (150 * k)))
      ),
      18
    );
    return ease(
      x.map((v, i) => {
        const s = Y(i) / k;
        const drift =
          19 * Math.sin(s * 0.0083 + 1) + 8 * Math.sin(s * 0.0211 + 2.4);
        return (
          v +
          Math.min(1, i / 60) * (0.12 + 0.88 * room[i]) * wander * k * drift +
          (own ? own(s) * k : 0)
        );
      }),
      r
    );
  };

  const B = path(body, smooth);
  const nil = new Float64Array(n);
  const ones = new Float64Array(n).fill(1);
  const R = ribbons.map((ribbon, j) => {
    if (!ribbon) return { X: B, part: nil, swell: ones, alone: false };
    const { points, leave, left, back = 0, home, sway } = ribbon;
    const whole: Way = [
      ...body.filter(([y]) => y < leave + 1),
      ...points,
      ...(home
        ? body.filter(([y]) => y > home - 1)
        : ([[y1, points[points.length - 1][1]]] as Way)),
    ];
    /** 0 while it is with the rest, 1 where it runs by itself. */
    const part = line(
      (i) =>
        soft((Y(i) - leave) / (left - leave)) *
        (home ? 1 - soft((Y(i) - back) / (home - back)) : 1)
    );
    const X = path(
      whole,
      turn,
      sway
        ? (s) =>
            sway *
            (Math.sin(s * 0.0118 + j * 2.3) +
              0.5 * Math.sin(s * 0.0263 + j * 1.1))
        : undefined
    );
    const swell = sway
      ? line(
          (i) =>
            1 +
            0.34 * Math.sin((Y(i) / k) * 0.0101 + j * 1.7) +
            0.16 * Math.sin((Y(i) / k) * 0.0232 + j * 3.1)
        )
      : ones;
    return {
      X: X.map((v, i) => B[i] + (v - B[i]) * (1 - (1 - part[i]) ** 3)),
      part,
      swell,
      alone: true,
    };
  });

  // Never wider than there is room for beside it.
  const free = R.map(({ X, alone }) =>
    alone
      ? ease(
          line((i) => Math.max(4 * k, near(Y(i), X[i]) - inset)),
          14
        )
      : null
  );
  const freeB = ease(
    line((i) => Math.max(6 * k, near(Y(i), B[i]) - margin)),
    9
  );
  const W = ease(
    line((i) => Math.min(wide(Y(i)), freeB[i])),
    10
  );

  const far = R.map(({ X }) => {
    const s = new Float64Array(n);
    for (let i = 1; i < n; i++)
      s[i] = s[i - 1] + Math.min(STEP * 3.2, Math.hypot(X[i] - X[i - 1], STEP));
    return s;
  });
  /** How much wider it is across than it is thick, where it goes sideways. */
  const slant = (x: Line) =>
    line((i) =>
      Math.min(
        7,
        Math.hypot(
          1,
          (x[Math.min(n - 1, i + 2)] - x[Math.max(0, i - 2)]) / (4 * STEP)
        )
      )
    );
  const LB = slant(B);

  const cols = 1020;
  const per = Math.floor(cols / N);
  return {
    cols,
    rows: Math.ceil(n / per),
    n,
    N,
    per,
    y0,
    arm,
    W,
    LB,
    courses: R.map(({ X, part, swell }, j) => ({
      X,
      part,
      swell,
      free: free[j],
      far: far[j],
      L: slant(X),
    })),
  };
}

/**
 * Shares the water out: how much of it each has (together 1), and how many
 * lines there are in all. Four numbers for each ribbon, every STEP pixels:
 * left, right, how far it has come, lines. `out`: written over, where there is one.
 */
export function edges(
  { cols, rows, n, N, per, arm, W, LB, courses }: Flow,
  share: readonly number[],
  count: number,
  out = new Float32Array(cols * rows * 4)
): Float32Array<ArrayBuffer> {
  const e = courses.map(() => [0, 0]);
  const slot = new Float64Array(N);
  for (let i = 0; i < n; i++) {
    // What has not left yet lies side by side, and fills the width of it.
    let still = 0;
    for (let j = 0; j < N; j++) still += share[j] * (1 - courses[j].part[i]);
    let sum = 0;
    for (let j = 0; j < N; j++) {
      slot[j] =
        still > 1e-5 ? (share[j] * (1 - courses[j].part[i])) / still : share[j];
      sum += slot[j];
    }
    let at = 0;
    const o = (Math.floor(i / per) * cols + (i % per) * N) * 4;
    for (let j = 0; j < N; j++) {
      const { X, part, swell, free, far, L } = courses[j];
      const p = part[i];
      const s = slot[j] / sum;
      const own = free
        ? Math.min(arm * (share[j] * N) ** 0.85 * swell[i], free[i])
        : 0;
      const w = (s * W[i] * (1 - p) + own * p) * L[i];
      const c = X[i] + (-1 + 2 * at + s) * W[i] * LB[i] * (1 - p);
      e[j][0] = c - w;
      e[j][1] = c + w;
      at += s;
      out[o + j * 4 + 2] = far[i];
      out[o + j * 4 + 3] = Math.max(
        1.5,
        count * (s * (1 - p) + share[j] * 1.15 * p)
      );
    }
    // Two that would cross meet in the middle.
    for (let j = 0; j < N - 1; j++)
      if (e[j][1] > e[j + 1][0]) {
        const meet = (e[j][1] + e[j + 1][0]) / 2;
        e[j][1] = meet;
        e[j + 1][0] = meet;
      }
    for (let j = 0; j < N; j++) {
      out[o + j * 4] = e[j][0];
      out[o + j * 4 + 1] = Math.max(e[j][0] + 0.4, e[j][1]);
    }
  }
  return out;
}

/** Whose numbers they are: what a worker hands over instead of copying. */
export const buffersOf = ({ W, LB, courses }: Flow): ArrayBuffer[] => {
  const all = [
    W,
    LB,
    ...courses.flatMap(({ X, part, swell, free, far, L }) =>
      [X, part, swell, free, far, L].filter((line) => line !== null)
    ),
  ];
  // Some are the same for several of them.
  return [...new Set(all.map(({ buffer }) => buffer))];
};

/** What the banks are worked out from: where the water is (`edges`), and the page. */
export interface BanksPlan
  extends Pick<Flow, 'cols' | 'n' | 'N' | 'per' | 'y0'> {
  out: Float32Array<ArrayBuffer>;
  W: number;
  H: number;
  cell: number;
}
/** How far each part of the page is from the water, on a coarse grid: the first of two numbers a point. */
export interface Banks {
  out: Float32Array<ArrayBuffer>;
  w: number;
  h: number;
}

/** So that the lines of the land can run beside it. */
export function banks({
  out: edge,
  cols,
  n,
  N,
  per,
  y0,
  W,
  H,
  cell,
}: BanksPlan): Banks {
  const w = Math.ceil(W / cell);
  const h = Math.min(4096, Math.ceil(H / cell));
  const cy = H / h;
  const f = new Float64Array(w * h).fill(1e12);
  for (let r = 0; r < h; r++) {
    const y = (r + 0.5) * cy;
    const i = Math.min(n - 1, Math.round((y - y0) / STEP));
    if (i < 0) continue;
    const o = (Math.floor(i / per) * cols + (i % per) * N) * 4;
    for (let j = 0; j < N; j++) {
      const a = edge[o + j * 4];
      const b = edge[o + j * 4 + 1];
      const last = Math.min(w - 1, Math.ceil(b / cell));
      for (let c = Math.max(0, Math.floor(a / cell - 1)); c <= last; c++) {
        const x = (c + 0.5) * cell;
        const d = Math.max(0, a - x, x - b);
        if (d < cell) f[r * w + c] = Math.min(f[r * w + c], d * d);
      }
    }
  }
  spread(f, w, h, cell, cy);
  let o = Float32Array.from(f, Math.sqrt);
  for (let pass = 0; pass < 2; pass++) o = blur(o, w, h);
  // A map holds two numbers a point at the least (`../land/picture`).
  const out = new Float32Array(o.length * 2);
  for (let i = 0; i < o.length; i++) out[i * 2] = o[i];
  return { out, w, h };
}

/** The nearest water from everywhere, squared: down each column, then along each row (Felzenszwalb and Huttenlocher). */
function spread(
  f: Float64Array,
  w: number,
  h: number,
  cx: number,
  cy: number
): void {
  const n = Math.max(w, h);
  const v = new Int32Array(n);
  const z = new Float64Array(n + 1);
  const g = new Float64Array(n);
  const pass = (long: number, step: number, at: number, by: number) => {
    for (let q = 0; q < long; q++) g[q] = f[at + q * by];
    const s2 = step * step;
    let k = 0;
    v[0] = 0;
    z[0] = -Infinity;
    z[1] = Infinity;
    for (let q = 1; q < long; q++) {
      let s: number;
      do {
        const p = v[k];
        s = (g[q] / s2 + q * q - g[p] / s2 - p * p) / (2 * q - 2 * p);
      } while (s <= z[k] && --k > -1);
      k++;
      v[k] = q;
      z[k] = s;
      z[k + 1] = Infinity;
    }
    k = 0;
    for (let q = 0; q < long; q++) {
      while (z[k + 1] < q) k++;
      f[at + q * by] = ((q - v[k]) * step) ** 2 + g[v[k]];
    }
  };
  for (let c = 0; c < w; c++) pass(h, cy, c, w);
  for (let r = 0; r < h; r++) pass(w, cx, r * w, 1);
}

function blur(
  o: Float32Array<ArrayBuffer>,
  w: number,
  h: number
): Float32Array<ArrayBuffer> {
  const b = new Float32Array(o.length);
  for (let r = 0; r < h; r++)
    for (let c = 0; c < w; c++) {
      let s = 0;
      for (let y = -1; y <= 1; y++)
        for (let x = -1; x <= 1; x++)
          s +=
            o[
              Math.min(h - 1, Math.max(0, r + y)) * w +
                Math.min(w - 1, Math.max(0, c + x))
            ];
      b[r * w + c] = s / 9;
    }
  return b;
}
