/**
 * Pen lines lying side by side, as a stream or a strand: some inked, the
 * outer ones pale, one of them warm. Made once from where things stand, then
 * left alone: no canvas, and nothing runs while you scroll.
 */
import { noise, type Point, stroke, thru } from './pen';

/** The same path as points an even distance apart. */
function even(points: readonly Point[], step = 11): Point[] {
  const first = points[0];
  if (!first) return [];
  const out: Point[] = [first];
  let left = step;
  for (let i = 1; i < points.length; i++) {
    let [ax, ay] = points[i - 1] as Point;
    const [bx, by] = points[i] as Point;
    let d = Math.hypot(bx - ax, by - ay);
    while (d >= left) {
      const t = left / d;
      ax += (bx - ax) * t;
      ay += (by - ay) * t;
      out.push([ax, ay]);
      d -= left;
      left = step;
    }
    left -= d;
  }
  out.push(points.at(-1) ?? first);
  return out;
}

export const through = (points: readonly Point[]): Point[] => thru(points, 12);

/** A curve from `a` to `d`, setting off towards `b` and coming in from `c`. */
export function bezier(
  a: Point,
  b: Point,
  c: Point,
  d: Point,
  n = 36
): Point[] {
  return Array.from({ length: n + 1 }, (_, i): Point => {
    const t = i / n;
    const u = 1 - t;
    const along = (j: 0 | 1) =>
      u * u * u * a[j] +
      3 * u * u * t * b[j] +
      3 * u * t * t * c[j] +
      t * t * t * d[j];
    return [along(0), along(1)];
  });
}

export interface BundleOptions {
  /** How many lines, and how many of them are inked. */
  n?: number;
  on?: number;
  gap?: number;
  w?: number;
  seed?: number;
  /** How wide it is at each end: 1 as the middle, 2 comes apart. */
  from?: number;
  to?: number;
  /** How far it wanders, in pixels. */
  sway?: number;
  taper?: number;
}

export interface Bundle {
  pale: string;
  /** One line that catches the light, when there are enough. */
  lit: string;
  ink: string;
}

export function bundle(
  centre: readonly Point[],
  {
    n = 6,
    on = n,
    gap = 3,
    w = 1.7,
    seed = 1,
    from = 1,
    to = 1,
    sway = 0,
    taper = 0.06,
  }: BundleOptions = {}
): Bundle {
  const normalAt = (points: readonly Point[], i: number): Point => {
    const q = points[i] as Point;
    const a = points[i - 1] ?? q;
    const b = points[i + 1] ?? q;
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const m = Math.hypot(dx, dy) || 1;
    return [-dy / m, dx / m];
  };
  let line = even(centre);
  if (sway) {
    const m = line.length - 1;
    const base = line;
    line = base.map((q, i) => {
      const [nx, ny] = normalAt(base, i);
      const k =
        (noise(i * 0.085, seed * 3.7) - 0.5) *
        sway *
        Math.min(1, i / 9, (m - i) / 5);
      return [q[0] + nx * k, q[1] + ny * k] as const;
    });
  }
  const all = line.length - 1 || 1;
  const normals = line.map((_, i) => normalAt(line, i));
  const ease = (v: number) => v * v * (3 - 2 * v);
  const wide = (t: number) =>
    (from + (1 - from) * ease(Math.min(1, t * 4))) *
    (to + (1 - to) * ease(Math.min(1, (1 - t) * 4)));
  // The inked ones lie in the middle, the pale ones at the sides.
  const rank = [...Array(n).keys()].sort(
    (a, b) => Math.abs(a - (n - 1) / 2) - Math.abs(b - (n - 1) / 2)
  );
  const inked = new Set(rank.slice(0, on));
  const warm = n > 4 ? rank[2] : -1;
  const out: Bundle = { pale: '', lit: '', ink: '' };
  for (let k = 0; k < n; k++) {
    const s = seed * 7.3 + k * 2.1;
    const d = stroke(
      line.map((q, i): Point => {
        const o =
          ((k - (n - 1) / 2) * gap + (noise(i * 0.16, s) - 0.5) * gap * 1.5) *
          wide(i / all);
        const [nx, ny] = normals[i] as Point;
        return [q[0] + nx * o, q[1] + ny * o];
      }),
      {
        w: w * (0.7 + 0.75 * noise(k * 1.7, seed)),
        seed: s,
        swell: 0.85,
        taper,
        every: 34,
        places: 1,
      }
    );
    if (k === warm) out.lit = d;
    else if (inked.has(k)) out.ink += d;
    else out.pale += d;
  }
  return out;
}
