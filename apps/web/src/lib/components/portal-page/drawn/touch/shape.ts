/**
 * Where the wall is worn through, worked out as plain numbers: no DOM, no
 * drawing. An opening is a box in page pixels (it may be far larger than the
 * screen) whose four edges wander, step and break as stone does.
 *
 * `shaders.ts` works out the same edge with the same sums, so the words and
 * the picture always agree about where it is. Change one, change the other.
 */

/** left, top, right, bottom, in page pixels. */
export interface Box {
  l: number;
  t: number;
  r: number;
  b: number;
}
export type Pair = readonly [number, number];
/** Which edge gives way: 0 top, 1 left, 2 right, 3 bottom. */
export type Edge = 0 | 1 | 2 | 3;
/** Where the wall gives way to a hand: where along the edge, how wide, how far, and how far is a lot. */
export type Give = readonly [number, number, number, number];
/** An opening's sides at one height: left, right, how worn, how plain, how thick the wall, how far to the picture, and where the eye is. */
export type Side = readonly [
  number,
  number,
  number,
  number,
  number,
  number,
  number,
];

export interface Opening extends Box {
  /** How wide the page is. */
  wide: number;
  /** How far the wall goes back, in screens. */
  thick: number;
  /** How far its edges stray, how long they take over it, and which way they go. */
  amp: number;
  wave: number;
  seed: number;
  /** Where the eye was when it was drawn. */
  ex: number;
  ey: number;
  /** Its edges lie across the page. */
  level?: boolean;
  /** It stands upright, with only its left edge to see. */
  upright?: boolean;
  /** Its sides at any height: the first opening runs on down the page. */
  side?: (y: number) => Side;
  /** How far each side stands from there just now. */
  shift?: (y: number) => Pair | null;
  give?: Give;
  gside?: Edge;
}

const fraction = (x: number): number => x - Math.floor(x);
export const clamp = (x: number, a = 0, b = 1): number =>
  Math.min(b, Math.max(a, x));
/** Slow at both ends, from a to b. */
export function smooth(a: number, b: number, x: number): number {
  const k = clamp((x - a) / (b - a));
  return k * k * (3 - 2 * k);
}
const TURN = 6.2832;

/** A long run, then a short step back: how stone breaks. */
function chip(x: number): number {
  const f = fraction(x * 0.159155);
  return (f < 0.8 ? f / 0.8 : (1 - f) / 0.2) * 2 - 1;
}
/** The wall lies in four beds of uneven thickness, and each breaks off at its own place. */
function bed(z: number): Pair {
  const u = clamp(z, 0, 0.9999) ** 0.8 * 4;
  const j = Math.min(Math.floor(u), 3);
  return [j, smooth(0.7, 1, u - j)];
}
const ownWay = (t: number, j: number, s: number): number =>
  0.11 * Math.sin(t * 1.9 + j * 2.4 + s * 1.3) +
  0.08 * chip(t * 3.7 + j * 4.1 + s * 2.2);
/** How far an edge strays at `t` along it, `z` of the way back through the wall. */
export function wander(t: number, s: number, z: number): number {
  const [j, k] = bed(z);
  const rough = 0.5 + 0.5 * Math.sin(t * 1.31 + s * 2.1);
  return (
    0.6 * Math.sin(t + s + z * 0.5) +
    0.2 * Math.sin(t * 2.17 + s * 1.7 + 1.3) +
    rough *
      (0.17 * chip(t * 5.3 + s * 3.1) + 0.075 * chip(t * 13.1 + s * 5.3)) +
    0.022 * chip(t * 31 + s * 7) +
    ownWay(t, j, s) * (1 - k) +
    ownWay(t, j + 1, s) * k
  );
}
function lip(z: number): number {
  const [j, k] = bed(z);
  return 0.9 * (1 - (j * 0.8 + k * 0.8 + z * 0.8) / 4);
}
const DEPTHS = [0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875, 1];

/** How far the wall gives way at this point along its edge: a long slope on one side of the hand and a short one on the other. */
function peak(u: number, [at, w]: Give): number {
  const d = u - at;
  const a = Math.abs(d) / (w * (d < 0 ? 1.35 : 0.72));
  const f = clamp(5 / w, 0.007, 0.045);
  return (
    Math.exp(-(a ** 1.7)) *
      (1 + 0.09 * chip(u * f + 2) + 0.03 * chip(u * f * 3.1 + 1)) +
    0.1 * Math.exp(-a * 0.55)
  );
}

/** At this height, from where to where the place can be seen through the whole thickness of the wall. */
function across(o: Opening, y: number): Pair | null {
  const give = o.gside === 1 || o.gside === 2 ? o.give : undefined;
  const g = give ? give[2] * peak(y, give) : 0;
  const thin = 1 - 0.72 * Math.min(1, give ? g / give[3] : 0);
  const here = o.side?.(y);
  const back = here ? here[4] : o.thick;
  const ex = here ? here[6] : o.ex;
  const ey = here ? Math.min(y, o.ey) : o.ey;
  let l = -1e9;
  let r = 1e9;
  for (const z of [...DEPTHS.filter((d) => d < thin), thin]) {
    const k = 1 + z * back;
    const q = ey + (y - ey) * k;
    if (q < o.t || q > o.b) return null;
    const [left, right, worn] = o.side?.(q) ?? [o.l, o.r, 1];
    const amp = o.amp * worn;
    const t = (q / o.wave) * TURN;
    l = Math.max(
      l,
      ex + (left + amp * (wander(t, o.seed, z) - lip(z)) - ex) / k
    );
    r = Math.min(
      r,
      ex + (right - amp * (wander(t, o.seed + 2.3, z) - lip(z)) - ex) / k
    );
  }
  const [dl, dr] = o.shift?.(y) ?? [0, 0];
  l += dl - (o.gside === 1 ? g : 0);
  r += dr + (o.gside === 2 ? g : 0);
  return r > l ? [l, r] : null;
}

/** The outline of the place behind these words, as an SVG path from the words' own corner. Empty when none of it is there. */
export function trail(o: Opening, q: Box): string {
  const left: string[] = [];
  const right: string[] = [];
  const at = (x: number, y: number) =>
    `${(x - q.l).toFixed(1)} ${(y - q.t).toFixed(1)}`;
  for (let y = q.t - 24; y <= q.b + 24; y += 7) {
    const a = across(o, y);
    if (!a) continue;
    left.push(at(Math.max(a[0], q.l - 60), y));
    right.push(at(Math.min(a[1], q.r + 60), y));
  }
  return left.length > 1
    ? `M${left.join('L')}L${right.reverse().join('L')}Z`
    : '';
}

/** The same outline in page pixels: one for each stretch where the place can be seen, because the wall can close and open again. */
export function through(o: Opening, y0: number, y1: number): Pair[][] {
  const all: Pair[][] = [];
  let l: Pair[] = [];
  let r: Pair[] = [];
  const end = () => {
    if (l.length > 1) all.push([...l, ...r.reverse()]);
    l = [];
    r = [];
  };
  for (let y = Math.max(y0, o.t); y <= Math.min(y1, o.b); y += 9) {
    const a = across(o, y);
    if (a) {
      l.push([a[0], y]);
      r.push([a[1], y]);
    } else end();
  }
  end();
  return all;
}

/** Its outline between two heights, at the front of the wall (0) or at the back of it (1). */
export function outline(o: Opening, y0: number, y1: number, z: 0 | 1): Pair[] {
  const k = 1 + z * (o.side ? 0.3 : o.thick);
  const worn = (u: number, s: number, edge: Edge) =>
    (o.give && o.gside === edge ? o.give[2] * peak(u, o.give) : 0) -
    o.amp * (wander((u / o.wave) * TURN, o.seed + s, z) - lip(z));
  const points: Pair[] = [];
  if ((o.side || o.upright) && !o.level) {
    const a = Math.max(y0, o.t);
    const b = Math.min(y1, o.b);
    const point = (y: number, right: boolean): Pair => {
      const here = o.side?.(y);
      const d = o.shift?.(y) ?? [0, 0];
      const n = here ? here[2] : 1;
      const ex = here ? here[6] : o.ex;
      const x = right
        ? (here ? here[1] : o.r) + d[1] + worn(y, 2.3, 2) * n
        : (here ? here[0] : o.l) + d[0] - worn(y, 0, 1) * n;
      return [ex + (x - ex) / k, y];
    };
    for (let y = a; y <= b; y += 9) points.push(point(y, false));
    for (let y = b; y >= a; y -= 9) points.push(point(y, true));
    return points;
  }
  const a = Math.max(o.l, -40);
  const b = Math.min(o.r, o.wide + 40);
  for (let x = a; x <= b; x += 9)
    points.push([x, o.ey + (o.t - worn(x, 4.6, 0) - o.ey) / k]);
  for (let x = b; x >= a; x -= 9)
    points.push([x, o.ey + (o.b + worn(x, 6.9, 3) - o.ey) / k]);
  return points;
}

export const meets = (a: Box, b: Box): boolean =>
  a.l < b.r && a.r > b.l && a.t < b.b && a.b > b.t;

/* ── The course of the first opening ─────────────────────────────────────────
   It begins nearly as wide as the screen, and closes as the reader goes. In
   the overview it is the whole portal: beside each stage, as wide as the wall
   is open there, down to a hair at the lowest, and then broken open again.
   Beside the first stage its edge crosses the screen until the tree is
   hidden. Its two sides are never each other's mirror. Everything here is in
   shares of the screen's width, against heights on the page. */

type Table = Pair[];
const dice = (n: number): number =>
  fraction(Math.sin(n * 127.1 + 311.7) * 43758.5453);
/** Straight runs of uneven length, each ending a little to one side. */
function broken(
  seed: number,
  lo: number,
  hi: number,
  size: number,
  end: number
): Table {
  const p: Table = [[-4000, 0]];
  let y = -300;
  let i = seed * 100;
  while (y < end) {
    y += lo + (hi - lo) * dice(i++) ** 1.6;
    p.push([y, (dice(i++) - 0.5) * 2 * size]);
  }
  return p;
}
function read(table: Table, y: number): number {
  let a = 0;
  let b = table.length - 1;
  while (b - a > 1) {
    const c = (a + b) >> 1;
    if ((table[c]?.[0] ?? 0) <= y) a = c;
    else b = c;
  }
  const p = table[a] ?? [0, 0];
  const q = table[b] ?? p;
  const k = clamp((y - p[0]) / Math.max(1e-6, q[0] - p[0]));
  return p[1] + (q[1] - p[1]) * k;
}

/** A stage in the overview: how open the wall is there, and how much a hand has opened it (0 to 1). */
export interface Band extends Box {
  level: number;
  k: number;
}
/** The first stage, when it stands beside the opening: where its words end, its practices begin, and it ends. */
export interface First extends Box {
  head: number;
  rows: number;
  end: number;
}
export interface CourseInput {
  W: number;
  H: number;
  phone: boolean;
  bands: readonly Band[];
  why: Box | null;
  whole: Box;
  one: First | null;
  /** Where the first opening ends. */
  sill: number;
}
export interface Course {
  rest: (y: number) => Side;
  shift: (y: number, open: number) => Pair;
}

export function course(input: CourseInput): Course {
  const { W, H, phone, bands, why, whole, one, sill } = input;
  const n = bands.length;
  const h = (phone ? 2 : 2.6) / W;
  const C = phone ? 0.86 : 0.76;
  const [kl, kr] = phone ? [0.33, 0.6] : [0.36, 0.75];
  const [L0, R0] = phone ? [0.055, 0.995] : [0.062, 0.943];
  const l: Table = [
    [-H, L0],
    [0.6 * H, L0],
  ];
  const r: Table = [
    [-H, R0],
    [0.75 * H, R0],
  ];
  const worn: Table = [[-H, 1]];
  const thick: Table = [[-H, 0.09]];
  const light: Table = [[-H, 0]];
  const mix: Table = [[-H, 0]];
  if (why) {
    l.push(
      [why.t + H * 0.15, L0 + 0.015],
      [why.b - H * 0.16, phone ? 0.08 : 0.105]
    );
    r.push([why.b - H * 0.05, phone ? 0.98 : 0.92]);
    worn.push([why.b, 0.9]);
    thick.push([why.b, 0.15]);
  } else {
    worn.push([H, 0.9]);
    thick.push([H, 0.2]);
  }
  light.push([whole.t - H * 0.1, 0]);
  bands.forEach((b, i) => {
    const s = b.b - b.t;
    const m = (b.t + b.b) / 2;
    const v = b.level;
    if (!i) light.push([b.t, 0.6]);
    if (v <= 0.02) {
      const [c0, c1] = phone ? [0.9, 0.8] : [0.815, 0.725];
      const [p, q] = i % 2 ? [c1, c0] : [c0, c1];
      l.push([m - s * 0.44, p - h], [m + s * 0.44, q - h]);
      r.push([m - s * 0.4, p + h], [m + s * 0.55, q + h]);
      worn.push([m - s * 0.4, 0.012], [m + s * 0.44, 0.012]);
      thick.push([m - s * 0.4, 0.006], [m + s * 0.44, 0.006]);
    } else if (i === n - 1 && n > 1) {
      l.push(
        [m, C - (phone ? 0.12 : 0.15)],
        [m + s * 0.8, phone ? 0.62 : 0.47]
      );
      r.push([m + s * 0.15, C + 0.13], [m + s * 0.7, 1.16]);
      worn.push([m, 0.4]);
      thick.push([m + s * 0.3, 0.34]);
    } else {
      l.push([m - s * 0.32, C - kl * v]);
      r.push([m + s * 0.28, C + kr * v]);
      worn.push([m, Math.min(0.5, 0.05 + v)]);
      thick.push([m, 0.34]);
    }
  });
  const foot = bands.at(-1)?.b ?? whole.b;
  light.push([foot, 0.4]);
  if (one) {
    light.push([one.t + H * 0.2, 0]);
    mix.push(
      [one.t - H * 0.3, 0],
      [one.t, 1],
      [one.end, 1],
      [one.end + H * 0.15, 0]
    );
    if (phone)
      l.push(
        [one.t - H * 0.05, 0.5],
        [one.t + H * 0.1, 0.47],
        [one.t + H * 0.24, 0.31],
        [one.t + H * 0.56, 0.4],
        [one.t + H * 0.74, 0.9],
        [one.t + H * 0.84, 1.12],
        [one.end, 1.12]
      );
    else
      l.push(
        [one.t - H * 0.1, 0.43],
        [one.t + H * 0.16, 0.36],
        [one.head - H * 0.42, 0.42],
        [one.head - H * 0.16, 0.53],
        [one.rows + H * 0.03, 0.665],
        [one.end + H * 0.05, 0.74]
      );
    r.push([one.t - H * 0.1, 1.2]);
    worn.push([one.t, 0.8], [one.end, 0.8]);
    thick.push([one.t, 0.34], [one.end, 0.42]);
  } else {
    // With no such stage, it runs off to the side.
    l.push(
      [foot + H * 0.05, phone ? 0.72 : 0.6],
      [foot + H * 0.16, 0.86],
      [foot + H * 0.27, 1.16]
    );
    r.push([foot + H * 0.02, 1.2]);
    worn.push([foot, 0.5]);
    light.push([foot + H * 0.3, 0.2]);
  }
  // The eye follows the opening as it moves to the right.
  const eye: Table = [
    [-H, 0.5],
    [whole.t - H * 0.5, 0.5],
    [whole.t + H * 0.35, phone ? 0.8 : 0.74],
  ];
  const end = sill + 2 * H;
  for (const table of [l, r, worn, thick, light, mix, eye])
    table.push([end, table.at(-1)?.[1] ?? 0]);
  const u = phone ? 1.6 : 1;
  const both = broken(3, 14, 95, 0.0085 * u, end);
  const fine = broken(7, 9, 40, 0.0022 * u, end);
  const left = broken(11, 24, 120, 0.011 * u, end);
  const right = broken(17, 24, 120, 0.011 * u, end);

  const rest = (y: number): Side => {
    let L = read(l, y);
    let R = read(r, y);
    const wide = Math.min(1, (R - L) * 5);
    const on = smooth(H * 0.5, H * 0.8, y);
    const x = on * (read(both, y) * (1 - 0.6 * wide) + read(fine, y));
    L += x + wide * read(left, y);
    R += x + wide * read(right, y);
    return [
      L * W,
      R * W,
      read(worn, y),
      read(light, y),
      read(thick, y),
      read(mix, y),
      read(eye, y) * W,
    ];
  };
  /** It opens once, when the page does; and it is a little wider beside a name someone points at. */
  const shift = (y: number, open: number): Pair => {
    let more = 0;
    let dl = 0;
    let dr = 0;
    for (const s of bands)
      if (s.k)
        more +=
          s.k *
          0.026 *
          Math.exp(-(((y - (s.t + s.b) / 2) / ((s.b - s.t) * 0.5)) ** 2));
    if (open < 1) {
      const [L, R] = rest(y);
      const c = (L + R) / 2;
      const k = 0.75 * (1 - open);
      dl = (c - L) * k;
      dr = (c - R) * k;
    }
    return [dl - more * 0.6 * W, dr + more * 1.3 * W];
  };
  return { rest, shift };
}
