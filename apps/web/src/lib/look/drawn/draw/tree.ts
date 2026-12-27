/**
 * Somebody's own tree. The mark is its heart, and the mark's own line goes on
 * round it: once for every piece they have finished. The same rule as the
 * public Membership page, so there is one tree inside and out.
 *
 * A young tree is small, with room between its rings. It is at its full size
 * at about a dozen, and after that the rings draw closer, as they do. Every
 * tenth is darker, so an old one can still be counted. A new ring is only
 * ever added outside.
 *
 * This works out the SHAPES only; `../library/Tree.svelte` draws them. No DOM
 * and no chance: the same tree every time.
 */
import { MARK } from './mark';
import { mix, noise, type Point, stroke } from './pen';

const TAU = Math.PI * 2;
const SIZE = 240;
const MID = SIZE / 2;
/** Half the heart's width, and what the mark's own numbers are out of. */
const HEART = 20;
const MARK_HALF = 99;
/** How far out a grown tree reaches, how wide a ring likes to be, and the room round the heart. */
const FULL = 113;
const ROOM = 8.2;
const GAP = 2.4;
/** Points in one turn of the line. */
const COLS = 40;

/** Where the mark's own line ends: the tree's goes on from there. */
const [endX, endY] = (() => {
  const line = MARK.at(-1) ?? [0, MARK_HALF];
  return [line.at(-2) ?? 0, line.at(-1) ?? MARK_HALF];
})();
const FROM = Math.atan2(endY, endX);
const R0 = (Math.hypot(endX, endY) / MARK_HALF) * HEART;

const one = (v: number) => v.toFixed(1);
const soft = (a: number, b: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const at0 = <T>(list: ArrayLike<T>, i: number): T => list[i] as T;

/**
 * How much wider the tree gets at this point of its line: more on one side
 * than the other, never twice the same, and round one old knot. `t` in turns.
 */
function growth(t: number): number {
  const a = FROM + t * TAU;
  const whole = Math.floor(t);
  const year = mix(noise(whole), noise(whole + 1), soft(0, 1, t - whole));
  let away = Math.abs((((a - 2.5) % TAU) + TAU) % TAU);
  away = Math.min(away, TAU - away);
  const knot =
    Math.exp(-((away / 0.27) ** 2)) *
    (0.55 * soft(5, 8, t) * (1 - soft(10, 12, t)) -
      0.18 * soft(12, 14, t) * (1 - soft(20, 27, t)));
  const lobes =
    0.15 * Math.cos(a - 0.7) +
    0.06 * Math.cos(2 * a + 0.9 + t * 0.03) +
    0.05 * Math.cos(3 * a + 2 + t * 0.05) +
    0.03 * Math.cos(5 * a + t * 0.09);
  return (0.8 + 0.4 * year) * (1 + lobes * soft(0, 4, t) + knot);
}
const clear = (t: number) => GAP * (1 - soft(0, 1.4, t));

interface Line {
  n: number;
  /** How far apart its rings are. */
  pitch: number;
  /** The last point of the line. */
  last: number;
  /** How far out point `i` is. */
  r: (i: number) => number;
}

/**
 * The whole line of a tree of `n` rings. It leaves the end of the mark's own
 * and never stops rising, so where one turn hands over to the next nothing
 * shows.
 */
function lineOf(n: number): Line {
  const last = n * COLS;
  const wide = new Float64Array(last + 1);
  const room = new Float64Array(last + 1);
  const first = growth(0);
  let most = 1;
  for (let i = 0; i <= last; i++) {
    const t = i / COLS;
    if (i < COLS) {
      wide[i] = first * t;
      room[i] = clear(0) * t;
    } else {
      wide[i] = at0(wide, i - COLS) + growth(t - 1);
      room[i] = at0(room, i - COLS) + clear(t - 1);
    }
    most = Math.max(most, at0(wide, i));
  }
  const pitch = Math.min(ROOM, (FULL - R0 - 2 * GAP) / most);
  return {
    n,
    pitch,
    last,
    r(i) {
      if (i < 0) return R0;
      const k = Math.min(i, last);
      return R0 + pitch * at0(wide, k) + at0(room, k);
    },
  };
}

const point = (i: number, r: number): Point => {
  const a = FROM + (i / COLS) * TAU;
  return [MID + Math.cos(a) * r, MID + Math.sin(a) * r];
};

/** Through every point, softly. */
function curve(points: readonly Point[], go: 'M' | 'L'): string {
  const [x, y] = at0(points, 0);
  let d = `${go}${one(x)} ${one(y)}`;
  for (let i = 1; i < points.length - 1; i++) {
    const p = at0(points, i);
    const q = at0(points, i + 1);
    d += `Q${one(p[0])} ${one(p[1])} ${one((p[0] + q[0]) / 2)} ${one((p[1] + q[1]) / 2)}`;
  }
  const end = at0(points, points.length - 1);
  return `${d}L${one(end[0])} ${one(end[1])}`;
}

/**
 * The same, only as far as the middle of its first and last steps, so it is
 * the same curve whichever way it is walked: the two edges of a line need
 * that. `places`: close rings need two, or a tenth of the room between them
 * shows as ripples.
 */
function edge(points: readonly Point[], go: 'M' | 'L', places: 1 | 2): string {
  const say = (v: number) => v.toFixed(places);
  const half = (i: number) => {
    const p = at0(points, i);
    const q = at0(points, i + 1);
    return `${say((p[0] + q[0]) / 2)} ${say((p[1] + q[1]) / 2)}`;
  };
  let d = `${go}${half(0)}`;
  for (let i = 1; i < points.length - 1; i++) {
    const p = at0(points, i);
    d += `Q${say(p[0])} ${say(p[1])} ${half(i)}`;
  }
  return d;
}

/**
 * Rings this close cannot be told apart on an ordinary screen: there they are
 * drawn lighter and the tenth ones carry the count (`.tr--close`).
 */
const isClose = (line: Line) => line.pitch < 2.4;

/** One turn of the line, as ink: it swells and thins, and here and there the pen lifts. */
function turn(line: Line, k: number, heavy = 1): string {
  const step = line.n > 60 ? 2 : 1;
  const thick = Math.min(1.75, Math.max(0.3, line.pitch * 0.215)) * heavy;
  const out: Point[] = [];
  const back: Point[] = [];
  for (let i = k * COLS - step; i <= (k + 1) * COLS + step; i += step) {
    const t = Math.max(0, i / COLS);
    const r = line.r(i);
    const lift = soft(0.1, 0.26, noise(t * 3.1, 2));
    const tip = soft(0, 0.05, t) * soft(0, 0.05, line.n - t + 0.012);
    const w =
      (thick * (0.42 + 1.05 * noise(t * 5.3, 1)) * mix(0.16, 1, lift) * tip) /
      2;
    out.push(point(i, r + w));
    back.push(point(i, r - w));
  }
  const places = isClose(line) ? 2 : 1;
  return `${edge(out, 'M', places)}${edge(back.reverse(), 'L', places)}Z`;
}

/** The hair beside the line, where there is room: the mark is drawn twice too. */
function hair(line: Line, k: number): string {
  if (line.pitch <= 3.4) return '';
  const points: Point[] = [];
  for (let i = k * COLS; i <= (k + 1) * COLS; i++) {
    const beside = 0.17 + 0.12 * noise((i / COLS) * 4.1, 3);
    points.push(point(i, line.r(i) - line.pitch * beside));
  }
  return curve(points, 'M');
}

/** A closed round that follows turn `k`, and `out` more. The step where a turn ends is let down slowly, so there is no notch. */
function round(line: Line, k: number, out: number, rough = 0): string {
  const from = k * COLS;
  const step = line.r(from + COLS) - line.r(from);
  const points: Point[] = [];
  for (let c = 0; c < COLS * 2; c++) {
    const i = from + c / 2;
    const low = Math.floor(i);
    const r =
      mix(line.r(low), line.r(low + 1), i - low) +
      soft(0.8, 0, c / COLS / 2) * step;
    points.push(point(i, r + out + (noise(c * 0.9, 5) - 0.5) * rough));
  }
  const a = at0(points, 0);
  const z = at0(points, points.length - 1);
  const join: Point = [(a[0] + z[0]) / 2, (a[1] + z[1]) / 2];
  return `${curve([join, ...points, join], 'M')}Z`;
}

/** Where it has begun to split, from the bark in: one while it is young, then three. */
const CRACKS = [
  [3.6, 0.34, 1],
  [5.05, 0.62, 0.6],
  [1.5, 0.7, 0.5],
] as const;
function cracks(line: Line): string {
  if (line.n <= 7) return '';
  return CRACKS.slice(0, line.n < 14 ? 1 : 3)
    .map(([a, from, wide]) => {
      const left: Point[] = [];
      const right: Point[] = [];
      const i =
        line.last - COLS + (((((a - FROM) % TAU) + TAU) % TAU) / TAU) * COLS;
      for (let q = 0; q <= 7; q++) {
        const r = (line.r(Math.round(i)) + 2) * mix(from, 1, q / 7);
        const b = a + (noise(q * 1.3 + a * 9, 6) - 0.5) * 0.045;
        const half = (wide * 1.5 * (q / 7) ** 1.4) / r;
        left.push([MID + Math.cos(b + half) * r, MID + Math.sin(b + half) * r]);
        right.push([
          MID + Math.cos(b - half) * r,
          MID + Math.sin(b - half) * r,
        ]);
      }
      return `${curve(left, 'M')}${curve(right.reverse(), 'L')}Z`;
    })
    .join('');
}

const isTenth = (k: number) => (k + 1) % 10 === 0;

export interface TreeRings {
  ring: string;
  /** The tenth ones among them. */
  tenth: string;
  hair: string;
}

export interface Tree {
  n: number;
  viewBox: string;
  close: boolean;
  /** Nothing finished yet: in pencil, where the first ring will go. */
  pencil: string | null;
  /** The rest is null until there is a ring. */
  wood: {
    d: string;
    heart: string | null;
    bark: { d: string; width: string }[];
    cracks: string;
  } | null;
  /** From the heart out, a few together, so arriving is a handful of fades however old it is. */
  groups: TreeRings[];
  /** The last ring, by itself: it is the one that gets drawn. */
  last: TreeRings | null;
  /** The end of the line. */
  bead: { x: string; y: string } | null;
}

/** The heart: the mark, small. The same for every tree. */
export const HEART_MARK: string = MARK.map((line, k) => {
  const points: Point[] = [];
  const scale = HEART / MARK_HALF;
  for (let i = 0; i + 1 < line.length; i += 2) {
    points.push([MID + at0(line, i) * scale, MID + at0(line, i + 1) * scale]);
  }
  return stroke(points, {
    w: 1.15,
    seed: k + 2,
    swell: 0.4,
    taper: 0.05,
    every: 2.4,
  });
}).join('');
export const HEART_AT = { x: MID, y: MID, r: HEART - 0.5 };

/** A young tree is small, but not lost: we stand closer to it. */
function viewOf(line: Line): string {
  const half = Math.min(MID, Math.max(58, line.r(line.last) + 13));
  return [MID - half, MID - half, half * 2, half * 2].map(one).join(' ');
}

export function treeOf(n: number): Tree {
  const line = lineOf(Math.max(n, 1));
  const base = { n, viewBox: viewOf(line), close: isClose(line) };
  if (n <= 0) {
    const points: Point[] = [];
    for (let i = 0; i <= COLS; i++) points.push(point(i, line.r(i)));
    return {
      ...base,
      pencil: curve(points, 'M'),
      wood: null,
      groups: [],
      last: null,
      bead: null,
    };
  }
  const end = n - 1;
  const old = Math.min(1, n / 40);
  const bark = 1.6 + 2.2 * old;
  const count = Math.min(7, end);
  const each = end / count;
  const groups: TreeRings[] = [];
  for (let g = 0; g < count; g++) {
    const part: TreeRings = { ring: '', tenth: '', hair: '' };
    for (let k = Math.round(g * each); k < Math.round((g + 1) * each); k++) {
      if (isTenth(k)) part.tenth += turn(line, k, line.pitch > 3 ? 1.35 : 1.7);
      else part.ring += turn(line, k);
      part.hair += hair(line, k);
    }
    groups.push(part);
  }
  const outer = turn(line, end, isTenth(end) ? 1.35 : 1.15);
  const [x, y] = point(line.last, line.r(line.last));
  return {
    ...base,
    pencil: null,
    wood: {
      d: round(line, end, bark + 1.4, 1.2),
      heart: n > 2 ? round(line, Math.floor(n * 0.52), 0) : null,
      bark: [
        { d: round(line, end, bark, 1.5), width: one(0.9 + 1.1 * old) },
        {
          d: round(line, end, bark + 1.6 + old, 2.2),
          width: one(0.8 + 1.7 * old),
        },
      ],
      cracks: cracks(line),
    },
    groups,
    last: {
      ring: isTenth(end) ? '' : outer,
      tenth: isTenth(end) ? outer : '',
      hair: hair(line, end),
    },
    bead: { x: one(x), y: one(y) },
  };
}

/** Ring `i` of a tree of `n`, drawn over itself with more ink. The first is 0. */
export function inkedRing(n: number, i: number): string {
  if (i < 0 || i >= n) return '';
  return turn(lineOf(n), i, n > 30 ? 3 : 2.1);
}

/** How the last ring of a tree of `n` is drawn: along these points, each this far through. */
export function lastTurn(n: number): {
  d: string;
  steps: { x: number; y: number; far: number }[];
  /** How large the tree was before it, against what it is now. */
  was: number;
} {
  const line = lineOf(n);
  const points: Point[] = [];
  for (let i = (n - 1) * COLS; i <= line.last; i++)
    points.push(point(i, line.r(i)));
  let far = 0;
  const along = points.map((p, i) => {
    const before = points[i - 1];
    if (before) far += Math.hypot(p[0] - before[0], p[1] - before[1]);
    return far;
  });
  const before = n > 1 ? lineOf(n - 1) : null;
  return {
    d: curve(points, 'M'),
    steps: points.map(([x, y], i) => ({
      x,
      y,
      far: at0(along, i) / (far || 1),
    })),
    was: before ? before.r(before.last) / line.r((n - 1) * COLS) : 1,
  };
}
