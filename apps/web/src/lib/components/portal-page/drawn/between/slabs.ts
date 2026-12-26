/**
 * Where the slabs stand, seen from above and then projected. PURE: nothing is
 * drawn here.
 *
 * Each slab is a flat wall. They stand round the reader, each turned a little
 * towards them, so light that comes through the gap between two of them falls
 * across the face of the second. Lengths are pixels of the page. `u` runs
 * along a wall from the gap it begins at; `v` is height above the middle of
 * the screen. The eye stands F from the wall it is facing, so words on that
 * wall are exactly their own size.
 *
 * No edge is ruled. Two slabs that meet were one piece once: their edges
 * wander together, as a break does, and each is a little worn on its own.
 */
export type Two = readonly [number, number];
/** Across and down the screen, both already multiplied by how far away it is; and how far that is. */
export type Seen = readonly [x: number, y: number, away: number];

/** The stone caught in a gap (`story.ts`). */
export interface Hold {
  /** Where it is down the screen, in shares of it: at rest, or from and to. */
  y: readonly number[];
  /** How rough it still is, 1 to 0; how large; how it is turned. */
  w: number;
  r: number;
  yaw: number;
  roll?: number;
  shade: number;
  /** It lies free, and where. Else it is caught. */
  free?: boolean;
  x?: number;
  low?: boolean;
  /** Its height now. */
  v?: number;
}
/** The gap before a slab. */
export interface Gap {
  /** How far it leans; how wide it is in front and behind; how high up the slabs touch; and how far across the slab after it its light falls. */
  lean: number;
  front: number;
  back: number;
  touch: number;
  reach: number;
  /** How far the slab after it is turned and set back, and how thick the slabs are. */
  turn: number;
  step: number;
  cut: number;
  /** How much light, and how late in the day it is, 0 to 1. */
  power: number;
  hue: number;
  /** One screen's height. */
  H: number;
  seed: number;
  /** Over what height it closes, when that is not all the way from where the slabs touch. */
  span?: number;
  /** How far it has opened. */
  o?: number;
  /** The light's edge, where it is told and not thrown: heights, and how far across. */
  shape?: readonly Two[];
  hold?: Hold;
}
export interface Slab {
  /** How wide it is. */
  w: number;
  /** The gap before it: the first has none. */
  gap?: Gap;
}
interface Joint {
  /** Where it is, along it, and away from the reader. */
  P: Two;
  U: Two;
  N: Two;
  apart: number;
  cut: number;
  g: Gap;
}
/** The ground plan: where each slab begins, how it is turned, and what is between them. */
export interface Plan {
  O: Two[];
  A: number[];
  joints: (Joint | undefined)[];
}
export interface Eye {
  a: number;
  E: Two;
}

export const clamp = (v: number, a = 0, b = 1): number =>
  Math.min(b, Math.max(a, v));
export const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
export const smooth = (a: number, b: number, v: number): number => {
  const t = clamp((v - a) / (b - a));
  return t * t * t * (t * (6 * t - 15) + 10);
};
const { cos, sin } = Math;

/* ── The edges ── */
const hash = (n: number): number => {
  const s = sin(n * 127.1) * 43758.5453;
  return (s - Math.floor(s)) * 2 - 1;
};
const roll = (x: number): number => {
  const i = Math.floor(x);
  const f = x - i;
  return mix(hash(i), hash(i + 1), f * f * (3 - 2 * f));
};
/** How far an edge strays from its line at a height, in screens. */
const stray = (v: number, k: number): number =>
  0.036 * roll(v * 1.55 + k * 9.7) +
  0.013 * roll(v * 4.3 + k * 5.1) +
  0.0042 * roll(v * 13 + k * 3.3) +
  0.0014 * roll(v * 41 + k);
const wear = (v: number, k: number): number =>
  0.005 * roll(v * 6.1 + k * 7.9) +
  0.0024 * roll(v * 19 + k * 2.7) +
  0.0011 * roll(v * 57 + k);

/** How open it is at a height. The slabs touch at g.touch, and stay touching above it. */
export const openAt = (g: Gap, v: number): number =>
  Math.max(0, (g.touch - v) / (g.span ?? g.touch));
/** Its outline: its middle, half its width in front, and half behind. */
export function gapAt(g: Gap, v: number): readonly [number, number, number] {
  const k = openAt(g, v);
  const strays = stray(v / g.H, g.seed) * g.H * (g.o ?? 1);
  return [g.lean * v + strays, g.front * 0.5 * k, g.back * 0.5 * k];
}
/** The two edges in front, as they really are: the left slab's, and the right one's. */
export function edgesAt(g: Gap, v: number): Two {
  const [c, f] = gapAt(g, v);
  const k = Math.min(1, openAt(g, v) * 6) * (g.o ?? 1) * g.H;
  return [
    c - f - wear(v / g.H, g.seed) * k,
    c + f + wear(v / g.H, g.seed + 0.37) * k,
  ];
}
/** How far the light reaches across the slab after the gap. Its edge is the edge of the slab it came past, thrown large. */
export function reachAt(g: Gap, v: number): number {
  const s = v / g.H;
  if (g.shape) {
    const told = shapeAt(g.shape, v);
    return Math.max(
      0,
      told + 0.7 * stray(s, g.seed + 4) * g.H * Math.min(1, told / (0.2 * g.H))
    );
  }
  const far = g.reach * openAt(g, v);
  return Math.max(
    0,
    far +
      (stray(s, g.seed + 0.2) - stray(s, g.seed)) *
        1.5 *
        g.H *
        Math.min(1, far / (0.3 * g.H))
  );
}
export const lightAt = (g: Gap, v: number): number =>
  edgesAt(g, v)[1] + reachAt(g, v);
/** Along a line of points from the top down, with nothing sharp in it. */
export function shapeAt(points: readonly Two[], v: number): number {
  if (v >= points[0][0]) return points[0][1];
  for (let i = 0; i + 1 < points.length; i++) {
    const [y0, x0] = points[i];
    const [y1, x1] = points[i + 1];
    if (v < y1) continue;
    const t = (v - y1) / (y0 - y1 || 1);
    return mix(x1, x0, t * t * (3 - 2 * t));
  }
  return points[points.length - 1][1];
}

/* ── The ground plan ── */
/** parts: how far each gap has opened, 0 to 1. aside: a gap whose slabs have been moved apart. */
export function planOf(
  slabs: readonly Slab[],
  parts: readonly (number | undefined)[] = [],
  aside: { slab: number; px: number } | null = null
): Plan {
  const O: Two[] = [[0, 0]];
  const A = [0];
  const joints: Plan['joints'] = [undefined];
  for (let i = 1; i < slabs.length; i++) {
    const g = slabs[i].gap;
    if (!g) throw new Error('A slab after the first has a gap before it');
    const { w } = slabs[i - 1];
    const a = A[i - 1];
    const o = parts[i] ?? 1;
    const b = a + g.turn * o;
    const m = (a + b) / 2;
    const P: Two = [O[i - 1][0] + cos(a) * w, O[i - 1][1] - sin(a) * w];
    const apart = aside?.slab === i ? aside.px : 0;
    const U: Two = [cos(m), -sin(m)];
    const N: Two = [sin(m), cos(m)];
    A.push(b);
    O.push([
      P[0] + N[0] * g.step * o + U[0] * apart,
      P[1] + N[1] * g.step * o + U[1] * apart,
    ]);
    joints[i] = {
      P,
      U,
      N,
      apart,
      cut: g.cut,
      g:
        o === 1
          ? g
          : {
              ...g,
              front: g.front * o,
              back: g.back * o,
              reach: g.reach * o,
              o,
            },
    };
  }
  return { O, A, joints };
}

/** How far the eye stands from a wall, how wide the screen is, and when it turns from one wall to the next, in screens' widths. */
export interface Stance {
  F: number;
  W: number;
  turnIn: number;
  turnOut: number;
}
/** The eye, for a place along the walls. starts: where each wall begins along the way. */
export function eyeAt(
  { O, A }: Plan,
  starts: readonly number[],
  s: number,
  { F, W, turnIn, turnOut }: Stance
): Eye {
  let q: Two = [s, 0];
  let a = 0;
  for (let i = 1; i < O.length; i++) {
    const k = 1 - smooth(-turnOut * W, turnIn * W, starts[i] - s);
    if (k <= 0) break;
    const u = s - starts[i];
    q = [
      mix(q[0], O[i][0] + cos(A[i]) * u, k),
      mix(q[1], O[i][1] - sin(A[i]) * u, k),
    ];
    a = mix(a, A[i], k);
  }
  return { a, E: [q[0] - sin(a) * F, q[1] - cos(a) * F] };
}
/** How far aside it stands, so that it nearly always looks some way into the nearest gap. */
export function asideOf(
  { O, A, joints }: Plan,
  eye: Eye,
  starts: readonly number[],
  s: number,
  { F, W, vx, phone }: { F: number; W: number; vx: number; phone: boolean }
): number {
  let aside = 0;
  for (let i = 1; i < O.length; i++) {
    const joint = joints[i];
    if (!joint || (joint.g.front > 0.5 * W && !joint.apart)) continue;
    const x = vx + starts[i] - joint.apart / 2 - s;
    const m = (A[i - 1] + A[i]) / 2;
    const off = Math.abs(x / W - 0.5);
    const near = 1 - (phone ? smooth(0.72, 1.3, off) : smooth(0.42, 0.6, off));
    aside += (x - vx - F * Math.tan(m - eye.a)) * near * 0.78;
  }
  return aside;
}

/** A wall as the screen has it: a matrix, and whether it is faced squarely. */
export interface Faced {
  m: readonly [number, number, number, number, number, number];
  square: boolean;
}
export interface Camera {
  at: (point: Two, y: number) => Seen;
  walls: Faced[];
}
export interface Look {
  F: number;
  /** Where the eye looks on the screen, and how far aside and down it stands. */
  vx: number;
  vy: number;
  ex: number;
  ey: number;
}
/** From the ground plan to the screen, and one matrix for each wall. */
export function cameraOf(
  { O, A }: Plan,
  { a, E }: Eye,
  { F, vx, vy, ex, ey }: Look
): Camera {
  const c = cos(a);
  const n = sin(a);
  const plan = ([X, Z]: Two): Two => {
    const x = X - E[0];
    const z = Z - E[1];
    return [x * c - z * n, x * n + z * c];
  };
  return {
    at(point, y) {
      const [xc, zc] = plan(point);
      return [
        (vx + ex) * zc + F * (xc - ex),
        (vy + ey) * zc + F * (y - vy - ey),
        zc,
      ];
    },
    walls: O.map((o, i) => {
      const [xo, zo] = plan(o);
      const cu = cos(A[i] - a);
      const cz = sin(a - A[i]);
      return {
        m: [
          ((vx + ex) * cz + F * cu) / F,
          ((vy + ey) * cz) / F,
          cz / F,
          ((vx + ex) * zo + F * (xo - ex)) / F,
          ((vy + ey) * (zo - F)) / F,
          zo / F,
        ],
        square: Math.abs(cz) < 1e-5 && Math.abs(zo - F) < 0.01,
      };
    }),
  };
}
/** Where a point of a wall lands on the screen, and how much smaller it is there. */
export function onWall({ m }: Faced, u: number, y: number): Seen {
  const w = m[2] * u + m[5];
  return [(m[0] * u + m[3]) / w, (m[1] * u + y + m[4]) / w, w];
}

/* ── What there is to draw ── */
export interface FaceRow {
  v: number;
  a: number;
  b: number;
  reach: number;
  A: Seen;
  B: Seen;
}
export interface CutRow {
  v: number;
  k: number;
  FL: Seen;
  FR: Seen;
  BL: Seen;
  BR: Seen;
}
export type Shape =
  | { kind: 'face'; slab: number; rows: FaceRow[]; left: Joint | undefined }
  | {
      kind: 'cut';
      side: -1 | 1;
      slab: number;
      rows: CutRow[];
      left: Joint;
    }
  | { kind: 'light'; slab: number; rows: CutRow[]; left: Joint }
  | {
      kind: 'stone';
      slab: number;
      left: Joint;
      hold: Hold;
      at: Seen;
      face: number;
    };
const ROWS = 110;

/** The shapes to draw, as strips of rows from the top down. L: how tall the ground is, with what a phone's own bars may hide. */
export function shapesOf(
  plan: Plan,
  { at }: Camera,
  slabs: readonly Slab[],
  { H, L, W }: { H: number; L: number; W: number },
  [from, to]: Two
): Shape[] {
  const { O, A, joints } = plan;
  const out: Shape[] = [];
  const top = -0.75 * H;
  const end = L + 0.8 * H;
  const last = Math.min(slabs.length - 1, to);
  const ys = [
    top,
    -0.5 * H,
    ...Array.from({ length: ROWS + 1 }, (_, r) =>
      mix(-0.24 * H, L + 0.3 * H, r / ROWS)
    ),
    L + 0.5 * H,
    end,
  ];
  // The very point where two slabs touch is a row of its own, so the gap closes to nothing and not to nearly nothing.
  for (let i = Math.max(1, from); i <= last; i++) {
    const y = H / 2 - (joints[i]?.g.touch ?? 0);
    if (y > top && y < end) ys.push(y, y + 0.5);
  }
  ys.sort((a, b) => a - b);
  const along = (i: number, u: number): Two => [
    O[i][0] + cos(A[i]) * u,
    O[i][1] - sin(A[i]) * u,
  ];
  for (let i = Math.max(0, from); i <= last; i++) {
    const left = joints[i];
    const right = joints[i + 1];
    out.push({
      kind: 'face',
      slab: i,
      left,
      rows: ys.map((y) => {
        const v = H / 2 - y;
        const a = left ? edgesAt(left.g, v)[1] : -1.2 * W;
        const b = Math.max(
          a,
          slabs[i].w + (right ? edgesAt(right.g, v)[0] : 0)
        );
        return {
          v,
          a,
          b,
          reach: left ? reachAt(left.g, v) : 0,
          A: at(along(i, a), y),
          B: at(along(i, b), y),
        };
      }),
    });
    if (!left || i === from) continue;
    const { P, U, N, cut, apart, g } = left;
    const behind = (x: number): Two => [
      P[0] + N[0] * cut + U[0] * x,
      P[1] + N[1] * cut + U[1] * x,
    ];
    const w0 = slabs[i - 1].w;
    const rows = ys.map((y): CutRow => {
      const v = H / 2 - y;
      const [c, , b] = gapAt(g, v);
      const [l, r] = edgesAt(g, v);
      return {
        v,
        k: openAt(g, v),
        FL: at(along(i - 1, w0 + l), y),
        FR: at(along(i, r), y),
        BL: at(behind(c - b), y),
        BR: at(behind(c + b + apart), y),
      };
    });
    out.push(
      { kind: 'cut', side: -1, slab: i, left, rows },
      { kind: 'cut', side: 1, slab: i, left, rows },
      { kind: 'light', slab: i, left, rows }
    );
    const { hold } = g;
    if (!hold) continue;
    // Where the gap is as narrow as the stone is, there it is caught: inside a wide one, and at the mouth of a narrow one.
    const v = hold.v ?? 0;
    const [c, f, b] = gapAt(g, v);
    let t = (-0.5 * Math.sqrt(hold.r ** 2 - f ** 2)) / cut;
    if (hold.free) t = -hold.r / cut;
    else if (f > hold.r * 0.95)
      t = Math.min(1, (f - hold.r * 0.95) / Math.max(1, f - b)) - 0.1;
    const x = hold.free ? (hold.x ?? 0) : c;
    const m = (A[i - 1] + A[i]) / 2;
    out.push({
      kind: 'stone',
      slab: i,
      left,
      hold,
      at: at(
        [P[0] + N[0] * cut * t + U[0] * x, P[1] + N[1] * cut * t + U[1] * x],
        H / 2 - v
      ),
      face: Math.atan2(sin(m), cos(m)),
    });
  }
  return out;
}
