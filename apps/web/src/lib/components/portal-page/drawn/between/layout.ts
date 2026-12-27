/**
 * Where each piece of writing stands on its slab, and the places worth
 * stopping. PURE: `between.ts` measures the page and puts the pieces there.
 *
 * The opening is set out as it will be SEEN, and then each piece is put
 * wherever on its slab makes it land there, by working the camera backwards: a
 * wall that swings nearer can never push a word off the screen. After that,
 * words keep clear of the gap, and on dark stone they keep clear of the light
 * as well.
 */

import { APART, hangs } from '../letters';
import {
  type Across,
  across,
  flow,
  inLines,
  type SetLines,
  type Wide,
} from './breaks';
import {
  asideOf,
  cameraOf,
  edgesAt,
  eyeAt,
  type Faced,
  type Gap,
  lightAt,
  mix,
  planOf,
  type Two,
} from './slabs';
import type { Place } from './story';
import type { Cast, Lit } from './view';

/** What the page has measured, before anything has its place. */
export interface Measured {
  W: number;
  H: number;
  phone: boolean;
  title: string;
  forYou: string | null;
  stages: readonly {
    name: string;
    gloss: string | null;
    dawn: number;
    /** The minutes of each practice, 0 where nobody knows. */
    minutes: readonly number[];
  }[];
  voices: number;
  places: readonly Place[];
  /** How large each piece is that has a size of its own, by its key. What is not here is not on the page. */
  size: ReadonlyMap<string, Two>;
  /** How wide a text is in the type of: the title, a row of the overview, what is said large, and the name at the price. */
  ew: Wide;
  stepWide: Wide;
  bigWide: Wide;
  wholeWide: Wide;
  forWide: Wide;
  /** From the top of the line under the title to where it stands, and of the facts beside it. */
  lineBase: number;
  factLine: number;
  /** How tall the small lines of a row of the overview are. */
  stepMeta: number;
}

export interface Wall extends Place {
  w: number;
  lit?: Lit;
  cast?: readonly Cast[];
  /** How wide the space for the photograph is, in pixels; or in screens' heights. */
  wide?: number;
  space?: number;
  fade?: Two;
  /** The morning: how far its light comes at first, with the walking, and by itself. */
  morning?: { low: number; mid: number; all: number };
}
/** A piece on its slab. A photograph's has a size too: it can be pressed. */
export interface Spot {
  wall: number;
  x: number;
  y: number;
  w?: number;
  h?: number;
}
/** A place worth stopping. */
export interface Stop {
  /** The part of the page it is in. */
  part: string;
  wall: number;
  /** What is at `sx` on the screen there: so far along the slab. */
  u: number;
  sx: number;
  keys: string[];
  /** How far along all the slabs. */
  s: number;
}
export interface SetOut {
  /** How large the title is, and how it stands over the gap. */
  f: number;
  title: Across;
  spots: Map<string, Spot>;
  stops: Stop[];
  walls: Wall[];
  /** Where each slab begins along the way. */
  starts: number[];
  F: number;
  vx: number;
  vy: number;
  turnIn: number;
  turnOut: number;
  /** What is said large in each stage. */
  names: SetLines[];
  /** The rows of the overview: only names, where there are too many to say more. */
  steps: { size: number; few: boolean; lines: string[][] } | null;
  forYou: SetLines | null;
  whole: SetLines;
  /** How much taller the ways to pay are than their room: more than 1, and they do not fit. */
  waysOver: number;
  /** The same of everything else: more than 1, and something hangs out below, or is too small to be read. */
  over: number;
  /** How wide the facts, and the line under the title, may be. */
  factsWide: number | null;
  lineWide: number | null;
}

/** The smallest between two that will do. */
function least(lo: number, hi: number, ok: (v: number) => boolean): number {
  if (ok(lo)) return lo;
  let [a, b] = [lo, hi];
  for (let i = 0; i < 26; i++) {
    const m = (a + b) / 2;
    if (ok(m)) b = m;
    else a = m;
  }
  return b;
}
const SAMPLES = [0, 0.12, 0.25, 0.37, 0.5, 0.62, 0.75, 0.87, 1];
/** With more stages than this each of them is short. */
export const MANY = 6;
/** The lines of what is said large, in letters. */
const LEAD = 0.98;
/** What is set as large as it goes is read no smaller than this. */
const LEAST = 17;
/** On a phone the stone lies on its side: half its height there, and where its middle is above the bar, in shares of the screen. */
const LIES = 0.065;
const ABOVE = 0.82;

export function setOut(measured: Measured): SetOut {
  const { W, H, phone, places, size, ew, stages } = measured;
  const F = (phone ? 0.84 : 1.18) * H;
  const vy = 0.6 * H;
  const walls: Wall[] = places.map((place) => ({ ...place, w: 0 }));
  const spots = new Map<string, Spot>();
  const stops: Stop[] = [];

  const V = (y: number) => H / 2 - y;
  const has = (key: string) => size.has(key);
  const sz = (key: string): Two => size.get(key) ?? [0, 0];
  const indexOf = (id: string) => walls.findIndex((wall) => wall.id === id);
  const gapOf = (i: number): Gap => {
    const { gap } = walls[i];
    if (!gap) throw new Error('"Between": every slab but the first has a gap');
    return gap;
  };
  /** The most of something over a height of the screen. */
  const over = (y: number, h: number, f: (v: number) => number) =>
    Math.max(...SAMPLES.map((k) => f(V(y + h * k))));
  const right = (g: Gap) => (v: number) => edgesAt(g, v)[1] + 0.006 * H;
  const left = (g: Gap) => (v: number) => 0.006 * H - edgesAt(g, v)[0];
  const lit = (g: Gap) => (v: number) => lightAt(g, v);
  /** On dark stone, past the light. On pale stone, past the gap. */
  const from = (i: number, y: number, h: number) => {
    const g = gapOf(i);
    return over(
      y,
      h,
      walls[i].dark ? (v) => lightAt(g, v) + 0.012 * H : right(g)
    );
  };
  const put = (key: string, wall: number, x: number, y: number) => {
    if (has(key)) spots.set(key, { wall, x, y });
  };
  const stop = (
    part: string,
    wall: number,
    u: number,
    sx: number,
    keys: readonly string[]
  ) => stops.push({ part, wall, u, sx, keys: keys.filter(has), s: 0 });

  /** The margin, and what is kept free at the foot and at the top. */
  const m = phone
    ? Math.max(18, 0.054 * W)
    : Math.min(84, Math.max(26, 0.042 * W));
  const foot = phone ? 0.105 * H : 0.055 * H;
  const high = phone ? 0.075 * H : 0.13 * H;

  /* ── The opening ── */
  interface Opening {
    f: number;
    title: Across;
    pivot: number;
    vx: number;
    /** Where the words on the second slab end. */
    ends: number;
    factsWide: number | null;
    lineWide: number | null;
  }
  function openTall(): Opening {
    const g = gapOf(1);
    const low = 0.045 * H;
    const under = 0.25;
    let lead = 0.965;
    const stack =
      sz('line')[1] + 0.028 * H + sz('offer')[1] + 0.02 * H + sz('facts')[1];
    const tall = H * 0.86 - low - stack;
    let set = inLines(measured.title, ew, { wide: W - 2 * m, tall, lead });
    if (hangs(set.lines)) {
      lead = APART;
      set = inLines(measured.title, ew, { wide: W - 2 * m, tall, lead });
    }
    const n = set.lines.length;
    const f = Math.min(set.f, 0.24 * W, tall / (n * lead + under));
    const top = H - low - stack - f * (n * lead + under);
    let pivot = Math.max(
      ...set.lines.map(
        (line, i) =>
          m +
          (ew(line) + 0.22) * f +
          over(top + (i * lead + 0.2) * f, 0.62 * f, left(g))
      )
    );
    let y = top + f * (n * lead + under);
    for (const [key, gap] of [
      ['line', 0.028],
      ['offer', 0.02],
      ['facts', 0],
    ] as const) {
      put(key, 0, m, y);
      if (!has(key)) continue;
      const [w, h] = sz(key);
      pivot = Math.max(pivot, m + w + 0.02 * W + over(y, h, left(g)));
      y += h + gap * H;
    }
    set.lines.forEach((_, i) => {
      spots.set(`t${i}.0`, { wall: 0, x: m, y: top + i * lead * f });
    });
    put('org', 0, m, 0.014 * H);
    put('in', 0, m + sz('org')[0] + 26, 0.014 * H);
    walls[0].w = pivot;
    return {
      f,
      title: {
        rows: set.lines.map((line) => [line, '']),
        joined: false,
        columns: false,
      },
      pivot,
      vx: 0.5 * W,
      ends: 0,
      factsWide: null,
      lineWide: null,
    };
  }
  function openWide(): Opening {
    const g = gapOf(1);
    const low = 0.078 * H;
    const under = 0.2;
    const rest = (has('line') ? sz('line')[1] + 0.034 * H : 0) + sz('offer')[1];
    const title = across(measured.title, ew, {
      room: W * 0.84,
      tall: 0.55 * H,
    });
    const { rows } = title;
    const n = rows.length;
    // On each slab by itself: a line has another under it only there.
    const lead = [0, 1].some((k) =>
      hangs(rows.map((row) => row[k]).filter(Boolean))
    )
      ? APART
      : 0.97;
    /** The first slab, as it is seen when the gap is so far along. */
    const seen = (pivot: number): Faced => {
      const plan = planOf([{ w: pivot }, { w: 2 * W, gap: g }], [1, 1]);
      const starts = [0, pivot];
      const x = Math.min(pivot + 0.06 * W, 0.5 * W);
      const eye = eyeAt(plan, starts, x, { F, W, turnIn: 0.4, turnOut: 0.055 });
      const ex = asideOf(plan, eye, starts, x, { F, W, vx: x, phone });
      return cameraOf(plan, eye, { F, vx: x, vy, ex, ey: 0 }).walls[0];
    };
    /** What of a slab lands at `sx`; and what height on it lands at `sy`, so far along. */
    const back = ({ m: k }: Faced, sx: number) =>
      (sx * k[5] - k[3]) / (k[0] - sx * k[2]);
    const lift = ({ m: k }: Faced, u: number, sy: number) =>
      sy * (k[2] * u + k[5]) - k[1] * u - k[4];
    const tryAt = (f: number) => {
      const top = H - low - rest - f * (n * lead + under);
      const yl = top + f * (n * lead + under);
      // As far left as it can go while the left slab's words keep their distance from its edge.
      const pivot = least(0.12 * W, 0.7 * W, (p) => {
        const u = back(seen(p), m);
        return (
          rows.every(
            ([l], i) =>
              !l ||
              u +
                (ew(l) + 0.16) * f +
                over(top + (i * lead + 0.1) * f, 0.7 * f, left(g)) <=
                p
          ) && u + sz('facts')[0] * 0.6 + over(yl, sz('facts')[1], left(g)) <= p
        );
      });
      const yo = H - low - sz('offer')[1];
      const beside = (y: number, h: number) => over(y, h, right(g)) + 0.24 * f;
      // One margin for everything on the right-hand slab, whatever its edge does.
      const x = Math.max(
        ...rows.map(
          (_, i) =>
            over(top + i * lead * f + 0.12 * f, 0.7 * f, right(g)) + 0.2 * f
        ),
        has('line') ? beside(yl, sz('line')[1]) - 0.05 * f : 0,
        has('offer') ? beside(yo, sz('offer')[1]) - 0.05 * f : 0
      );
      return {
        f,
        top,
        yl,
        yo,
        pivot,
        x,
        fits:
          top >= 0.15 * H &&
          rows.every(([, r]) => pivot + x + ew(r) * f <= W - m),
      };
    };
    let [lo, hi] = [30, 0.34 * H];
    for (let i = 0; i < 18; i++) {
      const mid = (lo + hi) / 2;
      if (tryAt(mid).fits) lo = mid;
      else hi = mid;
    }
    const { f, top, yl, yo, pivot, x } = tryAt(lo);
    const slab = seen(pivot);
    const start = back(slab, m);
    const base = 0.8;
    // Each baseline on the left slab meets, at its near end, the baseline it belongs to across the gap.
    rows.forEach(([l], i) => {
      const y = top + i * lead * f;
      spots.set(`t${i}.1`, { wall: 1, x, y });
      spots.set(`t${i}.0`, {
        wall: 0,
        x: start,
        y: lift(slab, start + ew(l) * f, y + base * f) - base * f,
      });
    });
    put('line', 1, x + 0.05 * f, yl);
    put('offer', 1, x + 0.05 * f, yo);
    put('org', 0, start, lift(slab, start, 0.045 * H) - sz('org')[1] / 2);
    put('in', 1, W - m - sz('in')[0] - pivot, 0.045 * H - sz('in')[1] / 2);
    put(
      'facts',
      0,
      start,
      lift(slab, start + sz('facts')[0], yl + measured.lineBase) -
        measured.factLine
    );
    walls[0].w = pivot;
    const second = has('offer') || has('line') ? x + 0.05 * f : 0;
    return {
      f,
      title,
      pivot,
      vx: Math.min(pivot + 0.06 * W, 0.5 * W),
      ends: Math.max(
        ...rows.map(([, r]) => x + ew(r) * f),
        (has('offer') ? x + 0.05 * f : 0) + sz('offer')[0]
      ),
      factsWide: pivot - start - over(yl, sz('facts')[1], left(g)) - 0.14 * f,
      lineWide: W - m - pivot - second,
    };
  }
  const { f, title, pivot, vx, ends, factsWide, lineWide } = phone
    ? openTall()
    : openWide();
  stop('start', 0, vx, vx, ['org', 'in', 'line', 'offer', 'facts']);

  /* ── Who it is for: large, alone, and the stone beside it ── */
  function why(): SetLines | null {
    const next = gapOf(2);
    if (!phone) walls[1].w = ends + 0.05 * W + 0.09 * H;
    if (!measured.forYou || !has('for')) {
      walls[1].w = phone ? 0.9 * W : Math.max(1.12 * W - pivot, walls[1].w);
      return null;
    }
    const lead = 1.1;
    const y = phone ? 0.075 * H : 0.13 * H;
    const sx = phone ? m : 0.075 * W;
    const wide = phone ? 0.68 * W : 0.67 * W;
    const u = phone ? 0.8 * W : ends + sx + 0.02 * W;
    // What the creator wrote after it stands under it, small.
    const under = sz('more')[1];
    // Too much for that, and it has a place of its own.
    const apart = under > 0.36 * H;
    const more = under && !apart ? under + 0.03 * H : 0;
    const tall = (phone ? 0.8 : 0.74) * H - more;
    const set = flow(measured.forYou, measured.forWide, {
      wide,
      tall,
      lead,
      most: phone ? 0.122 * W : 0.115 * H,
    });
    const high = set.f * lead * set.lines.length;
    const top = y + Math.max(0, (tall - high) * 0.4);
    put('for', 1, u, top);
    stop('why', 1, u, sx, apart ? ['for'] : ['for', 'more']);
    let end = u + wide;
    if (apart) {
      const at = phone ? u + 0.93 * W : end + 0.07 * W;
      put('more', 1, at, y);
      stop('why', 1, at, sx, ['more']);
      end = at + sz('more')[0];
    } else put('more', 1, u, top + high + 0.03 * H);
    walls[1].w = end + 0.005 * W + over(0.05 * H, 0.8 * H, left(next));
    return set;
  }
  const forYou = why();

  /* ── The whole portal, on one wall: the light is cut to its shape ── */
  function whole(): SetOut['steps'] {
    const i = indexOf('way');
    const g = gapOf(i);
    const next = gapOf(i + 1);
    const n = stages.length;
    if (n < 2) {
      g.reach *= 1.2;
      walls[i].w = 0.62 * W + over(0.1 * H, 0.8 * H, left(next));
      return null;
    }
    const R = phone ? W : H;
    const top = phone ? 0.155 * H : 0.17 * H;
    const pitch = ((phone ? 0.885 : 0.945) * H - top) / n;
    const sx = phone ? 0.13 * W : 0.055 * W;
    const reach = stages.map(({ dawn }, k) =>
      dawn
        ? 1.3 * R
        : mix(phone ? 0.21 : 0.46, 0.016, (n > 2 ? k / (n - 2) : 1) ** 0.85) * R
    );
    const shape: Two[] = [[H, reach[0] * 1.7]];
    stages.forEach(({ dawn }, k) => {
      const v = V(top + pitch * (k + 0.5));
      if (!dawn)
        shape.push([v + pitch * 0.12, reach[k]], [v - pitch * 0.12, reach[k]]);
      else if (phone)
        shape.push(
          [v + pitch * 0.32, reach[k] * 0.62],
          [v - pitch * 0.5, reach[k]]
        );
      else
        shape.push(
          [v + pitch * 0.76, 0.14 * W],
          [v + pitch * 0.375, 0.95 * W],
          [v - pitch * 0.53, 1.87 * W]
        );
    });
    shape.push([-H, 2.2 * W]);
    g.shape = shape;
    const x = stages.map(({ dawn }, k) => {
      const edge = over(top + pitch * (k + 0.2), pitch * 0.6, right(g));
      if (dawn) return edge + (phone ? 0.06 : 0.14) * W;
      return edge + reach[k] + (phone ? 0.03 : 0.02) * W;
    });
    const room = x.map((u) => W * 0.955 - sx - u);
    /** What you do in each stage. Where there are too many, or they are too long to read here, only their names. */
    const row = (
      k: number,
      tall: number,
      most: number,
      few: boolean,
      exact = false
    ) =>
      flow(
        few ? stages[k].name : (stages[k].gloss ?? stages[k].name),
        measured.stepWide,
        { wide: room[k], tall, lead: 1.1, most, exact }
      );
    const fits = (few: boolean) =>
      Math.min(
        ...stages.map(
          (_, k) =>
            row(
              k,
              few ? pitch * 0.84 : pitch * (phone ? 0.54 : 0.58),
              (phone ? 0.068 : 0.046) * W,
              few
            ).f
        )
      );
    const many = n > MANY;
    let few = many && phone;
    let size = fits(few);
    if (!few && size < (phone ? 16 : 20)) {
      few = true;
      size = fits(true);
    }
    let meta = measured.stepMeta;
    if (few) meta = 0;
    else if (many) {
      // With air between them.
      meta *= 0.5;
      size = Math.min(size, (0.84 * pitch - 24) / 1.1);
    }
    const lines = stages.map((_, k) => row(k, 1e4, size, few, true).lines);
    stages.forEach((_, k) => {
      const tall = lines[k].length * size * 1.1 + meta;
      put(`step.${k}`, i, x[k], top + pitch * (k + 0.5) - tall / 2);
    });
    put('all', i, W - m - sx - sz('all')[0], 0.045 * H);
    stop('whole', i, 0, sx, ['all', ...stages.map((_, k) => `step.${k}`)]);
    walls[i].w = (phone ? 1 : 1.03) * W + over(0.1 * H, 0.8 * H, left(next));
    return { size, few, lines };
  }
  const steps = whole();

  /* ── The stages ── */
  const names: SetLines[] = [];
  /** The light that belongs to a stage's practices: at each of them it gets as far as that one is long. */
  function shareOf(minutes: readonly number[]): number[] {
    const known = minutes.filter(Boolean);
    const mean = known.length
      ? known.reduce((a, b) => a + b, 0) / known.length
      : 1;
    const top = Math.max(...minutes) || 1;
    return minutes.map((one) => (one || mean) / top);
  }
  stages.forEach((stage, q) => {
    const id = `s${q}`;
    const key = (name: string | number) => `${id}.${name}`;
    const i = indexOf(id);
    const wall = walls[i];
    const g = gapOf(i);
    const next = gapOf(i + 1);
    const prs = stage.minutes.map((_, k) => key(k + 1)).filter(has);
    const more = key('more');
    const about = key('about');
    /** With no practices the button that asks for the rest stands under what the stage is about. */
    const lone = prs.length || !has(more) ? 0 : sz(more)[1] + 0.012 * H;
    const aboutTall = sz(about)[1] + lone;
    /** What is said large, and the stage's name over it. With nothing written, the name is the large thing. */
    const big = key(stage.gloss ? 'gloss' : 'name');
    const over_ = stage.gloss ? key('name') : '';
    const th = sz(over_)[1];
    const text = stage.gloss ?? stage.name;
    const words = text.trim().split(/\s+/).length;
    const part = `stage-${q + 1}`;
    const last = q === stages.length - 1;
    const share = shareOf(stage.minutes);
    const shareFor = (pr: string) => share[prs.indexOf(pr)];
    const say = (wide: number, tall: number, most: number, rows?: number) => {
      const set = flow(text, measured.bigWide, {
        wide,
        tall,
        lead: LEAD,
        most,
        rows,
      });
      names[q] = set;
      return { ...set, h: set.f * LEAD * set.lines.length };
    };
    const place = (name: string, x: number, y: number) =>
      spots.set(name, { wall: i, x, y });
    /** The rest of a stage is asked for right under the last thing in it. */
    const under = () => {
      const end = prs[prs.length - 1] ?? about;
      const at = spots.get(end);
      if (at) put(more, i, at.x, at.y + sz(end)[1] + 0.012 * H);
    };
    /** The light a photograph is in can be pressed, like the words. */
    const shot = (y: number, h: number, wide?: number) => {
      if (!wall.picture) return;
      spots.set(key('shot'), {
        wall: i,
        x: over(y, h, right(g)),
        y,
        w: wide ?? Math.max(0.06 * W, 0.7 * Math.min(g.reach, 0.34 * W)),
        h,
      });
    };

    /** One of many, on a phone: all of it at one stop. Every other one the other way up. */
    function briefTall(): number {
      const flip = q % 2 === 1;
      const list = [...prs, ...(has(more) ? [more] : [])];
      const sx = 0.13 * W;
      const all = list.reduce((sum, p) => sum + sz(p)[1] + 0.012 * H, 0);
      const y1 = flip ? high : H - foot - all;
      const x =
        Math.max(
          over(
            high,
            H - foot - high,
            wall.dark ? (v) => lightAt(g, v) - 0.02 * W : right(g)
          ),
          m - sx
        ) +
        0.02 * W;
      const beside = Math.min(x, W * 0.975 - sx - (sz(prs[0])[0] || 0));
      let y = y1;
      for (const p of list) {
        put(p, i, beside, y);
        y += sz(p)[1] + 0.012 * H;
      }
      const room = H - foot - high - all - th - 0.07 * H;
      const set = say(
        W * 0.955 - sx - x,
        Math.min(room, 0.4 * H),
        0.066 * H,
        Math.max(2, Math.ceil(words / 1.75))
      );
      const top = flip
        ? H - foot - set.h
        : Math.max(high + th + 0.012 * H, y1 - 0.05 * H - set.h);
      place(big, x, top);
      put(over_, i, x, top - th - 0.01 * H);
      stop(part, i, 0, sx, [big, over_, ...list]);
      shot(0.3 * H, 0.2 * H);
      return 0.93 * W;
    }
    function briefWide(): number {
      const flip = q % 2 === 1;
      const list = [...prs, ...(has(more) ? [more] : [])];
      const sx = 0.085 * W;
      const pw = sz(prs[0])[0] || 0.2 * W;
      const apart = 0.022 * W;
      const tallest = Math.max(0, ...prs.map((p) => sz(p)[1]));
      const first = say(0.64 * W, 0.34 * H, 0.125 * H, 3);
      const yT = flip ? H * 0.93 - first.h - th - 0.012 * H : 0.145 * H;
      const xT = from(i, yT, first.h + th) + 0.026 * W;
      const set = say(W * 0.955 - sx - xT, 0.36 * H, first.f, 3);
      put(over_, i, xT + 0.03 * set.f, yT);
      place(big, xT, yT + th + 0.012 * H);
      const xP = from(i, flip ? 0.16 * H : 0.6 * H, 0.28 * H) + 0.026 * W;
      const n = Math.max(
        1,
        Math.floor((W * 0.97 - sx - xP + apart) / (pw + apart))
      );
      const yP = flip
        ? 0.16 * H
        : Math.max(0.58 * H, yT + th + set.h + 0.075 * H);
      prs.forEach((p, j) => {
        put(
          p,
          i,
          xP + (j % n) * (pw + apart),
          yP + Math.floor(j / n) * (tallest + 0.03 * H)
        );
      });
      const rows = Math.ceil(prs.length / n);
      put(more, i, xP, yP + rows * (tallest + 0.03 * H) - 0.01 * H);
      stop(part, i, 0, sx, [big, over_, ...list]);
      shot(0.35 * H, 0.2 * H);
      return 0.99 * W - 0.03 * W;
    }

    /** A poster: the name as wide as the screen, in the light or beside it. Then what is in the stage, in columns. */
    function poster(): number {
      let sx = 0.1 * W;
      if (wall.low) sx = 0.2 * W;
      else if (wall.dark) sx = 0.14 * W;
      const y0 = H - foot;
      const room = (wall.low ? 0.29 : 0.44) * H;
      const y1 = wall.low ? 0.29 * H : y0 - room;
      const x = Math.max(from(i, y1, room), m - sx) + 0.02 * W;
      const set = say(
        W * 0.955 - sx - x,
        room,
        0.105 * H,
        Math.max(2, Math.ceil(words / 1.75))
      );
      const y = wall.low ? y1 : y0 - set.h;
      place(big, x, y);
      put(over_, i, x + set.f * 0.02, y - th - 0.012 * H);
      stop(part, i, 0, sx, [big, over_]);
      if (wall.low) shot(0.6 * H, 0.16 * H, 0.1 * W);
      else shot(0.12 * H, 0.26 * H, wall.turn ? 0.45 * W : undefined);

      let u = W;
      let cy = high;
      const cols: { key: string; u: number }[][] = [[]];
      for (const p of [about, ...prs, more].filter(has)) {
        if (cy + sz(p)[1] > H - foot && cols[cols.length - 1].length) {
          u += W * 0.93;
          cy = high;
          cols.push([]);
        }
        put(p, i, u, cy);
        cols[cols.length - 1].push({ key: p, u });
        cy += sz(p)[1] + 0.026 * H;
      }
      for (const col of cols)
        if (col.length)
          stop(
            part,
            i,
            col[0].u,
            m,
            col.map((one) => one.key)
          );
      if (wall.low && has('words')) {
        u += W;
        put('words', i, u, 0.16 * H);
        stop(part, i, u, m, ['words']);
      }
      if (last && has('after')) {
        u += W;
        put('after', i, u, 0.1 * H);
        stop('after', i, u, m, ['after']);
      }
      const end = u + 0.9 * W;
      const first = cols[0].filter((one) => prs.includes(one.key));
      if (!wall.turn && first.length) {
        const mid = (p: string) => (spots.get(p)?.y ?? 0) + sz(p)[1] / 2;
        const low = Math.max(
          ...cols[0].map(({ key }) => (spots.get(key)?.y ?? 0) + sz(key)[1])
        );
        const free = Math.min(0.42 * H, H - low) / 1.55;
        wall.lit = wall.dark
          ? {
              way: 2,
              hue: wall.low ? 0.6 : 0.24,
              power: wall.low ? 0.17 : 0.8,
              at: [
                [0.9 * W, free * 0.8],
                ...first.map(
                  ({ key }, j): Two => [
                    (1.1 + (0.68 * j) / Math.max(1, first.length - 1)) * W,
                    free * (0.25 + 0.75 * shareFor(key)),
                  ]
                ),
                [end + 0.1 * W, 0.03 * H],
              ],
            }
          : {
              way: 0,
              start: 0.932 * W,
              hue: 0.06,
              power: 1,
              at: [
                [V(H * 1.1), 0.97 * W],
                ...first
                  .map(
                    ({ key }): Two => [
                      V(mid(key)),
                      (0.52 + 0.4 * shareFor(key)) * W,
                    ]
                  )
                  .reverse(),
                [V(-0.1 * H), 0.56 * W],
              ],
            };
      }
      return end;
    }

    /** What you do there, whole and large: along the foot of the wall where it is level, down the wall where the way goes down. */
    function along(): number {
      const up = wall.set === 'row';
      const sx = (up ? 0.085 : 0.1) * W;
      const ah = aboutTall;
      const pw = sz(prs[0])[0];
      const pitch = pw + 0.03 * W;
      const seat = 0.06 * W;
      const sayY = up ? high : H - 0.1 * H - th - ah - 0.02 * H;
      const sayX =
        (up ? over(sayY, th + ah, lit(g)) : from(i, sayY, th + ah)) + 0.03 * W;
      put(over_, i, sayX, sayY);
      put(about, i, sayX, sayY + th + 0.02 * H);
      const top = 0.105 * H;
      const tall = up
        ? H * 0.945 - sayY - th - ah - 0.07 * H
        : sayY - top - 0.03 * H;
      const y0 = up ? H * 0.945 - tall : top;
      const x = from(i, y0, tall) + 0.022 * W;
      const set = say(W * 0.955 - sx - x, tall, 0.172 * H);
      const wide = set.f * Math.max(...set.lines.map(measured.bigWide));
      place(big, x, up ? H * 0.945 - set.h : top);
      stop(part, i, 0, sx, [big, over_, about, ...(lone ? [more] : [])]);
      // Then what is in it, with the next gap already in sight at the end of the wall.
      const second = Math.max(W - sx, x + wide) + seat + 0.02 * W;
      const tallest = Math.max(0, ...prs.map((p) => sz(p)[1]));
      const from_ = up ? 0.34 * H : 0.15 * H;
      const drop =
        up || prs.length < 2
          ? 0
          : Math.min(
              0.19 * H,
              (H * 0.92 - from_ - tallest) / Math.min(2, prs.length - 1)
            );
      prs.forEach((p, j) => {
        put(p, i, second + j * pitch, from_ + Math.max(0, (j % 3) * drop));
      });
      under();
      shot(0.15 * H, 0.26 * H);
      for (let j = 0; j < prs.length; j += 3)
        stop(part, i, second + j * pitch, seat, [
          ...prs.slice(j, j + 3),
          ...(j + 3 >= prs.length ? [more] : []),
        ]);
      const shown = prs.slice(0, 11);
      const end = second + prs.length * pitch;
      if (shown.length)
        wall.lit = up
          ? {
              way: 1,
              hue: 0.05,
              power: 1,
              at: [
                [second - 0.32 * W, 0],
                ...shown.map(
                  (p, j): Two => [
                    second + j * pitch + pw * 0.45,
                    Math.min(
                      0.93 * H,
                      Math.max(
                        from_ + sz(p)[1] + 0.05 * H,
                        (0.3 + 0.61 * share[j]) * H
                      )
                    ),
                  ]
                ),
                [end + 0.05 * W, 0.4 * H],
              ],
            }
          : {
              way: 2,
              hue: 0.22,
              power: 0.66,
              at: [
                [second - 0.34 * W, 0.16 * H],
                ...shown.map(
                  (p, j): Two => [
                    second + (j + (j ? 0 : 0.1)) * pitch,
                    Math.min(
                      (H - (spots.get(p)?.y ?? 0) - sz(p)[1]) / 1.55,
                      (0.08 + 0.26 * share[j]) * H
                    ),
                  ]
                ),
                [end - 0.1 * W, 0.06 * H],
              ],
            };
      return prs.length ? end - 0.06 * W : x + wide + 0.05 * W;
    }

    /** The lowest. The guide speaks where it is darkest. */
    function lowest(): number {
      const sx = 0.145 * W;
      const y = 0.23 * H;
      const x = 0.065 * W;
      const set = say(W * 0.955 - sx - x, 0.5 * H, 0.19 * H);
      place(big, x, y);
      put(over_, i, x + set.f * 0.03, y - th - 0.012 * H);
      stop(part, i, 0, sx, [big, over_]);
      const u = W;
      const top = high + 0.05 * H;
      const room = 0.74 * H;
      const least = 0.02 * H;
      /** As many of the practices under each other as there is height for. */
      const cols: string[][] = [[]];
      let filled = 0;
      for (const p of prs) {
        if (filled && filled + sz(p)[1] > room) {
          cols.push([]);
          filled = 0;
        }
        cols[cols.length - 1].push(p);
        filled += sz(p)[1] + least;
      }
      const wide = Math.max(0, ...prs.map((p) => sz(p)[0]));
      const pitch = wide + 0.045 * W;
      const px = u + 0.38 * W;
      cols.forEach((col, c) => {
        const all = col.reduce((sum, p) => sum + sz(p)[1], 0);
        const air = Math.min(
          0.085 * H,
          (room - all) / Math.max(1, col.length - 1)
        );
        let yy = top;
        for (const p of col) {
          put(p, i, px + c * pitch, yy);
          yy += sz(p)[1] + (cols.length > 1 ? least : air);
        }
      });
      let end = px + cols.length * pitch - 0.045 * W;
      // What the guide says and what the stage is about stand under each other, if there is height for both.
      const says = has('words') ? 0.14 * H + sz('words')[1] + 0.05 * H : top;
      const both = says + aboutTall <= 0.965 * H;
      put('words', i, u, 0.14 * H);
      if (both)
        put(
          about,
          i,
          u,
          has('words') ? Math.max(says, 0.9 * H - aboutTall) : says
        );
      else {
        end += 0.07 * W;
        put(about, i, end, top);
      }
      under();
      shot(0.62 * H, 0.22 * H, 0.06 * W);
      // What can be read from one place, and then on from the first that cannot.
      const seat = 0.085 * W;
      const rest = [
        ['words', ...(both ? [about] : []), ...(lone && both ? [more] : [])],
        ...cols.map((col) =>
          col.at(-1) === prs.at(-1) ? [...col, more] : col
        ),
        ...(both ? [] : [[about, ...(lone ? [more] : [])]]),
      ].map((keys) => keys.filter((one) => spots.has(one)));
      let [at, keys]: [number, string[]] = [u, []];
      for (const col of rest) {
        if (!col.length) continue;
        const x = spots.get(col[0])?.x ?? u;
        if (keys.length && x + sz(col[0])[0] - at + seat > 0.985 * W) {
          stop(part, i, at, seat, keys);
          [at, keys] = [x, []];
        }
        keys.push(...col);
      }
      stop(part, i, at, seat, keys);
      wall.lit = {
        way: 0,
        start: u - 0.13 * W,
        hue: 0.6,
        power: 0.12,
        at: [
          [V(H * 1.1), 0.1 * W],
          ...cols[0]
            .slice(0, 10)
            .map(
              (p, j): Two => [
                V((spots.get(p)?.y ?? 0) + sz(p)[1] * 0.4),
                (0.08 + 0.38 * share[j]) * W,
              ]
            )
            .reverse(),
          [V(-0.1 * H), 0.34 * W],
        ],
      };
      return (both ? end : end + sz(about)[0]) + 0.05 * W;
    }

    /** Where it turns: said over what you do, and what is different afterwards on the same wall. */
    function stack(): number {
      const sx = 0.095 * W;
      const y = 0.12 * H;
      const x = from(i, y, 0.5 * H) + 0.035 * W;
      const ah = aboutTall;
      const set = say(
        W * 0.95 - sx - x,
        Math.min(0.46 * H, 0.95 * H - ah - 0.05 * H - y - th),
        0.19 * H
      );
      put(over_, i, x + set.f * 0.03, y);
      place(big, x, y + th + 0.012 * H);
      put(
        about,
        i,
        x + set.f * 0.03,
        Math.min(H * 0.95 - ah, Math.max(0.66 * H, y + th + set.h + 0.06 * H))
      );
      stop(part, i, 0, sx, [big, over_, about, ...(lone ? [more] : [])]);
      if (wall.picture)
        spots.set(key('shot'), {
          wall: i,
          x: x + 0.12 * W,
          y: 0.02 * H,
          w: 0.32 * W,
          h: 0.09 * H,
        });
      let u = 1.02 * W;
      const pw = sz(prs[0])[0];
      const per = prs.length > 2 ? 3 : 2;
      const pitch = pw + (per > 2 ? 0.03 : 0.05) * W;
      prs.forEach((p, j) => {
        put(p, i, u + j * pitch, (0.3 + 0.05 * (j % 2)) * H);
      });
      under();
      for (let j = 0; j < prs.length; j += per)
        stop(part, i, u + j * pitch, (per > 2 ? 0.06 : 0.1) * W, [
          ...prs.slice(j, j + per),
          ...(j + per >= prs.length ? [more] : []),
        ]);
      u += prs.length * pitch + 0.03 * W;
      if (last && has('after')) {
        u += 0.02 * W;
        put('after', i, u, 0.13 * H);
        stop('after', i, u, 0.085 * W, ['after']);
        u += sz('after')[0];
      }
      return u + 0.02 * W;
    }

    let end: number;
    if (wall.set === 'brief') end = phone ? briefTall() : briefWide();
    else if (phone) end = poster();
    else if (wall.set === 'row' || wall.set === 'steps') end = along();
    else if (wall.low) end = lowest();
    else end = stack();
    wall.w =
      end +
      (next.front > W ? next.front / 2 : over(0.1 * H, 0.8 * H, left(next)));
    if (!wall.turn) return;
    // The light goes all the way.
    g.reach = 12 * W;
    wall.space = phone ? (0.8 * W) / H : 1.6;
    wall.fade = phone ? [0.5 * H, 0.2 * H] : [0.27 * H, 0.17 * H];
    wall.morning = { low: 0.05 * W, mid: (phone ? 9 : 6) * W, all: 12 * W };
    wall.cast = phone
      ? [[0.86 * W, V(0.44 * H), 1.95 * W, 0.075 * H]]
      : [[0.16 * W, V(0.33 * H), 1.62 * W, 0.115 * H]];
    if (!phone && g.hold) g.hold.shade = 0;
  });

  /* ── Who leads it ── */
  const gi = indexOf('guide');
  function guide(): void {
    const wall = walls[gi];
    const g = gapOf(gi);
    /** What the guide says is said in the lowest stage, where there is one. */
    const own = has('words') && !walls.some((one) => one.low);
    const sx = phone ? 0.14 * W : 0.03 * W;
    const pictured = !!wall.picture;
    let u: number;
    if (phone) {
      const y = H - foot - sz('lead')[1];
      if (pictured) wall.wide = W * 0.84;
      g.reach = wall.wide ?? 0.5 * W;
      wall.fade = [y - 0.06 * H, 0.16 * H];
      if (pictured) {
        put('lead', gi, m - sx, y);
        stop('guide', gi, 0, sx, ['lead']);
      }
      // With no photograph the words stand on the stone, past the gap.
      u = pictured ? W : over(0, H, right(g)) + 0.03 * W;
      let y2 = 0.14 * H;
      if (own) {
        put('words', gi, u, y2);
        y2 += sz('words')[1] + 0.03 * H;
      }
      if (!pictured) put('lead', gi, u, y2);
      if (own || !pictured) {
        stop('guide', gi, u, m, [
          ...(own ? ['words'] : []),
          ...(pictured ? [] : ['lead']),
        ]);
        u += 0.92 * W;
      }
      // As many voices as one screen holds.
      let y3 = 0.13 * H;
      let on: string[] = [];
      for (let j = 0; j < measured.voices; j++) {
        const key = `voice.${j}`;
        if (!has(key)) continue;
        if (on.length && y3 + sz(key)[1] > 0.84 * H) {
          stop('guide', gi, u, m, on);
          u += 0.92 * W;
          y3 = 0.13 * H;
          on = [];
        }
        put(key, gi, u, y3);
        on.push(key);
        y3 += sz(key)[1] + 0.075 * H;
      }
      if (on.length) {
        stop('guide', gi, u, m, on);
        u += 0.92 * W;
      }
    } else {
      if (pictured) wall.wide = 0.74 * H;
      g.reach = wall.wide ?? 0.3 * W;
      u = over(0, H, right(g)) + (wall.wide ?? 0) + 0.055 * W;
      const y = own ? 0.2 * H : 0.36 * H;
      if (own) put('words', gi, u, y);
      put('lead', gi, u, y + (own ? sz('words')[1] + 0.05 * H : 0));
      if (own || has('lead'))
        stop('guide', gi, 0, sx, [...(own ? ['words'] : []), 'lead']);
      u += Math.max(own ? sz('words')[0] : 0, sz('lead')[0]) + 0.08 * W;
      for (let j = 0; j < measured.voices; j++) {
        const key = `voice.${j}`;
        if (!has(key)) continue;
        put(key, gi, u, (0.22 + 0.14 * (j % 2)) * H);
        if (!(j % 2)) stop('guide', gi, u, 0.1 * W, [key, `voice.${j + 1}`]);
        u += sz(key)[0] + 0.07 * W;
      }
    }
    wall.w = Math.max(u, 0.9 * W);
  }
  if (gi > 0) guide();

  /* ── The price, in the light, between the last two slabs ── */
  const li = walls.length - 1;
  const pi = li - 1;
  /** Where the stone lies at last, or null: then under the last links. */
  let free: Two | null = null;
  let between = 0;
  let waysOver = 0;
  function price(): SetLines {
    const g = gapOf(li);
    const edge = gi > 0 ? walls[gi].w : walls[pi].w - g.front / 2;
    const lead = 1.04;
    const set = inLines(measured.title, measured.wholeWide, {
      wide: phone ? 0.89 * W : W * 0.74,
      tall: phone ? 0.13 * H : 0.17 * H,
      lead,
      most: phone ? 0.135 * W : 0.08 * W,
    });
    let u = edge + (phone ? 0.16 * W : 0.075 * W);
    const sx = phone ? m : 0.12 * W;
    const y0 = phone ? 0.06 * H : 0.105 * H;
    put('whole', pi, u, y0);
    let y = y0 + set.f * lead * set.lines.length + (phone ? 0.018 : 0.055) * H;
    const near =
      phone &&
      has('cover') &&
      y + sz('cover')[1] + 0.02 * H + sz('ways')[1] < 0.985 * H;
    if (near) {
      put('cover', pi, u, y);
      y += sz('cover')[1] + 0.02 * H;
    }
    put('ways', pi, u, y);
    waysOver = sz('ways')[1] / ((phone ? 0.985 : 0.97) * H - y);
    if (phone) {
      const first = ['whole', 'ways', ...(near ? ['cover'] : [])];
      const cols = [{ u, keys: first }];
      let cy = y + sz('ways')[1] + 0.03 * H;
      for (const p of [
        'costs',
        'needs',
        'then',
        'sure',
        ...(near ? [] : ['cover']),
      ]) {
        if (!has(p)) continue;
        if (cy + sz(p)[1] > H - 0.05 * H) {
          u += W;
          cy = 0.1 * H;
          cols.push({ u, keys: [] });
        }
        put(p, pi, u, cy);
        cols[cols.length - 1].keys.push(p);
        cy += sz(p)[1] + 0.04 * H;
      }
      for (const col of cols)
        stops.push({ part: 'price', wall: pi, sx, s: 0, ...col });
      // Under the last of it, if that ends above the stone: `cy` is where one more would begin.
      if (cy - 0.04 * H < (0.955 - LIES - 0.02) * H && cols.length > 1)
        free = [u + 0.8 * W - sx, 0.955];
      u += W * 0.95;
    } else {
      const cx = u + sz('ways')[0] + 0.045 * W;
      put('cover', pi, cx, y + 0.015 * H);
      put(
        'costs',
        pi,
        cx,
        y + 0.015 * H + (has('cover') ? sz('cover')[1] + 0.035 * H : 0)
      );
      stop('price', pi, u, sx, ['whole', 'ways', 'cover', 'costs']);
      free = [u + 0.855 * W - sx, 0.965];
      u = edge + 0.885 * W;
    }
    between = u - edge;
    g.front = between;
    g.back = between - 0.02 * H;
    walls[pi].w = edge + between / 2;
    if (free && g.hold) {
      g.hold.x = free[0] - edge - between / 2;
      g.hold.y = [free[1]];
    }
    return set;
  }
  const wholeSet = price();

  /* ── In the changed place: the questions, and beside them what happens next ── */
  function questions(): void {
    let u = between / 2 + 0.1 * W;
    const sx = phone ? 0.1 * W : 0.13 * W;
    const y = phone ? 0.1 * H : 0.15 * H;
    const more = phone ? [] : ['then', 'sure', 'needs'].filter(has);
    const asks = [...size.keys()].filter((key) => /^faq\.\d+$/.test(key));
    const endY = H - (phone ? foot : 0.09 * H) - sz('end')[1];
    const [first] = asks;
    if (first) put(first, li, u, y);
    const x = u + (first ? sz(first)[0] + 0.065 * W : 0);
    let yy = y + 0.012 * H;
    for (const p of more) {
      put(p, li, x, yy);
      yy += sz(p)[1] + 0.05 * H;
    }
    asks.slice(1).forEach((key, j) => {
      stop('faq', li, u, sx, [asks[j], ...(j ? [] : more)]);
      u += (j || phone ? 1 : 1.02) * W;
      put(key, li, u, y);
    });
    // The end stands under the last question if there is room, and by itself if there isn't.
    const last = asks[asks.length - 1];
    const tall = last ? y + sz(last)[1] : 0;
    const own = [...(last ? [last] : []), ...(asks.length > 1 ? [] : more)];
    let at = endY;
    let alone = tall + 0.02 * H > endY;
    // With no room for the stone at the price, it lies here, under the last links.
    if (!free) {
      at = tall + 0.06 * H;
      alone = at + sz('end')[1] > (ABOVE - LIES - 0.02) * H;
    }
    if (alone) {
      stop('faq', li, u, sx, own);
      u += 0.95 * W;
      put('end', li, u, 0.45 * H);
      stop('faq', li, u, sx, ['end']);
    } else {
      put('end', li, u, at);
      stop('faq', li, u, sx, [...own, 'end']);
    }
    const { hold } = gapOf(li);
    if (!free && hold) {
      hold.x = u - sx + 0.8 * W;
      hold.y = [ABOVE];
    }
    walls[li].w = u + 1.2 * W;
  }
  questions();

  // Turning towards the next wall begins only when the last words on this one have been left.
  const turnIn = Math.min(
    phone ? 0.36 : 0.4,
    phone ? (pivot - vx) / W - 0.005 : 1
  );
  // So a wall with few words on it is still long enough to read them on.
  for (const { part, wall, u, sx } of stops)
    if (part.startsWith('stage'))
      walls[wall].w = Math.max(walls[wall].w, u - sx + vx + turnIn * W);
  const starts = [0];
  walls.forEach((wall, i) => {
    starts.push(starts[i] + wall.w);
  });
  stops.forEach((one, i) => {
    one.s = i ? starts[one.wall] + one.u + vx - one.sx : vx;
  });
  /** What was made to fit already, by its size. */
  const flowed = new Set([
    'for',
    'whole',
    ...stages.flatMap(({ gloss }, q) => [
      `s${q}.${gloss ? 'gloss' : 'name'}`,
      `step.${q}`,
    ]),
  ]);
  const feet = [...spots].map(([key, { wall, y, h }]) =>
    // The first slab is seen from aside.
    h !== undefined || !wall || !has(key) || flowed.has(key) || key === 'ways'
      ? 0
      : (y + sz(key)[1]) / H
  );
  const large = [...names, forYou, wholeSet].map((one) =>
    one ? LEAST / one.f : 0
  );
  return {
    f,
    title,
    spots,
    stops,
    walls,
    starts,
    F,
    vx,
    vy,
    turnIn,
    turnOut: phone ? 0.3 : 0.055,
    names,
    steps,
    forYou,
    whole: wholeSet,
    waysOver,
    over: Math.max(...feet, ...large),
    factsWide,
    lineWide,
  };
}
