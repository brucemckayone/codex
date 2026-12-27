/**
 * The pen of the drawn look: plain arithmetic that turns points into the
 * outline of a line that swells and thins, as ink does. No DOM and no
 * randomness (the "noise" is a fixed function of its input), so the server
 * and the browser draw the same picture and a page never redraws itself.
 */

export type Point = readonly [number, number];

const hash = (n: number): number => {
  const s = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return s - Math.floor(s);
};

/** A smooth, repeatable unevenness between 0 and 1. */
export function noise(x: number, seed = 0): number {
  const i = Math.floor(x);
  const f = x - i;
  const u = f * f * (3 - 2 * f);
  return hash(i + seed * 57.3) * (1 - u) + hash(i + 1 + seed * 57.3) * u;
}

export const clamp = (x: number, a = 0, b = 1): number =>
  Math.min(b, Math.max(a, x));
export const mix = (a: number, b: number, t: number): number => a + (b - a) * t;

const at = <T>(list: readonly T[], i: number, or: T): T => list[i] ?? or;

/** A smooth curve through a few points. */
export function thru(points: readonly Point[], n = 10): Point[] {
  const out: Point[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const b = points[i] as Point;
    const c = points[i + 1] as Point;
    const a = at(points, i - 1, b);
    const d = at(points, i + 2, c);
    for (let k = 0; k < n; k++) {
      const t = k / n;
      const t2 = t * t;
      const t3 = t2 * t;
      const along = (j: 0 | 1) =>
        0.5 *
        (2 * b[j] +
          (c[j] - a[j]) * t +
          (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t2 +
          (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t3);
      out.push([along(0), along(1)]);
    }
  }
  const last = points.at(-1);
  if (last) out.push(last);
  return out;
}

/** Straight from point to point, with points between for the pen to swell at. */
export function flat(points: readonly Point[], n = 6): Point[] {
  const out: Point[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i] as Point;
    const b = points[i + 1] as Point;
    for (let k = 0; k < n; k++) {
      out.push([mix(a[0], b[0], k / n), mix(a[1], b[1], k / n)]);
    }
  }
  const last = points.at(-1);
  if (last) out.push(last);
  return out;
}

/** Part of an uneven circle. Angles in turns, from the top, clockwise. */
export function arc(
  cx: number,
  cy: number,
  r: number,
  from = 0,
  to = 1,
  { seed = 1, wobble = 0.018, n = 90 } = {}
): Point[] {
  const out: Point[] = [];
  const m = Math.max(4, Math.round(n * Math.abs(to - from)));
  for (let i = 0; i <= m; i++) {
    const t = from + ((to - from) * i) / m;
    const u = (((t % 1) + 1) % 1) * Math.PI * 2;
    const k =
      1 +
      wobble *
        (Math.sin(u * 2 + seed) * 0.6 +
          Math.sin(u * 3 + seed * 2.3) * 0.5 +
          Math.sin(u * 5 + seed * 4.1) * 0.3);
    out.push([cx + Math.sin(u) * r * k, cy - Math.cos(u) * r * k]);
  }
  return out;
}

export interface PenOptions {
  /** How thick the line is at its middle. */
  w?: number;
  seed?: number;
  /** How much it thickens and thins, 0 to 1. */
  swell?: number;
  /** How much of each end comes to a point, 0 to 1. */
  taper?: number;
  /** How far apart its swells are. */
  every?: number;
  /** Decimal places kept: fewer is a shorter path. */
  places?: 1 | 2;
}

/** The `d` of a filled shape: one stroke of the pen along the points. */
export function stroke(
  points: readonly Point[],
  {
    w = 1.8,
    seed = 1,
    swell = 0.5,
    taper = 0.1,
    every = 16,
    places = 2,
  }: PenOptions = {}
): string {
  const unit = places === 1 ? 10 : 100;
  const round = (v: number) => Math.round(v * unit) / unit;
  let length = 0;
  const along = points.map((q, i) => {
    const before = points[i - 1];
    if (before) length += Math.hypot(q[0] - before[0], q[1] - before[1]);
    return length;
  });
  const all = length || 1;
  const left: Point[] = [];
  const right: Point[] = [];
  points.forEach((q, i) => {
    const a = at(points, i - 1, q);
    const b = at(points, i + 1, q);
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const m = Math.hypot(dx, dy) || 1;
    const here = along[i] ?? 0;
    const t = here / all;
    const end = taper ? Math.min(1, 0.25 + Math.min(t, 1 - t) / taper) : 1;
    const k =
      (w / 2) * end * (1 - swell + 2 * swell * noise(here / every, seed));
    left.push([q[0] - (dy / m) * k, q[1] + (dx / m) * k]);
    right.push([q[0] + (dy / m) * k, q[1] - (dx / m) * k]);
  });
  const outline = [...left, ...right.reverse()];
  return `M${outline.map((q) => `${round(q[0])} ${round(q[1])}`).join('L')}Z`;
}
