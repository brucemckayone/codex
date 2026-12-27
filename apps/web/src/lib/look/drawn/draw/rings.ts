/**
 * A portal's rings: the mark is the heart, and round it one ring for each
 * stage, inked as far as this person has got. Each ring grows out of the one
 * before, as in a tree. An open ring has not met yet (a gap at the top, under
 * its name); when the last practice of a stage is done the two ends meet.
 * Every practice is a stretch of the line with a dot in the middle of it:
 * filled is done, lit is next, open is still to come.
 *
 * This works out the SHAPES only and returns them as data; `../parts/Rings`
 * draws them, and writes every word itself (a stage's name is the creator's
 * own text, so it never becomes markup here). No DOM: the server and the
 * browser draw the same rings from the same stages.
 */
import { MARK } from './mark';
import { clamp, mix, noise, type Point, stroke } from './pen';

export interface RingStage {
  name: string;
  total: number;
  /** How many are done, when which ones is not known. */
  done: number;
  /** Which are done, in order: then exactly those are inked. */
  practices?: readonly { done: boolean }[];
}

export interface RingOptions {
  /** How wide it is shown, in pixels. Under 100 it is the small one, for a list. */
  width?: number;
  /** The practice to do now, counted from 1, and how far they are in it. */
  next?: number | null;
  at?: number;
  /** The names on the rings, where there is room for them. */
  names?: boolean;
  /** Finished: the rings stand open, with room for words in the middle. */
  whole?: boolean;
  /** Each dot carries its practice's number, where it can be read. */
  numbers?: boolean;
  /** 1, or more when this person has made their text larger. */
  text?: number;
}

export type DotState = 'done' | 'next' | 'later';

export interface RingDot {
  n: number;
  state: DotState;
  x: number;
  y: number;
  r: number;
  d: string;
  /** The light round the next one, and how far round a dot can be pressed. */
  halo: number | null;
  hit: number;
}

export interface RingName {
  stage: number;
  d: string;
  text: string;
}

export interface Ring {
  shut: boolean;
  pale: string;
  ink: string;
  /** They are part way through a practice on this ring: the line glows there. */
  hot: boolean;
}

export interface RingsDrawing {
  width: number;
  small: boolean;
  /** The numbers are drawn on the dots. */
  numbered: boolean;
  whole: boolean;
  centre: number;
  light: number;
  mark: string;
  grain: string;
  rings: Ring[];
  dots: RingDot[];
  names: RingName[];
  /** Where they are, for the glow. */
  hot: { x: number; y: number; r: number };
  /** The small one's single dot, at their place. */
  place: string;
}

const TAU = Math.PI * 2;
const f1 = (v: number) => Math.round(v * 10) / 10;

/** Dots more than this have no number on them: the list beside says the same. */
const NUMBERED_MOST = 12;

interface Plan {
  n: number;
  width: number;
  big: boolean;
  centre: number;
  heart: number;
  gap: number;
  open: number;
  half: number;
  /** Ring i at angle t (in turns, from the top, clockwise): its distance from the middle. */
  r: (i: number, t: number) => number;
}

/** Where everything is. */
function planOf(n: number, width: number, whole: boolean): Plan {
  const big = width >= 100;
  const room = (width / 2 - 28) / n > 29 ? 28 : 18;
  const margin = !big
    ? 2.6
    : width < 190
      ? width * 0.06
      : clamp(width * 0.062, room, 34);
  const out = width / 2 - margin;
  const heart = big
    ? Math.max(Math.min(24, width * 0.1), width * (n > 4 ? 0.07 : 0.088))
    : n > 4
      ? 2
      : width * 0.05;
  const gap = (out - heart) / n;
  const open = whole ? width * 0.2 : 0;
  const push = (r: number) =>
    r + (open ? open * Math.exp(-(r - heart) / (open * 1.15)) * 0.98 : 0);
  const last = open ? out / push(out) : 1;
  // Uneven, and more so the further out; and one old knot that the later
  // rings go round, less and less.
  const r = (i: number, t: number) => {
    const a = t * TAU;
    const q = (i + 1) / n;
    const base = heart + gap * (i + 1);
    const lobe =
      0.012 * Math.sin(a + 0.6) +
      0.01 * Math.sin(2 * a + 1.9 + i * 0.35) +
      0.007 * Math.sin(3 * a + 4 + i * 0.5) +
      0.004 * Math.sin(7 * a + i * 1.7);
    const d = Math.abs(((t - 0.63 + 1.5) % 1) - 0.5);
    const knot = big
      ? gap *
        0.15 *
        Math.exp(-((d / 0.06) ** 2)) *
        clamp(1.5 - i * 0.55) *
        (i > 0 ? 1 : 0.35)
      : 0;
    return push(base * (1 + lobe * (0.4 + 0.6 * q)) + knot) * last;
  };
  return {
    n,
    width,
    big,
    centre: width / 2,
    heart,
    gap,
    open,
    half: big ? clamp(gap * 0.115, 1.7, 7.2) : 0,
    r,
  };
}

const pointOn = (plan: Plan, i: number, t: number, further = 0): Point => {
  const a = t * TAU;
  const r = plan.r(i, t) + further;
  return [plan.centre + Math.sin(a) * r, plan.centre - Math.cos(a) * r];
};

/** The pen lines of one stretch: how far out each lies, how thick, how uneven. */
function linesFor(
  half: number
): readonly (readonly [number, number, number])[] {
  if (half > 4.4) {
    return [
      [-1, 1.15, 0.9],
      [-0.42, 1.5, 0.75],
      [0.12, 3, 0.42],
      [0.62, 1.3, 0.85],
      [1, 1.35, 0.8],
    ];
  }
  if (half > 2.6) {
    return [
      [-1, 1.1, 0.85],
      [0, 2.4, 0.42],
      [1, 1.2, 0.85],
    ];
  }
  return [
    [0, 2.5, 0.45],
    [1.5, 0.9, 0.95],
  ];
}

/** A stretch of ring i, from turn a to turn b. `shut`: the two ends have met. */
function stretch(
  plan: Plan,
  i: number,
  a: number,
  b: number,
  shut = false
): string {
  if (b - a < 0.002) return '';
  const { big, half } = plan;
  const length = plan.r(i, 0) * TAU * (b - a);
  const n = Math.max(
    big ? 4 : Math.ceil(26 * (b - a)),
    Math.round(length / (big ? 11 : 3))
  );
  if (!big) {
    return stroke(
      Array.from({ length: n + 1 }, (_, k) =>
        pointOn(plan, i, a + ((b - a) * k) / n)
      ),
      {
        w: clamp(plan.gap * 0.42, 1.25, 2.5),
        seed: i * 3 + 1,
        swell: 0.25,
        taper: shut ? 0 : Math.min(0.2, 3 / length),
        every: 8,
        places: 1,
      }
    );
  }
  const lines = linesFor(half);
  return lines
    .map(([out, w, swell], k) => {
      // The one that carries runs to the very end; the others lift before it.
      const carries = k === 2 || (lines.length < 4 && k === 1);
      const end = shut
        ? b
        : b -
          (0.16 + 0.84 * noise(k * 1.7, i + 3)) *
            Math.min(0.03, (b - a) * 0.4) *
            (carries ? 0 : 1);
      const start = shut ? a : a + noise(k * 2.3, i + 8) * 0.006;
      const m = Math.max(4, Math.round((n * (end - start)) / (b - a)));
      return stroke(
        Array.from({ length: m + 1 }, (_, j) => {
          const t = start + ((end - start) * j) / m;
          const u = shut ? (t + 1) % 1 : t;
          const along = u * plan.r(i, 0) * TAU;
          return pointOn(
            plan,
            i,
            u,
            out * half * (0.86 + 0.34 * Math.sin(u * TAU * 3 + i + k)) +
              (noise(along / 15, i * 7 + k) - 0.5) * 1.5
          );
        }),
        {
          w,
          swell,
          seed: i * 5 + k * 1.3,
          taper: Math.min(0.3, (shut ? 34 : 26) / length),
          every: 30,
          places: 1,
        }
      );
    })
    .join('');
}

const flagsOf = (stage: RingStage): boolean[] =>
  stage.practices
    ? stage.practices.map((practice) => practice.done)
    : Array.from({ length: stage.total }, (_, j) => j < stage.done);

/** Which parts of a ring are inked, 0 to 1: stretches that touch are one line. */
function inkedParts(
  flags: readonly boolean[],
  here = -1,
  at = 0
): [number, number][] {
  const out: [number, number][] = [];
  flags.forEach((done, k) => {
    const from = k / flags.length;
    const to = (k + (done ? 1 : k === here ? at : 0)) / flags.length;
    if (to <= from) return;
    const last = out.at(-1);
    if (last && from <= last[1] + 1e-6) last[1] = Math.max(last[1], to);
    else out.push([from, to]);
  });
  return out;
}

const isWhole = (parts: readonly [number, number][]) =>
  parts.length === 1 && parts[0]?.[0] === 0 && (parts[0]?.[1] ?? 0) >= 1;

/** Where an open ring begins and ends: the gap under its name. */
function endsOf(plan: Plan, i: number): [number, number] {
  const gap = Math.max(0.011, (plan.big ? 7 : 2.2) / (plan.r(i, 0) * TAU));
  return [gap, 1 - gap];
}

/** `met`: how far the two ends of a full ring have drawn together, 0 to 1. */
function inkOf(
  plan: Plan,
  i: number,
  parts: readonly [number, number][],
  met = isWhole(parts) ? 1 : 0
): string {
  // The ends pass each other a little, as two ends of a brush line do.
  if (met >= 1) return stretch(plan, i, -0.008, 1.012, true);
  const [a, b] = endsOf(plan, i);
  return parts
    .map(([from, to]) =>
      stretch(
        plan,
        i,
        mix(a + (b - a) * from, 0, from > 0 ? 0 : met),
        mix(a + (b - a) * to, 1, to < 1 ? 0 : met)
      )
    )
    .join('');
}

/** The fine grain between the rings: thin lines that keep clear of the names. */
function grainOf(plan: Plan, named: readonly { r: number; w: number }[]) {
  let d = '';
  const each = clamp(Math.round(plan.gap / 13), 1, 6);
  const line = (at: (t: number) => number, seed: number) => {
    let on = false;
    const m = Math.round((at(0) * TAU) / 15);
    for (let j = 0; j <= m; j++) {
      const t = j / m;
      const r = at(t);
      const up = Math.abs(t > 0.5 ? t - 1 : t);
      const hidden =
        named.some(
          (s) => r > s.r - 5 && r < s.r + 17 && up * TAU * r < s.w / 2 + 10
        ) || noise(j / 7, seed) < 0.16;
      if (hidden) {
        on = false;
        continue;
      }
      d += `${on ? 'L' : 'M'}${f1(plan.centre + Math.sin(t * TAU) * r)} ${f1(plan.centre - Math.cos(t * TAU) * r)}`;
      on = true;
    }
  };
  const last = plan.n - 1;
  for (let i = plan.open ? 0 : -1; i < plan.n; i++) {
    for (let g = 1; g <= (i === last ? 2 : each); g++) {
      const q = g / (each + 1);
      if (i < 0) {
        line(
          (t) => mix(plan.heart * 1.12, plan.r(0, t), 0.12 + 0.88 * q),
          g + 40
        );
      } else if (i === last) line((t) => plan.r(i, t) + g * 8 + 2, g + 70);
      else line((t) => mix(plan.r(i, t), plan.r(i + 1, t), q), i * 9 + g);
    }
  }
  return d;
}

const markOf = (plan: Plan): string =>
  MARK.map((line, k) => {
    const points: Point[] = [];
    for (let j = 0; j < line.length; j += 2) {
      points.push([
        plan.centre + ((line[j] ?? 0) / 100) * plan.heart,
        plan.centre + ((line[j + 1] ?? 0) / 100) * plan.heart,
      ]);
    }
    return stroke(points, {
      w: clamp(plan.heart * 0.046, 1.3, 3),
      seed: k + 2,
      swell: 0.4,
      taper: 0.05,
      every: 12,
      places: 1,
    });
  }).join('');

/** A dot, not quite round. */
function dotPath(x: number, y: number, r: number, seed: number): string {
  const points: string[] = [];
  for (let j = 0; j < 18; j++) {
    const a = (j / 18) * TAU;
    const q =
      r *
      (1 + 0.035 * Math.sin(a * 2 + seed) + 0.03 * Math.sin(a * 3 + seed * 2));
    points.push(`${f1(x + Math.cos(a) * q)} ${f1(y + Math.sin(a) * q)}`);
  }
  return `M${points.join('L')}Z`;
}

/** The first practice not done yet, counted from 1; null when all are. */
export function firstOpen(stages: readonly RingStage[]): number | null {
  const i = stages.flatMap(flagsOf).indexOf(false);
  return i < 0 ? null : i + 1;
}

/** The rings of these stages, the middle ring first. */
export function drawRings(
  stages: readonly RingStage[],
  {
    width: asked = 560,
    next = null,
    at = 0,
    names = true,
    whole = false,
    numbers = false,
    text = 1,
  }: RingOptions = {}
): RingsDrawing {
  const width = Math.round(asked);
  const plan = planOf(Math.max(1, stages.length), width, whole);
  const { big, gap, centre } = plan;

  // The names, on their rings, where the rings stand far enough apart.
  let apart = gap;
  for (let i = 1; i < stages.length; i++) {
    apart = Math.min(apart, plan.r(i, 0) - plan.r(i - 1, 0));
  }
  const drawnNames: RingName[] = [];
  const named: { r: number; w: number }[] = [];
  if (big && names && !whole && apart >= 27.5 * text) {
    const lift = gap < 38 ? 6.5 : 9;
    stages.forEach((stage, i) => {
      const r = plan.r(i, 0) + plan.half + lift;
      const w = stage.name.length * 8.6 * text;
      if (w >= r * 2.5) return;
      named.push({ r, w });
      drawnNames.push({
        stage: i,
        d: `M${f1(centre - r)} ${centre}A${f1(r)} ${f1(r)} 0 0 1 ${f1(centre + r)} ${centre}`,
        text: stage.name,
      });
    });
  }

  const count = stages.reduce((sum, stage) => sum + stage.total, 0);
  const numbered =
    numbers && big && gap >= 29 * text && count <= NUMBERED_MOST && !whole;
  const size = numbered
    ? clamp(gap * 0.29, 11 * text, 15 * text)
    : big
      ? clamp(gap * 0.17, 5, 7.6)
      : clamp(gap * 0.5, 2, 3);

  const pen = next ?? firstOpen(stages);
  // Finished, the rings open outwards: the inner ones stand too close for dots.
  const crowded =
    whole && stages.length > 1 && plan.r(1, 0) - plan.r(0, 0) < 15;
  const rings: Ring[] = [];
  const dots: RingDot[] = [];
  let place: Point | null = null;
  let n = 0;
  stages.forEach((stage, i) => {
    const [a, b] = endsOf(plan, i);
    const flags = flagsOf(stage);
    const here = pen === null ? -1 : pen - 1 - n;
    const partWay =
      at > 0 && here >= 0 && here < stage.total && flags[here] === false;
    const parts = inkedParts(flags, here, at);
    const shut = isWhole(parts);
    if (partWay) {
      place = pointOn(plan, i, a + ((b - a) * (here + at)) / stage.total);
    } else if (!big && parts.length > 0 && !shut) {
      place ??= pointOn(plan, i, a + (b - a) * (parts.at(-1)?.[1] ?? 0));
    }
    rings.push({
      shut,
      pale: shut ? '' : stretch(plan, i, a, b),
      ink: inkOf(plan, i, parts),
      hot: partWay && big,
    });
    for (let j = 0; j < stage.total; j++) {
      n += 1;
      if (!big || crowded) continue;
      const state: DotState = flags[j] ? 'done' : n === next ? 'next' : 'later';
      // Too close for a dot each: the inked line says how far, the lit one where.
      if (gap < 11 && state !== 'next') continue;
      const t = a + ((b - a) * (j + 0.5)) / stage.total;
      const [x, y] = pointOn(plan, i, t);
      const r = state === 'next' ? size * (numbered ? 1.12 : 1.3) : size;
      const room = Math.min(
        gap,
        (plan.r(i, t) * TAU) / Math.max(2, stage.total)
      );
      dots.push({
        n,
        state,
        x: f1(x),
        y: f1(y),
        r: f1(r),
        d: dotPath(x, y, r, n),
        halo: state === 'next' ? f1(r * (numbered ? 1.75 : 2.1)) : null,
        hit: f1(Math.min(24, Math.max(12, room / 2))),
      });
    }
  });

  const [hx, hy] = (place as Point | null) ?? [centre, centre];
  return {
    width,
    small: !big,
    numbered,
    whole,
    centre,
    light: f1(whole ? plan.r(0, 0) * 1.02 : plan.heart * 2.2),
    mark: big && !whole ? markOf(plan) : '',
    grain: big ? grainOf(plan, named) : '',
    rings,
    dots,
    names: drawnNames,
    hot: { x: f1(hx), y: f1(hy), r: f1(clamp(width * 0.17, 26, 96)) },
    place: !big && place ? dotPath(hx, hy, size, 2) : '',
  };
}

// ── The rings while something changes (`../portal/LiveRings`) ───────────

/** One more practice of a ring, as the line goes on through it. */
export interface RingStep {
  /** It is the last of its ring still open, so the ends meet after it. */
  last: boolean;
  /** How far the pen has to go, in pixels, from `at` of the way through it. */
  length: (at: number) => number;
  /** The ring's line with the pen `at` of the way through, and where the pen is. */
  ink: (at: number) => { d: string; x: number; y: number };
  /** The full ring with its ends this far together: 0 apart, 1 one line. */
  meet: (how: number) => string;
}

/** Practice `j` (from 0) of ring `i`, with the others as `stages` has them. */
export function ringStep(
  stages: readonly RingStage[],
  i: number,
  j: number,
  width: number
): RingStep {
  const plan = planOf(Math.max(1, stages.length), Math.round(width), false);
  const stage = stages[i];
  const flags = stage ? flagsOf(stage) : [];
  const each = Math.max(1, flags.length);
  const [a, b] = endsOf(plan, i);
  return {
    last: flags.every((done, k) => done || k === j),
    length: (at) => (plan.r(i, 0) * TAU * (1 - at)) / each,
    ink: (at) => {
      const [x, y] = pointOn(plan, i, a + ((b - a) * (j + at)) / each);
      return {
        d: inkOf(plan, i, inkedParts(flags, j, at), 0),
        x: f1(x),
        y: f1(y),
      };
    },
    meet: (how) => inkOf(plan, i, [[0, 1]], how),
  };
}

/**
 * The portal is finished and its rings open: how many times further out each
 * stands then, and the same for the light and the mark in the middle.
 */
export function ringsOpening(
  count: number,
  width: number
): { rings: number[]; light: number; mark: number } {
  const n = Math.max(1, count);
  const shut = planOf(n, Math.round(width), false);
  const open = planOf(n, Math.round(width), true);
  const inner = open.r(0, 0.25);
  return {
    rings: Array.from(
      { length: n },
      (_, i) => open.r(i, 0.25) / shut.r(i, 0.25)
    ),
    light: (inner * 1.02) / (shut.heart * 2.2),
    mark: inner / shut.heart,
  };
}

/** A line drawn round a dot: the one they have pressed. */
export function roundDot(dot: Pick<RingDot, 'n' | 'x' | 'y' | 'r'>): string {
  const out = dot.r + 6;
  return stroke(
    Array.from({ length: 33 }, (_, j): Point => {
      const a = (j / 32) * TAU * 1.03 - 1.2;
      const q = out * (1 + 0.03 * Math.sin(a * 2 + 1));
      return [dot.x + Math.cos(a) * q, dot.y + Math.sin(a) * q];
    }),
    { w: 2.4, swell: 0.4, seed: dot.n, taper: 0.2, every: 12, places: 1 }
  );
}
