/**
 * Draws the lines, the one dark, and says where the pictures lie, in the
 * page's own pixels. It is asked again whenever something has moved, and
 * draws again only the parts that have.
 *
 * The one line is a person. It comes back in on the side where it left, so it
 * can be followed from the first screen to the button, and it is always as
 * heavy as what it has gathered so far.
 */
import type { GatheringColours } from './colours';
import {
  type Along,
  acrossAt,
  area,
  backwards,
  bend,
  beside,
  type Course,
  clamp,
  drawn,
  ease,
  flip,
  hang,
  heightAt,
  ink,
  join,
  mix,
  type Point,
  part,
  points,
  shape,
  shareAt,
  through,
} from './lines';
import {
  crossing,
  falling,
  MANY,
  type Part,
  type PartOf,
  type Placed,
  type Sheet,
  type StageHere,
  scaled,
} from './place';

/** On the page, in pixels from its top left. */
export interface Box {
  l: number;
  t: number;
  r: number;
  b: number;
  w: number;
  h: number;
}
export interface Boxes {
  before: Box | null;
  whole: Box | null;
  low: Box | null;
  guide: Box | null;
  price: Box | null;
  /** The button in the price: the line ends in it. */
  go: Box | null;
}

export interface Fade {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  stops: [at: number, colour: string][];
}
export interface Shape {
  key: string;
  /** The ground, or the lines on it. */
  on: 'planes' | 'held';
  d: string;
  fill: string | Fade;
  /** What it may not leave: a clip's own name. */
  within?: string;
}
/** How a photograph is drawn, by what its stage does (`engrave.ts`). */
export type PictureRole =
  | 'cross'
  | 'down'
  | 'deep'
  | 'return'
  | 'guide'
  | 'day';
export interface Pic {
  key: string;
  src: string | null;
  role: PictureRole;
  /** What of it is seen. */
  corners: Point[];
  /** Left, top, width, height. */
  lies: readonly [number, number, number, number];
  /** How steeply its lines run. */
  angle?: number;
  /** It is turned over: its strong side is on the right. */
  over?: boolean;
}
/** Words that are there only where a line has made room for them. */
export interface Held {
  el: HTMLElement;
  /** They end above this one, or begin to the right of it. */
  over?: Course;
  left?: Course;
  pad: number;
}
export interface Scene {
  shapes: Shape[];
  pics: Pic[];
  held: Held[];
}

/** How far each thing has come, 0 to 1, by its name. What is not named is there. */
export type Moves = Readonly<Record<string, number>>;

export interface SceneOf extends Placed {
  sheet: Sheet;
  stages: readonly StageHere[];
  boxes: Boxes;
  colours: GatheringColours;
  /** How heavy the one line is when it has gathered so many minutes. */
  weight: (minutes: number) => number;
  /** And lying under the words of the return. */
  lying: number;
  /** How wide a minute is, in a practice's own line. */
  minute: number;
  /** Where the dark ends. */
  nightEnd: number;
  /** Where the last stage lets go of the line: from here it is on its way to the button. Before any stage is written, the foot of what stands above. */
  ends: number;
}

const total = (list: readonly number[]): number =>
  list.reduce((a, b) => a + b, 0);
/** Each line of a fan waits on the one before it, and leaves it when its own turn comes, so no line ever crosses words. */
function inTurn(
  steep: readonly number[],
  first: number,
  turn: (n: number) => number
): number[] {
  const out: number[] = [];
  steep.forEach((v, n) => {
    out.push(n ? out[n - 1] + (v - steep[n - 1]) * turn(n) : first);
  });
  return out;
}
/** As much of a line as lies in the dark, left of the edge. */
function until(P: Course, edge: Course): Course {
  let i = 2;
  while (i < P.length - 2 && P[i] < (acrossAt(edge, P[i + 1]) ?? 1e9)) i += 2;
  return P.slice(0, Math.max(4, i));
}

export function makeScene(of: SceneOf): {
  now(moves: Moves): Scene;
  /** From here down it is dark; null in a portal that has no dark. */
  night: number | null;
} {
  const { sheet, stages, boxes, colours: T, weight: me, parts, overview } = of;
  const { W, phone } = sheet;
  const { X, U } = scaled(sheet);
  const life = (v: number) => U(phone ? v * 0.6 : v);
  let moves: Moves = {};
  const at = (key: string) => moves[key] ?? 1;

  /** A practice is as heavy as it is long, and never as heavy as you. t: along it. */
  const thick = (
    min: number,
    t: number,
    a = phone ? 0.95 : 1.1,
    b = phone ? 0.3 : 0.4
  ) =>
    clamp(min * of.minute, U(phone ? 1.5 : 2.4), U(phone ? 5 : 8.4)) *
    (a - b * t);
  const across = (top: number, bottom: number): Point[] => [
    [-5, top],
    [W + 5, top],
    [W + 5, bottom],
    [-5, bottom],
  ];

  /* ── One part of the page: drawn again only when something in it has moved ── */
  let now: Scene = { shapes: [], pics: [], held: [] };
  const kept = new Map<string, { say: string; drawn: Scene }>();
  function piece(key: string, needs: string[], draw: () => void): Scene {
    const say = needs.map((need) => at(need).toFixed(4)).join();
    const had = kept.get(key);
    if (had?.say === say) return had.drawn;
    now = { shapes: [], pics: [], held: [] };
    draw();
    kept.set(key, { say, drawn: now });
    return now;
  }
  const plane = (key: string, corners: readonly Point[], fill: string) => {
    now.shapes.push({ key, on: 'planes', d: area(corners), fill });
  };
  const line = (
    key: string,
    P: Course,
    wide: Along,
    seed: number,
    fill: string | Fade,
    side: Along = 0
  ) => {
    now.shapes.push({ key, on: 'held', d: ink(P, wide, seed, side), fill });
  };
  const pic = (
    { i, way }: Part,
    corners: Point[],
    [x, y, w, h]: readonly [number, number, number, number],
    angle?: number,
    over = false
  ) => {
    const down = way === 'fall' || way === 'shore';
    const src = stages[i]?.image ?? null;
    // On the way down there is ground even where there is no picture.
    if (!src && !down) return;
    const l = Math.max(0, x);
    now.pics.push({
      key: i < 0 ? 'fall' : `s${i}`,
      src,
      corners,
      lies: [l, y, Math.min(W, x + w) - l, h],
      angle,
      over,
      role: down ? 'down' : way === 'deep' ? 'deep' : 'cross',
    });
  };

  /* ── What each part has gathered before it ── */
  interface Here {
    top: number;
    /** Where the line is tied: above the practices that somebody has opened. */
    foot: number;
    high: number;
    minutes: readonly number[];
    more: number;
    had: number;
    /** What the line still weighs as it comes in: what was opened above has not reached it yet. */
    was: number;
    rows: { t: number; b: number }[];
    /** The names of its practices' moves. */
    fans: string[];
  }
  let gathered = 0;
  let before = 0;
  const here = new Map<Part, Here>();
  for (const it of parts) {
    const minutes = stages[it.i]?.minutes ?? [];
    const more = total(minutes);
    const high = it.h - it.rest;
    here.set(it, {
      top: it.y,
      foot: it.y + high,
      high,
      minutes,
      more,
      had: gathered,
      was: before,
      rows: it.tops.map((top, n) => ({
        t: it.y + top,
        b: it.y + top + it.heights[n],
      })),
      fans: minutes.map((_, n) => `f${it.i}.${n}`),
    });
    before = it.rest ? gathered + more : gathered;
    gathered += more;
  }
  /** What it weighs, and what it weighed, settle within a hand of the top. */
  const settling = ({ was, had, top }: Here, y: number) =>
    me(mix(was, had, ease((y - top) / U(130))));

  /* ── Before the portal, and the whole of it ── */
  function drawBefore({ t, h }: Box): void {
    const course: Point[] = phone
      ? [
          [424, 0.1],
          [405, 0.5],
          [350, 0.8],
          [214, 0.93],
          [90, 0.9],
          [-18, 0.77],
        ]
      : [
          [1500, -0.02],
          [1420, 0.24],
          [1290, 0.56],
          [1050, 0.8],
          [720, 0.89],
          [360, 0.84],
          [-40, 0.66],
        ];
    const P = drawn(
      through(course.map(([x, y]): Point => [X(x), t + h * y])),
      21,
      life(8)
    );
    const come = Math.max(0.02, ease(at('before')));
    line('before', part(P, 0, come), me(0), 22, T.you);
  }

  function drawWhole({ t: top }: Box): void {
    if (!overview) return;
    const e = at('whole');
    const { knots } = overview;
    const P = overview.line.map((v, i) => (i % 2 ? v + top : v));
    const shares = knots.map((knot) => shareAt(overview.line, knot));
    const minutes = stages.map((stage) => total(stage.minutes));
    const many = stages.length > MANY;
    // Each stage's lines come in the way the one line is going, and are tied to it. When there are many stages each has one, as heavy as all it holds.
    stages.forEach((stage, i) => {
      const [kx, y] = knots[i];
      const ky = y + top;
      const d = Math.min(2, i);
      const own = many ? [minutes[i] * 0.4] : stage.minutes;
      own.forEach((min, j) => {
        const nth = many ? 1 : j;
        const far = phone
          ? [84, 156, 176][d] - [24, 46, 58][d] * nth
          : [64, 250, 250][d] - [22, 72, 72][d] * nth;
        const from: Point =
          stage.role === 'return'
            ? [W + 16, ky - U(phone ? 130 - 46 * nth : 130 - 74 * nth)]
            : [-20, ky - U(Math.max(8, far))];
        const seed = 40 + i * 5 + j;
        const L = drawn(
          hang(from, [kx, ky], U(phone ? [2, 7, 12][d] : [4, 22, 18][d])),
          seed,
          life(5)
        );
        line(
          `w${i}.${j}`,
          part(L, 0, ease((e - shares[i] * 0.6) / 0.36)),
          thick(min, 0, phone ? 0.6 : 0.8, 0),
          seed,
          T.line
        );
      });
    });
    const go = Math.max(0.02, ease(e));
    line(
      'whole',
      part(P, 0, go),
      (t) =>
        me(
          total(
            minutes.map(
              (min, i) => min * ease((t * go - shares[i] + 0.05) / 0.14)
            )
          )
        ),
      60,
      {
        x1: X(phone ? 190 : 800),
        y1: 0,
        x2: X(phone ? 392 : 1400),
        y2: 0,
        stops: [
          [0, T.you],
          [1, T.line],
        ],
      }
    );
  }

  /* ── The stages, in the light ── */
  /** The line going on, beside what somebody has opened. */
  function drawRest(it: Part, { foot, had, more }: Here): void {
    const e = at(`y${it.i}`);
    const down = it.way === 'fall';
    const end = foot + it.rest;
    if (down) plane(`r${it.i}`, across(foot - 1, end + 1), T.night);
    if (e <= 0.004) return;
    line(
      `mr${it.i}`,
      part(
        drawn(hang([it.knot, foot], [it.knot, end], 0), 90 + it.i, life(4)),
        0,
        e
      ),
      (_, s) => me(mix(had, had + more, ease(s / U(130)))),
      91 + it.i,
      down ? T.warm : T.you
    );
  }

  function drawSide(it: PartOf<'side'>, g: Here): void {
    const { top, foot, had, minutes, rows, fans } = g;
    const { i, from: x, knot, first, turn: turned } = it;
    const right = x > W / 2;
    const ties = rows.map((row) => row.b + U(first ? 86 : 68));
    const come = fans.map((fan) => ease(at(fan)));
    const picture = top + it.picture;
    const edge = right ? -5 : W + 5;
    const turn = top + (turned ?? 0);
    const course = first
      ? join(
          bend(
            [W + 18, top - U(70)],
            [W - U(8), top + U(30)],
            [x, top + U(90)],
            [x, top + U(260)]
          ),
          hang([x, top + U(260)], [x, foot], 0)
        )
      : turned !== null
        ? join(
            hang([x, top], [x, turn], 0),
            bend(
              [x, turn],
              [x, turn + (foot - turn) * 0.62],
              [knot, foot - (foot - turn) * 0.62],
              [knot, foot]
            )
          )
        : hang([x, top], [x, foot], 0);
    const P = drawn(course, 70 + i, life(5));
    if (turned !== null) {
      const cut = part(P, Math.max(0, shareAt(P, [x, turn]) - 0.001), 1);
      pic(
        it,
        shape([edge, picture], [cut[0], picture], cut, [edge, foot]),
        [0, picture, W, foot - picture],
        right ? 0.24 : -0.24
      );
    } else {
      const inside = x + (right ? -1 : 1) * U(2);
      pic(
        it,
        [
          [edge, picture],
          [inside, picture],
          [inside, foot + U(3)],
          [edge, foot + U(3)],
        ],
        [0, picture, W, foot - picture + U(4)],
        right ? 0.2 : -0.2
      );
    }
    rows.forEach((row, n) => {
      const L = drawn(
        hang(
          [right ? -14 : W + 14, row.b + U(first ? 18 : 12)],
          [x, ties[n]],
          U(10)
        ),
        72 + n + i * 7,
        life(5)
      );
      line(
        `l${i}.${n}`,
        part(L, 0, Math.max(0.03, come[n] * 1.2)),
        (t) => thick(minutes[n], t),
        80 + n,
        T.line
      );
    });
    const crossed = ease(at(`x${i}`));
    const reach = clamp(crossed, 0.03);
    line(
      `me${i}`,
      part(P, 0, reach),
      (_, __, j) => {
        const y = P[j * 2 + 1];
        const tied = minutes.map(
          (min, n) => min * ease((y - ties[n] + U(16)) / U(70)) * come[n]
        );
        return Math.max(settling(g, y), me(had + total(tied)));
      },
      71 + i,
      T.you
    );
  }

  function drawCross(it: PartOf<'cross'>, g: Here): void {
    const { top, foot, minutes, fans } = g;
    const { i, fan, more } = it;
    const come = ease(at(`x${i}`));
    const K: Point = [it.knot, foot];
    const first = fan.steep[0] ?? 0.2;
    const from = (s: number): Point => [W + 20, foot - s * (W + 20 - K[0])];
    const steep = inTurn(
      fan.steep,
      mix(first + more - 0.02, first, ease(at(fans[0]))),
      (n) => ease(at(fans[n]))
    );
    const own = drawn(hang(from(first + more), K, U(it.sag)), 69, life(8));
    const on = drawn(hang(K, [-20, foot + U(128)], U(4)), 78, life(4));
    const px = X(760);
    const pt = top + it.words + U(6);
    const lies = heightAt(own, px) ?? foot;
    const slope = heightAt(own, X(700)) ?? foot;
    pic(
      it,
      shape([-5, pt], [px, pt], part(own, shareAt(own, [px, lies]), 1), on, [
        -5,
        foot + U(128),
      ]),
      [-10, pt, px + 10, foot + U(130) - pt],
      -Math.atan((foot - slope) / (X(700) - K[0]))
    );
    steep.forEach((s, n) => {
      const L = drawn(hang(from(s), K, U(it.sag)), 70 + n, life(6));
      line(
        `l${i}.${n}`,
        part(L, 0, come),
        (t) => thick(minutes[n], t),
        80 + n,
        T.line
      );
      if (n) now.held.push({ el: it.practices[n], over: L, pad: U(14) });
    });
    line(`me${i}`, part(own, 0, Math.max(0.02, come)), me(0), 71, T.you);
  }

  function drawHold(it: PartOf<'hold'>, g: Here): void {
    const { top, foot, high, minutes, rows, fans } = g;
    const { i, from: x, left } = it;
    const K: Point = [it.knot, foot];
    const out = left ? W + 20 : -20;
    const P = drawn(
      join(
        hang([x, top], [x, top + high * 0.62], 0),
        bend(
          [x, top + high * 0.62],
          [x, top + high * 0.84],
          [K[0], foot - high * 0.2],
          K
        )
      ),
      69 + i,
      life(8)
    );
    const pt = top + U(36);
    const pb = top + it.row - U(26);
    pic(
      it,
      across(pt, pb),
      [left ? X(860) : 0, pt, X(580), pb - pt],
      left ? -0.1 : 0.1,
      left
    );
    rows.forEach((_, n) => {
      const high = foot - U(40) * (minutes.length - 1 - n) - U(24);
      line(
        `l${i}.${n}`,
        part(
          drawn(hang([out, high], K, U(9)), 70 + n + i * 7, life(6)),
          0,
          Math.max(0.01, ease(at(fans[n])))
        ),
        (t) => thick(minutes[n], t),
        80 + n,
        T.line
      );
    });
    line(
      `me${i}`,
      part(P, 0, Math.max(0.02, ease(at(`x${i}`)))),
      (_, __, j) => settling(g, P[j * 2 + 1]),
      71 + i,
      T.you
    );
  }

  function drawSweep(it: PartOf<'sweep'>, g: Here): void {
    const { top, foot, minutes, fans } = g;
    const { i, fan, more, over } = it;
    const come = ease(at(`x${i}`));
    const turn = (P: Course) => (over ? flip(P, W) : P);
    const k = over ? W - it.knot : it.knot;
    const x = over ? W - it.from : it.from;
    const K: Point = [k, foot];
    const first = fan.steep[0] ?? 0.2;
    const steep = inTurn(
      fan.steep,
      mix(first + more - 0.02, first, ease(at(fans[0]))),
      (n) => ease(at(fans[n]))
    );
    const M = crossing([x, top], K, it.bent);
    const P = turn(drawn(M, 69 + i, life(8)));
    const pt = top + it.words + U(8);
    const from: Point = [acrossAt(M, pt + U(20)) ?? x, pt + U(20)];
    const cut = part(M, Math.min(0.9, shareAt(M, from)), 1);
    const px = cut[0];
    pic(
      it,
      shape(
        turn(Float64Array.of(-5, pt, px, pt)),
        turn(cut),
        turn(Float64Array.of(k, foot, -5, foot + U(20)))
      ),
      over
        ? [W - px, pt, px + 10, foot + U(22) - pt]
        : [-10, pt, px + 10, foot + U(22) - pt],
      (over ? 1 : -1) *
        Math.atan((foot - (heightAt(M, X(620)) ?? foot - 300)) / (X(620) - k)),
      over
    );
    steep.forEach((s, n) => {
      const L = turn(
        drawn(
          hang([W + 20, foot - s * (W + 20 - k)], K, U(it.sag)),
          70 + n + i * 7,
          life(6)
        )
      );
      line(
        `l${i}.${n}`,
        part(L, 0, come),
        (t) => thick(minutes[n], t),
        80 + n,
        T.line
      );
      if (n) now.held.push({ el: it.practices[n], over: L, pad: U(14) });
    });
    line(
      `me${i}`,
      part(P, 0, Math.max(0.02, come)),
      (_, __, j) => settling(g, P[j * 2 + 1]),
      71 + i,
      T.you
    );
  }

  /* ── From day into dark ── */
  /**
   * The dark keeps clear of the line, so it is always the line you see. Part
   * of the way down it reaches it, and there the line turns warm.
   * `share`: where, of the way from `top` to `bottom`.
   */
  function duskOf(
    edge: Course,
    top: number,
    bottom: number,
    share: number,
    had: number
  ) {
    const meets = mix(top, bottom, share);
    const gap = U(phone ? 10 : 24);
    return {
      apart(t: number): number {
        const y = edge[Math.round(t * (points(edge) - 1)) * 2 + 1];
        const own =
          y > meets
            ? 0.6 * ease((y - meets) / U(80))
            : ease((meets - y) / U(90));
        return (me(had) / 2) * own + gap * ease((meets - y) / U(150));
      },
      /** Where the ground changes, ink runs out to nothing and bone begins from nothing, so the edge keeps its shape. */
      fine: (y: number) => ease(Math.abs(y - meets) / U(70)),
      fill: {
        x1: 0,
        y1: top,
        x2: 0,
        y2: bottom,
        stops: [
          [0, T.you],
          [share - 0.002, T.you],
          [share + 0.002, T.warm],
          [1, T.warm],
        ],
      } satisfies Fade,
    };
  }

  function drawFall(it: PartOf<'fall'>, g: Here): void {
    const { top, foot, high, had, minutes, fans } = g;
    const { i, id, fan } = it;
    const F: Point = [it.from, top];
    const K: Point = [it.knot, foot];
    const e = ease(at(`t${id}`));
    const edge = drawn(
      falling(F, K, it.c1, it.c2, high, e, it.dip),
      101,
      life(9) * Math.max(0.3, e)
    );
    const dusk = duskOf(edge, top, foot, 0.5, had);
    const dark = beside(edge, dusk.apart);
    const on = drawn(hang(F, [-20, top + U(128)], U(4)), 78, life(4));
    const end: Point = [edge[edge.length - 2], foot + 2];
    if (i >= 0) {
      const pt = top + it.words + U(4);
      const cut = part(
        edge,
        shareAt(edge, [acrossAt(edge, pt) ?? F[0], pt]),
        1
      );
      pic(it, shape([W + 10, pt], [cut[0], pt], cut, end, [W + 10, foot + 2]), [
        X(270),
        pt,
        W - X(270) + 10,
        foot - pt + 2,
      ]);
    } else
      now.pics.push({
        key: 'fall',
        src: null,
        corners: shape([W + 10, top], edge, end, [W + 10, foot + 2]),
        lies: [X(200), top + high * 0.3, W - X(200) + 10, high * 0.7 + 2],
        role: 'down',
      });
    plane(
      `n${id}`,
      shape(dark, end, [-10, foot + 2], [-10, top + U(120)], backwards(on)),
      T.night
    );
    const steep = inTurn(fan.steep, fan.steep[0], (n) => ease(at(fans[n])));
    steep.forEach((s, n) => {
      const L = drawn(
        hang([-20, foot - s * (K[0] + 20)], K, U(it.sag)),
        110 + n,
        life(7)
      );
      line(
        `l${i}.${n}`,
        e > 0.98 ? L : until(L, dark),
        (t) => thick(minutes[n], t),
        120 + n,
        T.bone
      );
      if (n) now.held.push({ el: it.practices[n], over: L, pad: U(14) });
    });
    if (it.practices[0])
      now.held.push({ el: it.practices[0], left: dark, pad: U(16) });
    line(
      `me${id}`,
      edge,
      (_, __, n) => {
        const y = edge[n * 2 + 1];
        return dusk.fine(y) * Math.max(settling(g, y), me(had));
      },
      130,
      dusk.fill
    );
  }

  function drawShore(it: PartOf<'shore'>, g: Here): void {
    const { top, foot, had, minutes, rows, fans } = g;
    const { i, id } = it;
    const F: Point = [it.from, top];
    const e = ease(at(`t${id}`));
    const corner: Point = [X(362), top + it.turn];
    const bottom = rows[0] ? rows[0].t - U(20) : foot;
    let edge = drawn(
      join(
        hang(F, corner, 0),
        bend(
          corner,
          [mix(corner[0], X(356), e), corner[1] + U(210)],
          [mix(corner[0], X(34), e), bottom - U(300)],
          [mix(corner[0], it.knot, e), bottom]
        )
      ),
      101,
      life(8)
    );
    const endX = edge[edge.length - 2];
    const pt = top + it.words - U(6);
    const cut = part(edge, shareAt(edge, [corner[0], pt + U(4)]), 1);
    const corners = shape(
      [-10, pt],
      [cut[0], pt],
      cut,
      [endX, bottom + 2],
      [-10, bottom + 2]
    );
    const lies = [-X(6), pt, X(402), bottom - pt + 4] as const;
    if (i >= 0) pic(it, corners, lies);
    else now.pics.push({ key: 'fall', src: null, corners, lies, role: 'down' });

    const dusk = duskOf(edge, top, bottom, 0.56, had);
    const dark = beside(edge, (t) => -dusk.apart(t));
    plane(
      `n${id}`,
      shape(
        dark,
        [e > 0.98 ? it.knot : endX, foot + 3],
        [W + 10, foot + 3],
        [W + 10, top - U(64)]
      ),
      T.night
    );
    if (e > 0.6)
      plane(
        `n${id}.b`,
        [
          [-5, bottom],
          [it.knot + 1, bottom],
          [it.knot + 1, foot + 3],
          [-5, foot + 3],
        ],
        T.night
      );
    rows.forEach((row, n) => {
      const L = drawn(
        hang([W + 14, row.b + U(12)], [it.knot, row.b + U(68)], U(9)),
        110 + n,
        life(5)
      );
      line(
        `l${i}.${n}`,
        part(L, 0, Math.max(0.03, ease(at(fans[n])) * 1.2)),
        (t) => thick(minutes[n], t),
        120 + n,
        T.bone
      );
    });
    edge = join(
      edge,
      hang([endX, bottom], [e > 0.98 ? it.knot : endX, foot], 0)
    );
    const down = edge;
    line(
      `me${id}`,
      down,
      (_, __, n) => {
        const y = down[n * 2 + 1];
        const tied = minutes.map(
          (min, j) =>
            min *
            ease((y - rows[j].b - U(68) + U(54)) / U(68)) *
            ease(at(fans[j]))
        );
        return dusk.fine(y) * Math.max(settling(g, y), me(had + total(tied)));
      },
      130,
      dusk.fill
    );
  }

  /* ── The lowest part ── */
  function drawDeep(it: PartOf<'deep'>, g: Here): void {
    const { top, foot, had, was, minutes, rows } = g;
    const { i, knot: x } = it;
    const { low } = boxes;
    const F = low ? low.b : foot;
    plane('night', across(top - 1, of.nightEnd), T.night);
    if (i >= 0) {
      const pt = top + it.picture;
      const pb = foot + U(phone ? 20 : 40);
      pic(
        it,
        across(pt, pb),
        phone ? [X(40), pt, W - X(40), pb - pt] : [-10, pt, X(560), pb - pt]
      );
    }
    // Alone, it hangs plumb. Then it meets the ground and is laid along it, in one long curve, as anything heavy is.
    const R = Math.min(U(phone ? 250 : 430), (F - foot) * 0.72);
    const P = drawn(
      join(
        hang([x, top - 2], [x, F - R], 0),
        bend(
          [x, F - R],
          [x, F - R * 0.2],
          [mix(x, W, 0.2), F + U(1)],
          [W + U(30), F - U(phone ? 2 : 10)]
        )
      ),
      240,
      life(4)
    );
    const plumb = shareAt(P, [x, F - R]);
    const fallen =
      (mix(foot, F - R, at('low')) - top) / Math.max(1, F - R - top);
    const laid = at('lay') > 0 ? mix(plumb, 1, ease(at('lay'))) : 0;
    const tip = Math.max(plumb * clamp(fallen), laid);

    const sides = minutes.map((_, n) => ease(at(`p${i}.${n}`)));
    /** How long a practice lies apart before it is part of the line. */
    const lay = U(phone ? 170 : 250);
    const extra = (y: number) =>
      total(
        minutes.map(
          (min, n) =>
            min * ease((y - rows[n].t - lay * 0.5) / (lay * 0.45)) * sides[n]
        )
      );
    const way = phone ? -1 : 1;
    line(
      'medeep',
      part(P, 0, low ? Math.max(0.02, tip) : plumb),
      (_, __, n) => {
        const y = P[n * 2 + 1];
        const own = phone ? had : mix(was, had, ease((y - top) / U(130)));
        return me(own + extra(y));
      },
      241,
      T.warm,
      (_, __, n) => (way * (me(had + extra(P[n * 2 + 1])) - me(had))) / 2
    );
    // Each practice is one more strand, laid along the line where its words begin.
    let sum = had;
    rows.forEach((row, n) => {
      const own = sum;
      sum += minutes[n];
      if (sides[n] < 0.01) return;
      const wide = me(minutes[n]) - me(0);
      const off = me(own) - me(had) / 2 + wide / 2;
      line(
        `l${i}.${n}`,
        part(
          drawn(hang([x, row.t], [x, row.t + lay], 0), 300 + n, life(2)),
          0,
          sides[n]
        ),
        (t) => wide * Math.min(1, 0.12 + t * 3) * (1 - ease((t - 0.72) / 0.28)),
        310 + n,
        T.bone,
        (t) => way * (off + U(phone ? 4 : 6) * (1 - ease(t * 1.05)))
      );
    });
    if (low)
      line(
        'floor',
        drawn(
          through([
            [-20, F + U(4)],
            [W * 0.3, F - U(3)],
            [W * 0.62, F + U(4)],
            [W + 20, F + U(2)],
          ]),
          230,
          life(4)
        ),
        U(phone ? 2.4 : 3.4),
        231,
        T.bone
      );
  }

  /** It bends in from the edge, beside the guide's words. */
  function drawBeside({ had, more, foot }: Here): void {
    const F = boxes.low ? boxes.low.b : foot;
    const x = W + U(phone ? 26 : 56);
    const P = drawn(hang([x, F + U(40)], [x, of.nightEnd + 4], 0), 244, 0);
    const n = points(P);
    for (let q = 0; q < n; q++)
      P[q * 2] -=
        U(phone ? 32 : 82) * Math.sin(Math.PI * clamp(q / (n - 1))) ** 0.8;
    line(
      'beside',
      part(P, 0, Math.max(0.02, at('edge'))),
      me(had + more),
      245,
      T.warm
    );
  }

  /**
   * The end. It comes in from where it left, goes down beside you, turns in,
   * level, at rest, and it is the button. When there is nothing to press, it
   * lies under the words. Before any stage is written it comes from outside
   * too, as light as it set out.
   */
  function drawEnd(price: Box, last: Part | undefined): void {
    const { go } = boxes;
    const back = last?.way === 'return';
    const top = of.ends;
    const level = go ? go.t + go.h / 2 : price.b - U(phone ? 40 : 70);
    const high = go?.h ?? of.lying;
    const heavy = back ? of.lying : me(gathered);
    // On a phone there is room for its right side only.
    const x = phone ? U(11) - heavy / 2 : U(36);
    /** Where it hangs from; null: it comes in over the edge. */
    const knot = last && !back ? last.knot : null;
    const from = knot ?? -of.lying * 0.6;
    const turn = level - U(phone ? 66 : 130);
    const stop = go ? go.l + go.h * 0.5 : W + 20;
    const inside = Math.max(
      x + U(20),
      Math.min(stop - U(20), x + U(phone ? 60 : 190))
    );
    const enter =
      knot === null
        ? Math.min((turn - top) * 0.5, U(phone ? 260 : 420))
        : Math.min(turn - top - 8, U(phone ? 200 : 170));
    const P = drawn(
      join(
        bend(
          [from, top - 4],
          knot === null
            ? [mix(from, x, 0.7), top + enter * 0.2]
            : [from, top + enter * 0.5],
          [x, top + enter * 0.5],
          [x, top + enter]
        ),
        hang([x, top + enter], [x, turn], 0),
        bend(
          [x, turn],
          [x, level],
          [x + U(phone ? 10 : 40), level],
          [inside, level]
        ),
        hang([inside, level], [stop, level], 0)
      ),
      505,
      life(3)
    );
    const turns = shareAt(P, [x, turn]);
    // However the hand strays, it is level where it becomes the button.
    for (let q = 2; q < P.length; q += 2)
      if (P[q] > inside - U(30) && P[q + 1] > turn)
        P[q + 1] = mix(
          P[q + 1],
          level,
          ease((P[q] - inside + U(30)) / U(phone ? 40 : 120))
        );
    const pressed = at('press') > 0 ? mix(turns, 1, ease(at('press'))) : 0;
    const tip = Math.max(turns * at('tail'), pressed);
    const far = Math.max(1, level - top);
    const near = 1 - Math.min(0.5, U(phone ? 300 : 460) / far);
    const end = points(P) - 1;
    line(
      'along',
      part(P, 0, Math.max(0.01, tip)),
      (_, __, j) =>
        mix(
          heavy,
          high,
          ease((j / end - turns) / Math.max(0.02, (1 - turns) * 0.8))
        ),
      506,
      {
        x1: 0,
        y1: top,
        x2: 0,
        y2: level,
        stops: [
          [0, back ? T.line : T.you],
          ...(back ? [] : [[near * 0.7, T.line] as [number, string]]),
          [near, T.line],
          [Math.max(near, 1 - U(40) / far), T.button],
        ],
      }
    );
  }

  /** One part's pieces, in the order they lie on each other. */
  function partOf(it: Part, g: Here): Scene[] {
    const { i, id } = it;
    const own: Scene[] = [];
    if (it.rest) own.push(piece(`r${i}`, [`y${i}`], () => drawRest(it, g)));
    const lit = [`x${i}`, ...g.fans];
    const dusk = [`t${id}`, ...g.fans];
    switch (it.way) {
      case 'side':
        own.push(piece(`c${i}`, lit, () => drawSide(it, g)));
        break;
      case 'cross':
        own.push(piece(`c${i}`, lit, () => drawCross(it, g)));
        break;
      case 'hold':
        own.push(piece(`c${i}`, lit, () => drawHold(it, g)));
        break;
      case 'sweep':
        own.push(piece(`c${i}`, lit, () => drawSweep(it, g)));
        break;
      case 'fall':
        own.push(piece(`d${id}`, dusk, () => drawFall(it, g)));
        break;
      case 'shore':
        own.push(piece(`d${id}`, dusk, () => drawShore(it, g)));
        break;
      case 'deep': {
        const needs = g.minutes.map((_, n) => `p${i}.${n}`);
        own.push(
          piece('deep', [...needs, 'low', 'lay'], () => drawDeep(it, g))
        );
        if (boxes.guide)
          own.push(piece('beside', ['edge'], () => drawBeside(g)));
        break;
      }
    }
    return own;
  }

  const dusk = parts.find((it) => it.way === 'fall' || it.way === 'shore');
  const deepest = parts.find((it) => it.way === 'deep');
  const nightFrom = (): number | null => {
    if (dusk?.way === 'shore') return dusk.y + dusk.turn + U(330);
    if (dusk) return dusk.y + (dusk.h - dusk.rest) * 0.5;
    return deepest?.y ?? null;
  };
  return {
    night: nightFrom(),
    now(next) {
      moves = next;
      const { before, whole, price } = boxes;
      const last = parts[parts.length - 1];
      const every = [
        ...(before
          ? [piece('before', ['before'], () => drawBefore(before))]
          : []),
        ...(whole ? [piece('whole', ['whole'], () => drawWhole(whole))] : []),
        ...[...here].flatMap(([it, g]) => partOf(it, g)),
        ...(price
          ? [piece('along', ['tail', 'press'], () => drawEnd(price, last))]
          : []),
      ];
      return {
        shapes: every.flatMap((one) => one.shapes),
        pics: every.flatMap((one) => one.pics),
        held: every.flatMap((one) => one.held),
      };
    },
  };
}
