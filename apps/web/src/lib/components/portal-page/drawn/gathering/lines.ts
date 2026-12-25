/**
 * Drawing, as plain sums. A line here is drawn by a hand: it is sure, and its
 * course and its weight change a little all the way along. PURE, and the same
 * every time for the same seed.
 */

export type Point = readonly [number, number];
/** x, y, x, y …, a few pixels apart. */
export type Course = Float64Array;
/** A number all the way along, or one for each share of the length (0 to 1), each length so far, or each point. */
export type Along =
  | number
  | ((share: number, far: number, i: number) => number);

export const clamp = (v: number, a = 0, b = 1): number =>
  Math.min(b, Math.max(a, v));
export const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
/** Slow at both ends, 0 to 1. */
export function ease(x: number): number {
  const t = clamp(x);
  return t * t * t * (t * (6 * t - 15) + 10);
}
/** A tenth of a pixel is as fine as a path has to say. */
export const tenth = (v: number): number => Math.round(v * 10) / 10;

const chance = (i: number, seed: number): number => {
  const s = Math.sin(i * 127.1 + seed * 311.7) * 43758.5453;
  return (s - Math.floor(s)) * 2 - 1;
};
/** A slow wander between -1 and 1. */
export function wander(x: number, seed: number): number {
  const i = Math.floor(x);
  const f = x - i;
  return mix(chance(i, seed), chance(i + 1, seed), f * f * (3 - 2 * f));
}

/* ── Courses ── */
export const points = (P: Course): number => P.length / 2;
const between = (P: Course, i: number): number =>
  Math.hypot(P[i * 2] - P[i * 2 - 2], P[i * 2 + 1] - P[i * 2 - 1]);
function lengthOf(P: Course): number {
  let long = 0;
  for (let i = 1; i < points(P); i++) long += between(P, i);
  return long;
}
const apart = (a: Point, b: Point): number =>
  Math.hypot(b[0] - a[0], b[1] - a[1]);

function courseOf(
  at: (t: number) => Point,
  rough: number,
  step: number
): Course {
  const n = Math.max(2, Math.ceil(rough / step));
  const P = new Float64Array((n + 1) * 2);
  for (let i = 0; i <= n; i++) {
    const [x, y] = at(i / n);
    P[i * 2] = x;
    P[i * 2 + 1] = y;
  }
  return P;
}
/** Held at both ends and left to hang. */
export const hang = (a: Point, b: Point, sag: number, step = 11): Course =>
  courseOf(
    (t) => [mix(a[0], b[0], t), mix(a[1], b[1], t) + 4 * sag * t * (1 - t)],
    apart(a, b) + sag,
    step
  );
/** One smooth bend, by four points. */
export const bend = (
  a: Point,
  b: Point,
  c: Point,
  d: Point,
  step = 11
): Course =>
  courseOf(
    (t) => {
      const u = 1 - t;
      const p = u * u * u;
      const q = 3 * u * u * t;
      const r = 3 * u * t * t;
      const s = t * t * t;
      return [
        p * a[0] + q * b[0] + r * c[0] + s * d[0],
        p * a[1] + q * b[1] + r * c[1] + s * d[1],
      ];
    },
    apart(a, b) + apart(b, c) + apart(c, d),
    step
  );
/** Through every point, with no corner. */
export function through(K: readonly Point[], step = 11): Course {
  const n = K.length;
  const lean = K.map((_, i): Point => {
    const a = Math.max(0, i - 1);
    const b = Math.min(n - 1, i + 1);
    return [(K[b][0] - K[a][0]) / (b - a), (K[b][1] - K[a][1]) / (b - a)];
  });
  const out: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    const parts = Math.max(2, Math.round(apart(K[i], K[i + 1]) / step));
    for (let j = 0; j < parts; j++) {
      const t = j / parts;
      const a = 2 * t ** 3 - 3 * t * t + 1;
      const b = t ** 3 - 2 * t * t + t;
      const c = -2 * t ** 3 + 3 * t * t;
      const d = t ** 3 - t * t;
      for (const k of [0, 1] as const)
        out.push(
          a * K[i][k] + b * lean[i][k] + c * K[i + 1][k] + d * lean[i + 1][k]
        );
    }
  }
  out.push(...K[n - 1]);
  return Float64Array.from(out);
}
/** One after another. Where two meet, the point is there once. */
export function join(...courses: Course[]): Course {
  const out: number[] = [];
  for (const P of courses) {
    const meets =
      out.length > 0 &&
      Math.hypot(P[0] - out[out.length - 2], P[1] - out[out.length - 1]) < 2;
    for (let i = meets ? 2 : 0; i < P.length; i++) out.push(P[i]);
  }
  return Float64Array.from(out);
}
/** Which way it runs at a point, one long. */
function heading(P: Course, i: number): Point {
  const a = Math.max(0, i - 1) * 2;
  const b = Math.min(points(P) - 1, i + 1) * 2;
  const dx = P[b] - P[a];
  const dy = P[b + 1] - P[a + 1];
  const long = Math.hypot(dx, dy) || 1;
  return [dx / long, dy / long];
}
/** Moved over by so much at each share of its points, to the right as you go. */
export function beside(P: Course, by: (share: number) => number): Course {
  const n = points(P);
  const Q = new Float64Array(P.length);
  for (let i = 0; i < n; i++) {
    const [dx, dy] = heading(P, i);
    const o = by(i / (n - 1));
    Q[i * 2] = P[i * 2] - dy * o;
    Q[i * 2 + 1] = P[i * 2 + 1] + dx * o;
  }
  return Q;
}

/**
 * The same course as a hand would take it. `life` is how far it may stray, in
 * pixels. Its two ends stay where they are held.
 */
export function drawn(P: Course, seed: number, life = 3): Course {
  const Q = new Float64Array(P.length);
  const from = seed * 97;
  const end = from + lengthOf(P);
  let s = from;
  for (let i = 0; i < points(P); i++) {
    if (i) s += between(P, i);
    const [dx, dy] = heading(P, i);
    const o =
      life *
      (0.74 * wander(s / 260, seed) +
        0.26 * wander(s / 118, seed + 9) +
        0.05 * wander(s / 44, seed + 17)) *
      ease((s - from) / 110) *
      ease((end - s) / 110);
    Q[i * 2] = P[i * 2] - dy * o;
    Q[i * 2 + 1] = P[i * 2 + 1] + dx * o;
  }
  return Q;
}

/**
 * The ink of it, as a path: `wide` pixels, `side` pixels to the right of the
 * course. Both edges have their own small roughness, and none at the ends, so
 * two lengths of one line meet.
 */
export function ink(P: Course, wide: Along, seed = 1, side: Along = 0): string {
  const right: string[] = [];
  const left: string[] = [];
  const total = lengthOf(P) || 1;
  let s = 0;
  for (let i = 0; i < points(P); i++) {
    if (i) s += between(P, i);
    const [dx, dy] = heading(P, i);
    const k = typeof wide === 'number' ? wide : wide(s / total, s, i);
    const o = typeof side === 'number' ? side : side(s / total, s, i);
    const swell =
      Math.min(k * 0.3, 2.2 + k * 0.03) * ease(s / 70) * ease((total - s) / 70);
    const h =
      0.5 *
      (k +
        swell *
          (0.8 * wander(s / 230, seed + 3) + 0.3 * wander(s / 96, seed + 5)));
    const rough = Math.min(1, k / 5) * (k > 14 ? 0.6 : 0.8);
    const a = o + h + rough * 0.5 * wander(s / 37, seed + 31);
    const b = o - h + rough * 0.5 * wander(s / 41, seed + 41);
    const x = P[i * 2];
    const y = P[i * 2 + 1];
    right.push(`${tenth(x - dy * a)} ${tenth(y + dx * a)}`);
    left.push(`${tenth(x - dy * b)} ${tenth(y + dx * b)}`);
  }
  return `M${right.join('L')}L${left.reverse().join('L')}Z`;
}

/** A shape whose sides are courses and corners, in order. */
export function shape(...parts: readonly (Course | Point)[]): Point[] {
  const out: Point[] = [];
  for (const part of parts) {
    if (part instanceof Float64Array)
      for (let i = 0; i < part.length; i += 2) out.push([part[i], part[i + 1]]);
    else out.push(part);
  }
  return out;
}
export const area = (corners: readonly Point[]): string =>
  `M${corners.map(([x, y]) => `${tenth(x)} ${tenth(y)}`).join('L')}Z`;

/** The same course, from its other end. */
export function backwards(P: Course): Course {
  const out = new Float64Array(P.length);
  for (let i = 0; i < P.length; i += 2) {
    out[i] = P[P.length - 2 - i];
    out[i + 1] = P[P.length - 1 - i];
  }
  return out;
}
/** The same course, turned over from left to right on a page this wide. */
export const flip = (P: Course, width: number): Course =>
  P.map((v, i) => (i % 2 ? v : width - v));

/** How high a course is at an x, where it first comes there; null where it never does. */
export function heightAt(P: Course, x: number): number | null {
  for (let i = 2; i < P.length; i += 2)
    if (P[i - 2] <= x !== P[i] <= x)
      return mix(P[i - 1], P[i + 1], (x - P[i - 2]) / (P[i] - P[i - 2]));
  return null;
}
/** How far across it is at a height. */
export function acrossAt(P: Course, y: number): number | null {
  for (let i = 2; i < P.length; i += 2)
    if (P[i - 1] <= y !== P[i + 1] <= y)
      return mix(P[i - 2], P[i], (y - P[i - 1]) / (P[i + 1] - P[i - 1]));
  return null;
}
/** The part of it between two shares of its points. Never less than two. */
export function part(P: Course, from: number, to: number): Course {
  const last = points(P) - 1;
  const a = Math.floor(clamp(from) * last) * 2;
  const b = Math.max(a + 4, Math.ceil(clamp(to) * last) * 2 + 2);
  return P.slice(a, b);
}
/** How far along a course its nearest point to this one is, 0 to 1. */
export function shareAt(P: Course, [x, y]: Point): number {
  const total = lengthOf(P) || 1;
  let s = 0;
  let best = 0;
  let near = 1e9;
  for (let i = 0; i < points(P); i++) {
    if (i) s += between(P, i);
    const d = Math.hypot(P[i * 2] - x, P[i * 2 + 1] - y);
    if (d < near) {
      near = d;
      best = s;
    }
  }
  return best / total;
}

export interface Hatch {
  /** How steeply the lines run: 0 level, a quarter turn plumb. */
  angle?: number;
  pitch: number;
  /** How dark it is there, 0 to 1. n: which line it is on. */
  tone: (x: number, y: number, n: number) => number;
  seed?: number;
  color: string | CanvasGradient;
  step?: number;
  /** They close little by little, for lines that hold a photograph's own colours. */
  shuts?: boolean;
}
/**
 * Tone made of lines, as an engraver makes it: where it is darker each line is
 * heavier, until they close. Nothing is ever a wash.
 */
export function hatch(
  c: CanvasRenderingContext2D,
  w: number,
  h: number,
  { angle = 0, pitch, tone, seed = 3, color, step = 5, shuts = false }: Hatch
): void {
  const co = Math.cos(angle);
  const si = Math.sin(angle);
  const us = [0, w * co, h * si, w * co + h * si];
  const vs = [0, -w * si, h * co, h * co - w * si];
  const u0 = Math.min(...us);
  const v1 = Math.max(...vs);
  const steps = Math.ceil((Math.max(...us) - u0) / step);
  const sway = new Float32Array(steps + 1);
  for (let i = 0; i <= steps; i++)
    sway[i] =
      0.3 * pitch * wander((u0 + i * step) / 190, seed) +
      0.34 * pitch * wander((u0 + i * step) / 87, seed + 4);

  c.fillStyle = color;
  c.beginPath();
  let left: number[] = [];
  let right: number[] = [];
  /** One stroke is done: down its one side and up the other. */
  const close = () => {
    if (left.length > 2) {
      c.moveTo(left[0], left[1]);
      for (let k = 2; k < left.length; k += 2) c.lineTo(left[k], left[k + 1]);
      for (let k = right.length - 2; k >= 0; k -= 2)
        c.lineTo(right[k], right[k + 1]);
      c.closePath();
    }
    left = [];
    right = [];
  };
  const first = Math.floor(Math.min(...vs) / pitch) - 1;
  for (let n = first; n * pitch < v1 + pitch; n++) {
    for (let i = 0; i <= steps; i++) {
      const u = u0 + i * step;
      const v = (n + 0.5) * pitch + sway[i];
      const x = u * co - v * si;
      const y = u * si + v * co;
      const out =
        x < -pitch ||
        y < -pitch - step ||
        x > w + pitch ||
        y > h + pitch + step;
      const t = out ? 0 : tone(x, y, n);
      const k = out ? 0 : pitch * weight(t, u / 74 + n * 3.1, seed + (n % 13));
      if (k < 0.3) {
        close();
        continue;
      }
      const a = k / 2;
      left.push(x - si * a, y + co * a);
      right.push(x + si * a, y - co * a);
    }
    close();
  }
  c.fill();

  /** How much of its room a line fills, where it is this dark. */
  function weight(t: number, at: number, own: number): number {
    if (shuts)
      return (
        t * 0.95 * (1 + 0.16 * (1 - t * t) * wander(at, own)) +
        0.2 * ease((t - 0.72) / 0.28)
      );
    return t >= 0.97 ? 1.16 : t * 0.95 * (1 + 0.16 * wander(at, own));
  }
}
