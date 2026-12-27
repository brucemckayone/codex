/**
 * The shapes themselves: uneven, one inside the next, each cut to clear the
 * words it stands round. A few long runs met by worn corners, never level, and
 * most of them leave the screen somewhere. PURE.
 */
import { clamp, mix, N, type Point, type Ring, TURN } from './light';

export interface Rect {
  l: number;
  r: number;
  t: number;
  b: number;
}
/** Which way it lies in degrees (0 is right, 90 is down), how far off the words, and how it bows: more than nothing is out in the middle. */
export type Run = readonly [way: number, off: number, bow: number];
export interface Cut {
  /** How worn its corners are, how far it strays, and how large the drawing is. */
  worn: number;
  stray: number;
  size: number;
  /** Words it has to stay above: the next row of the overview. */
  not?: Rect;
}

const own = (seed: number, i: number): number => {
  const v = Math.sin(seed * 127.1 + i * 311.7) * 43758.5453;
  return v - Math.floor(v);
};
/** Each point of a ring lies this way from its middle. */
const WAYS = Array.from({ length: N }, (_, i) => (i / N) * TURN);
const COS = Float64Array.from(WAYS, Math.cos);
const SIN = Float64Array.from(WAYS, Math.sin);
/** N is a power of two, so this goes round without a division. */
const LAST = N - 1;

/** Evened out a little, three times. */
function even(r: Ring): Ring {
  let from = r;
  for (let n = 0; n < 3; n++) {
    const to = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      let sum = 0;
      for (let j = -4; j <= 4; j++) sum += from[(i + j) & LAST];
      to[i] = sum / 9;
    }
    from = to;
  }
  return from;
}
/** The next one never crosses the last. */
export function outside(r: Ring, last: Ring, gap: number): Ring {
  return even(r.map((v, i) => Math.max(v, last[i] + gap)));
}

/**
 * The page is read again when its letters have come, and when the guide's
 * photograph has. Most of its shapes are the same then, and each is 512 points
 * drawn many times over: so the last ones are kept. None is ever written to.
 */
const kept = new Map<string, Ring>();
const KEEP = 400;
export function ring(...of: Parameters<typeof cutOut>): Ring {
  const key = JSON.stringify(of);
  const had = kept.get(key);
  if (had) return had;
  if (kept.size >= KEEP) kept.clear();
  const own = cutOut(...of);
  kept.set(key, own);
  return own;
}

function cutOut(
  c: Point,
  rects: readonly Rect[],
  runs: readonly Run[],
  seed: number,
  { worn, stray, size, not }: Cut
): Ring {
  const corners = rects.flatMap(({ l, r, t, b }): Point[] => [
    [l, t],
    [r, t],
    [r, b],
    [l, b],
  ]);
  const sides = runs.map(([way, off, bow]) => {
    const w = (way * Math.PI) / 180;
    const reach = Math.max(
      0,
      ...corners.map(
        ([x, y]) => (x - c[0]) * Math.cos(w) + (y - c[1]) * Math.sin(w)
      )
    );
    return { w, h: reach + off, bow: bow / 1000 / size, at: Number.NaN };
  });
  /** How far off each side is, every way; -1 where it cannot be met. Worked out again only when the side has moved. */
  const met = sides.map(() => new Float64Array(N));
  function meet(side: (typeof sides)[number], far: Float64Array): void {
    if (side.at === side.h) return;
    side.at = side.h;
    for (let i = 0; i < N; i++) {
      const g = Math.cos(WAYS[i] - side.w);
      if (g < 0.03) {
        far[i] = -1;
        continue;
      }
      const k = Math.sin(WAYS[i] - side.w);
      let v = side.h / g;
      for (let n = 0; n < 4; n++) {
        const bowed = clamp(
          side.bow * (v * k) ** 2,
          -2.2 * side.h,
          0.45 * side.h
        );
        v = Math.max(20, (side.h - bowed) / g);
      }
      far[i] = v;
    }
  }
  const [p1, p2, p3, p4] = [20, 21, 22, 23].map((i) => own(seed, i) * TURN);
  const f = 1 / size;
  const strays = (x: number, y: number) =>
    stray *
    (0.62 * Math.sin((0.0041 * x + 0.0026 * y) * f + p1) +
      0.4 * Math.sin((0.0072 * y - 0.0035 * x) * f + p2) +
      0.13 * Math.sin((0.0165 * x + 0.012 * y) * f + p3) +
      0.045 * Math.sin(0.041 * (x - y) * f + p4));
  const points = rects.flatMap((q) =>
    Array.from({ length: 13 }, (_, k): Point[] => {
      const x = mix(q.l, q.r, k / 12);
      const y = mix(q.t, q.b, k / 12);
      return [
        [x, q.t],
        [x, q.b],
        [q.l, y],
        [q.r, y],
      ];
    }).flat()
  );

  /** Every side as a run of its own, and where two meet the corner is worn away. */
  const drawn = (): Ring => {
    const r = new Float32Array(N);
    sides.forEach((side, j) => {
      meet(side, met[j]);
    });
    for (let i = 0; i < N; i++) {
      let near = 1e9;
      for (const far of met) if (far[i] >= 0 && far[i] < near) near = far[i];
      let sum = 0;
      for (const far of met)
        if (far[i] >= 0) sum += Math.exp(-(far[i] - near) / worn);
      r[i] = near - worn * Math.log(sum);
      r[i] += strays(r[i] * COS[i] + c[0], r[i] * SIN[i] + c[1]);
    }
    if (not) stayAbove(r, not);
    return even(r);
  };
  function stayAbove(r: Ring, row: Rect): void {
    for (let i = 0; i < N; i++) {
      const down = SIN[i];
      if (down <= 0.02) continue;
      const v = (row.t - 14 * size - c[1]) / down;
      const x = v * COS[i] + c[0];
      const far = Math.max(row.l - x, x - row.r, 0);
      r[i] = Math.min(r[i], v + far * 0.35);
    }
  }

  // Drawn again, a little further out where it came too near a word, until none is crossed.
  for (let pass = 0; ; pass++) {
    const r = drawn();
    let bad = false;
    for (const [x, y] of points) {
      const dx = x - c[0];
      const dy = y - c[1];
      const a = Math.atan2(dy, dx);
      const i = Math.round(((a / TURN + 1) % 1) * N) % N;
      const need = Math.hypot(dx, dy) + 16 * size - r[i];
      if (need <= 0) continue;
      bad = true;
      let nearest = sides[0];
      for (const side of sides)
        if (Math.cos(a - side.w) / side.h > Math.cos(a - nearest.w) / nearest.h)
          nearest = side;
      nearest.h += Math.min(need, 6) * 0.5;
    }
    if (!bad || pass > 80) return r;
  }
}
