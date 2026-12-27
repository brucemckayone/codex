/**
 * Stands the words of every part where its lines will be clear of them, and
 * says what those lines are held by. `scene.ts` then draws them.
 *
 * Every curve has one cause, weight. A line on its own hangs slack. The more
 * it carries, the straighter it falls. When a stage's words need more room,
 * the page grows; no line is ever drawn over a word.
 *
 * Distances are in the drawing's own numbers: a page 1440 wide, or 390 on a
 * phone.
 */
import type { DocStage } from '$lib/portals/sales/document';
import {
  acrossAt,
  bend,
  type Course,
  clamp,
  drawn,
  heightAt,
  mix,
  type Point,
  points,
  shareAt,
  through,
} from './lines';
import type { Told } from './words';

/** The page's own measures. */
export interface Sheet {
  /** How wide the page is and how tall the window. */
  W: number;
  H: number;
  phone: boolean;
  /** One unit of the drawing, in pixels. */
  u: number;
}
export type StageHere = Pick<DocStage, 'depth' | 'image'> & Told;

/** Across the page, and any other length, from the drawing's numbers to pixels. */
export const scaled = ({ W, phone, u }: Sheet) => ({
  X: (v: number) => (v * W) / (phone ? 390 : 1440),
  U: (v: number) => v * u,
});

/** Lines that run from the page's edge to one knot, and a block that stands on each. Heights are from the knot. */
export interface Fan {
  /** How steep each is. */
  steep: number[];
  /** Where the top of each block is. */
  tops: number[];
}

interface Any {
  /** The stage's number, from 0; -1 for ground with no words of its own. */
  i: number;
  /** What its moves are kept under. */
  id: string;
  el: HTMLElement;
  practices: HTMLElement[];
  /** Where it begins on the page: known once everything is placed. */
  y: number;
  h: number;
  /** How much of `h` holds the practices that somebody has opened. */
  rest: number;
  /** Where each practice stands, from its top. */
  tops: number[];
  /** How tall each is, as it stands. */
  heights: number[];
  /** Where its own words end. */
  words: number;
  /** Where the line comes in, and where it is tied. */
  from: number;
  knot: number;
}
/** What the lines do there. */
export type Way =
  /** The first stage: everything comes in from the right and is tied low on the left. */
  | { way: 'cross'; fan: Fan; sag: number; more: number }
  /** From one side to the other. `over`: worked out as if it ended on the left, and turned over. */
  | {
      way: 'sweep';
      fan: Fan;
      sag: number;
      more: number;
      over: boolean;
      bent: number;
    }
  /** It stays where it is, and the practices stand in a row. */
  | { way: 'hold'; row: number; left: boolean }
  /** On a phone it keeps to one side; `turn` is where it crosses to the other. */
  | { way: 'side'; first: boolean; picture: number; turn: number | null }
  /** From day into dark. */
  | { way: 'fall'; fan: Fan; sag: number; c1: number; c2: number; dip: number }
  | { way: 'shore'; turn: number }
  | { way: 'deep'; picture: number }
  | { way: 'return' };
export type Part = Any & Way;
export type PartOf<W extends Way['way']> = Any & Extract<Way, { way: W }>;

/** The whole portal as one line, and where each stage is tied to it. */
export interface Overview {
  line: Course;
  knots: Point[];
  h: number;
}

const one = (root: Element, query: string): HTMLElement | null =>
  root.querySelector<HTMLElement>(query);
const all = (root: Element, query: string): HTMLElement[] => [
  ...root.querySelectorAll<HTMLElement>(query),
];
const px = (v: number): string => `${Math.round(v * 10) / 10}px`;
function put(el: HTMLElement | null, top: number, left?: number): void {
  if (!el) return;
  el.style.top = px(top);
  if (left !== undefined) el.style.left = px(left);
}
const tall = (el: HTMLElement | null): number => el?.offsetHeight ?? 0;

/** `lo` and `hi`: how near and how far a block's sides are from the knot. */
function fanOf(
  heights: readonly number[],
  o: {
    lo: number;
    hi: number;
    reach: number;
    gap: number;
    last: number;
    sag: number;
    more?: number;
  }
): Fan {
  const { lo, hi, reach, gap, sag, more = 0 } = o;
  const steep: number[] = [];
  const tops: number[] = [];
  const dip = (d: number) => 4 * sag * (d / reach) * (1 - d / reach);
  let s = o.last;
  for (let k = heights.length - 1; k >= 0; k--) {
    steep[k] = s;
    const over = k ? s : s + more;
    tops[k] =
      Math.min(...[lo, hi].map((d) => dip(d) - over * d)) - gap - heights[k];
    s = Math.max(
      ...[lo, (lo + hi) / 2, hi].map((d) => (gap + dip(d) - tops[k]) / d)
    );
  }
  return { steep, tops };
}

/** The great edge where the day ends. It falls straight at first, then it is drawn in under the weight. e: 0 to 1. */
export const falling = (
  from: Point,
  knot: Point,
  c1: number,
  c2: number,
  h: number,
  e: number,
  dip: number
): Course =>
  bend(
    from,
    [mix(from[0], c1, e), from[1] + h * mix(0.33, 0.14, e)],
    [mix(from[0], c2, e), from[1] + h * mix(0.66, dip, e)],
    [mix(from[0], knot[0], e), knot[1]]
  );
/**
 * How the day's edge falls beside a stage's words, and how tall the stage has
 * to be for it: clear of the words above it, and with room for the practices
 * below it.
 */
export function fallOf(
  sheet: Sheet,
  of: { from: number; left: number; words: number; heights: readonly number[] }
) {
  const { X, U } = scaled(sheet);
  const { from, words, heights } = of;
  const knot = X(1010);
  const sag = 40;
  const fan = fanOf(heights, {
    lo: knot - X(414),
    hi: knot - X(88),
    reach: knot + 20,
    gap: U(38),
    last: 0.02,
    sag: U(sag),
  });
  const left = of.left - U(46);
  const some = fan.tops.length > 0;
  let c1 = X(410);
  let c2 = X(978);
  let dip = 0.37;
  let h = some ? Math.max(words + U(740), U(400) - fan.tops[0]) : U(780);
  const edge = () => falling([from, 0], [knot, h], c1, c2, h, 1, dip);
  // With no words beside it there is nothing to run clear of.
  const clear = () => !words || (acrossAt(edge(), words) ?? 0) < left;
  // Bent first, and only then taller. Asked again after every new height: at a lower one it falls less steeply, and ran through the last line once.
  for (let n = 0; n < 60; n++) {
    // Out less far at first, then lower, and then it turns later.
    while (!clear() && (c1 > from || dip < 0.62 || c2 > X(640)))
      if (c1 > from) c1 -= X(12);
      else if (dip < 0.62) dip += 0.02;
      else c2 -= X(12);
    const need = some
      ? Math.max(
          words + U(680),
          (heightAt(edge(), X(446)) ?? U(400)) + U(26) - fan.tops[0]
        )
      : U(780);
    if (!clear()) h = Math.max(h, need) + U(20);
    else if (h < need || (n < 6 && h > need + 1)) h = need;
    else break;
  }
  return { fan, sag, c1, c2, dip, h, knot, tops: fan.tops.map((t) => t + h) };
}
/** From one side of the page to the other: down at first, then across. Deeper in it falls further before it turns. */
export const crossing = (from: Point, knot: Point, deep: number): Course =>
  bend(
    from,
    [from[0], mix(from[1], knot[1], mix(0.3, 0.5, deep))],
    [
      mix(knot[0], from[0], mix(0.5, 0.42, deep)),
      mix(from[1], knot[1], mix(0.56, 0.7, deep)),
    ],
    knot
  );
/** How deep a stage is, for the shape of its line: 0 near the surface, 1 at the bottom. */
const deepness = (depth: number): number => clamp((depth - 0.3) / 0.7);

/** What a function says at seven places from a to b. */
const along = <T>(f: (v: number) => T, a: number, b: number): T[] =>
  Array.from({ length: 7 }, (_, i) => f(mix(a, b, i / 6)));

/* ── The overview ── */
const ROUND: Record<'wide' | 'phone' | 'crowded', readonly Point[]> = {
  wide: [
    [-40, 56],
    [150, 150],
    [310, 300],
    [470, 470],
    [640, 640],
    [790, 716],
    [930, 690],
    [1050, 560],
    [1150, 384],
    [1290, 232],
    [1480, 140],
  ],
  phone: [
    [-16, 6],
    [16, 140],
    [40, 290],
    [66, 430],
    [112, 545],
    [184, 590],
    [258, 566],
    [322, 486],
    [362, 366],
    [386, 210],
    [404, 50],
  ],
  crowded: [
    [-16, 6],
    [6, 140],
    [20, 300],
    [36, 460],
    [66, 580],
    [126, 664],
    [206, 684],
    [290, 654],
    [346, 560],
    [372, 420],
    [388, 240],
    [404, 60],
  ],
};
/** Past this many stages the overview is set close. */
export const MANY = 5;

/**
 * The whole portal as one line: in from the edge, down, and up again. The
 * names stand down the inside of it in their true order, and the last stands
 * under the climb. As tall as its words need, and never less than a screen.
 */
function overview(
  sheet: Sheet,
  stages: readonly StageHere[],
  nav: HTMLElement
): Overview {
  const { W, H, phone, u } = sheet;
  const { X, U } = scaled(sheet);
  const bands = all(nav, '.band');
  for (const band of bands) band.style.left = '0';
  const sizes = bands.map((b) => [b.offsetWidth, b.offsetHeight] as const);

  const many = stages.length > MANY;
  const crowded = phone && many;
  const course = ROUND[crowded ? 'crowded' : phone ? 'phone' : 'wide'];
  const lowest: Point = crowded ? [206, 684] : phone ? [184, 590] : [790, 716];
  const [nearest, furthest] = [phone ? 140 : 150, lowest[1]];
  const full = phone ? 844 : 900;
  const down = stages.filter((stage) => stage.role !== 'return');
  const pad = U(phone ? 13 : 76);
  const gap = U(phone ? (down.length > 5 ? 9 : 16) : down.length > 5 ? 10 : 24);
  const first = U(phone ? 34 : 80);

  interface Tried extends Overview {
    stand: Point[];
    fits: boolean;
  }
  /** The page this tall, the names spread down this much of the line. */
  const attempt = (h: number, spread: number): Tried => {
    const Y = (v: number) => (v * h) / full;
    const line = drawn(
      through(course.map(([x, y]): Point => [X(x), Y(y)])),
      31,
      (phone ? 4 : 8) * u
    );
    const half =
      Math.round(shareAt(line, [X(lowest[0]), Y(lowest[1])]) * points(line)) *
      2;
    const going = line.slice(0, half + 2);
    const coming = line.slice(half);
    const knots: Point[] = [];
    const stand: Point[] = [];
    let fits = true;
    let under = 0;
    let last = 0;
    stages.forEach((stage, i) => {
      const [w, high] = sizes[i];
      const j = down.indexOf(stage);
      if (j < 0) {
        let y = Math.max(
          Y(phone ? (many ? 700 : 622) : 556),
          last + U(phone ? 60 : 84)
        );
        let x = phone ? W - U(20) - w : 0;
        if (phone)
          y = Math.max(
            y,
            Math.max(...along((v) => heightAt(line, v) ?? 0, x, x + w)) + U(26)
          );
        else
          for (let n = 0; n < 40; n++) {
            x = Math.max(
              Math.min(X(1118), W - w - U(20)),
              ...along((v) => acrossAt(coming, v) ?? 0, y, y + high).map(
                (v) => v + U(56)
              )
            );
            if (x + w < W - U(18)) break;
            y += U(16);
          }
        if (y + high > h - U(phone ? 78 : 84)) fits = false;
        knots[i] = crowded
          ? [X(378), Y(366)]
          : phone
            ? [X(362), Y(366)]
            : [X(1150), Y(384)];
        stand[i] = [Math.min(x, W - w - U(12)), y];
        return;
      }
      const q = down.length > 1 ? j / (down.length - 1) : 0.4;
      const y = Math.max(
        mix(first, Y(phone ? 342 : 452) * spread, q),
        j ? under + gap : 0
      );
      const left = along(
        (v) => acrossAt(going, v) ?? (v < line[1] ? 0 : null),
        y,
        y + high
      );
      const x = Math.max(U(20), Math.max(...left.map((v) => v ?? 0)) + pad);
      const right = Math.min(
        ...along((v) => acrossAt(coming, v) ?? W, y, y + high)
      );
      const above = along((v) => heightAt(line, v) ?? h, x, x + w);
      if (
        left.includes(null) ||
        x + w > right - U(phone ? 12 : 40) ||
        above.some((v) => v < y + high + U(phone ? 12 : 24))
      )
        fits = false;
      under = y + high;
      last = y;
      const ky = Y(mix(nearest, furthest, deepness(stage.depth)));
      knots[i] = [acrossAt(going, ky) ?? X(phone ? 184 : 790), ky];
      stand[i] = [x, y];
    });
    return { line, knots, stand, h, fits };
  };

  let best: Tried | null = null;
  // Taller only when the names cannot stand higher up, where the line leaves more room.
  for (let n = 0; n < 40 && !best?.fits; n++) {
    const h = Math.max(H, U(phone ? 800 : 900)) + n * U(30);
    for (const spread of [1, 0.9, 0.8, 0.7, 0.6, 0.5, 0.4]) {
      const tried = attempt(h, spread);
      if (tried.fits || !best) best = tried;
      if (tried.fits) break;
    }
  }
  const { line, knots, stand, h } = best ?? attempt(H, 1);
  nav.style.height = px(h);
  bands.forEach((band, i) => {
    put(band, stand[i][1], stand[i][0]);
  });
  return { line, knots, h };
}

/* ── Every part the lines go through ── */
export interface Placed {
  parts: Part[];
  overview: Overview | null;
}

/** Stands every part's words. In order; one with no words of its own is only the line and the ground. */
export function place(
  sheet: Sheet,
  stages: readonly StageHere[],
  root: HTMLElement
): Placed {
  const { W, H, phone } = sheet;
  const { X, U } = scaled(sheet);
  const near = X(phone ? 26 : 40);
  const far = X(phone ? 362 : 1400);
  /** Where the line is tied before it goes down into the dark. */
  const knot = X(204);
  const parts: Part[] = [];
  /** Where the line is, as it leaves the part before. */
  let from = phone ? far : knot;

  const nav = one(root, '.whole');
  const whole = nav && overview(sheet, stages, nav);
  const low = one(root, '.low');
  const fall = one(root, '.fall');

  /** A part's own words, and its practices one under another. */
  const begin = (el: HTMLElement, i: number) => {
    const head = one(el, '.head');
    const say = one(el, '.say');
    const practices = all(el, '.prs > .pr');
    const it = {
      el,
      i,
      id: i < 0 ? 'fall' : String(i),
      practices,
      heights: practices.map(tall),
      left: head?.offsetLeft ?? 0,
      right: head ? head.offsetLeft + head.offsetWidth : 0,
      /** Where the name and what is done there end, and where all its words do. */
      head: 0,
      words: 0,
      stand(top: number, gap: number) {
        put(head, top);
        it.head = top + tall(head);
        put(say, it.head + gap);
        it.words = it.head + (tall(say) ? gap + tall(say) : 0);
      },
      /** Says where each is, and where the last one ends. */
      list(top: number, gap: number) {
        const tops: number[] = [];
        let end = top;
        for (const height of it.heights) {
          tops.push(top);
          end = top + height;
          top = end + gap;
        }
        return { tops, end };
      },
    };
    return it;
  };
  type Begun = ReturnType<typeof begin>;
  type Stood = Way & {
    h: number;
    tops: number[];
    from: number;
    knot: number;
  };

  /** From day into dark, along one edge. */
  const dark = (it: Begun): Stood => {
    if (phone) {
      const turn = it.words + U(10);
      const { tops, end } = it.list(turn + U(400), U(84));
      const h = tops.length ? end + U(84) : U(500);
      return { way: 'shore', turn, h, tops, from, knot: near };
    }
    const { tops, ...fall } = fallOf(sheet, {
      from,
      left: it.left,
      words: it.words,
      heights: it.heights,
    });
    return { way: 'fall', ...fall, tops, from };
  };

  const deep = (it: Begun, stage: StageHere): Stood => {
    it.stand(U(phone ? 52 : 96), U(phone ? 14 : 30));
    const { tops, end } = it.list(
      it.words + U(phone ? 36 : 56),
      U(phone ? 34 : 40)
    );
    const picture = phone ? end - U(10) : it.words + U(6);
    const h = phone
      ? stage.image
        ? picture + U(220)
        : end + U(40)
      : end + U(110);
    return {
      way: 'deep',
      picture,
      h,
      tops,
      from,
      knot: phone ? near : X(1010),
    };
  };

  /** On a phone the line keeps to one side. When the stage is done it crosses to the other, under the picture. */
  const beside = (it: Begun, stage: StageHere): Stood => {
    const first = stage.role === 'cross';
    const right = first || stage.step?.was === 'L';
    it.stand(U(52), U(16));
    const { tops, end } = it.list(it.words + U(34), U(first ? 100 : 84));
    const picture = end + U(70);
    const side = right ? far : near;
    if (stage.step?.form === 'sweep') {
      const turn = end + U(96);
      const h = turn + U(stage.image ? 330 : 190);
      const to = right ? near : far;
      return {
        way: 'side',
        first,
        picture,
        turn,
        h,
        tops,
        from: side,
        knot: to,
      };
    }
    const h = stage.image ? picture + U(290) : end + U(96);
    return {
      way: 'side',
      first,
      picture,
      turn: null,
      h,
      tops,
      from: side,
      knot: side,
    };
  };

  const cross = (it: Begun, stage: StageHere, k: number): Stood => {
    const sag = 48;
    const more = 0.07;
    it.stand(U(96), U(30));
    const fan = fanOf(it.heights, {
      lo: X(1026) - k,
      hi: X(1352) - k,
      reach: W + 20 - k,
      gap: U(38),
      last: -0.05,
      sag: U(sag),
      more,
    });
    const steepest = (fan.steep[0] ?? 0.2) + more;
    const h = Math.max(
      U(104) - (fan.tops[0] ?? 0),
      it.head + U(70) + steepest * (it.right - k),
      it.words + U(stage.image ? 330 : 190)
    );
    const tops = fan.tops.map((t) => t + h);
    return { way: 'cross', fan, sag, more, h, tops, from, knot: k };
  };

  /** A rest. The practices stand in a row, over lines that lie almost level. */
  const hold = (it: Begun, stage: StageHere, end: number): Stood => {
    const left = stage.step?.side === 'L';
    const n = it.practices.length;
    it.stand(U(112), U(26));
    const row = Math.max(it.words + U(64), stage.image ? U(430) : 0);
    const w = X(n > 3 ? 290 : 326);
    const gap = n > 3 ? X((1264 - n * 290) / (n - 1)) : X(60);
    const x0 =
      left || n > 3 ? X(88) : X(1352) - n * w - Math.max(0, n - 1) * gap;
    it.practices.forEach((practice, k) => {
      practice.style.width = px(w);
      practice.style.left = px(x0 + k * (w + gap));
    });
    // They are as tall as this width makes them, not as they were.
    const bottom = row + Math.max(0, ...it.practices.map(tall));
    const h = bottom + U(70 + 40 * n);
    const tops = it.practices.map(() => row);
    return { way: 'hold', row, left, h, tops, from, knot: left ? end : far };
  };

  /** From side to side. Worked out as if it always ended at the left, then turned over. */
  const sweep = (it: Begun, stage: StageHere, end: number): Stood => {
    const d = deepness(stage.depth);
    const over = stage.step?.side === 'R';
    const k = over ? W - far : end;
    const start = over ? W - from : from;
    const column = X(1026);
    const headTo = over ? W - it.left : it.right;
    const sayTo = over ? W - it.left : it.left + X(480);
    const sag = mix(44, 12, d);
    const more = 0.07;
    it.stand(U(118), U(28));
    const fan = fanOf(it.heights, {
      lo: column - k,
      hi: X(1352) - k,
      reach: W + 20 - k,
      gap: U(36),
      last: -0.05,
      sag: U(sag),
      more,
    });
    let h = Math.max(U(620), it.words + U(stage.image ? 280 : 120));
    /** The line is under the words, and above the first practice. */
    const clear = (bent: number) => {
      const line = crossing([start, 0], [k, h], bent);
      return (
        (heightAt(line, headTo) ?? 0) > it.head + U(56) &&
        (heightAt(line, sayTo) ?? 0) > it.words + U(46) &&
        h + (fan.tops[0] ?? 0) > (heightAt(line, column) ?? h) + U(50)
      );
    };
    // As steep as the stage is deep, and turning sooner only when its words need the room.
    let bent: number | undefined;
    for (let n = 0; n < 160 && bent === undefined; n++) {
      bent = [0, 0.4, 0.8, 1.2].map((less) => d - less).find(clear);
      if (bent === undefined) h += U(14);
    }
    const tops = fan.tops.map((t) => t + h);
    const to = over ? far : end;
    return {
      way: 'sweep',
      fan,
      sag,
      more,
      over,
      bent: bent ?? d,
      h,
      tops,
      from,
      knot: to,
    };
  };

  /** The rest of a stage's practices, when they are open: in columns under the knot, with the line going down beside them. Says how tall they are. */
  const under = (it: Begun, stood: Stood): number => {
    const list = one(it.el, '.more[open] > ol');
    const item = list?.closest('li');
    if (phone || !list || !item || stood.way === 'deep') return 0;
    const middle = stood.way === 'fall';
    const right = stood.knot > W * 0.8;
    const x0 = right || middle ? X(88) : Math.max(X(88), stood.knot + X(70));
    const x1 = middle ? stood.knot - X(70) : right ? X(1352) - X(26) : X(1352);
    const gap = U(stood.way === 'hold' ? 48 : middle ? 92 : 134);
    const top = stood.tops[it.practices.indexOf(item)] ?? 0;
    list.style.width = px(x1 - x0);
    list.style.gridTemplateColumns = `repeat(${middle ? 2 : 3}, minmax(0, 1fr))`;
    put(list, stood.h + gap - top, x0 - item.offsetLeft);
    return tall(list) + gap + U(30);
  };

  const add = (it: Begun, { h, ...stood }: Stood, rest = 0): void => {
    parts.push({
      i: it.i,
      id: it.id,
      el: it.el,
      practices: it.practices,
      heights: it.practices.map(tall),
      words: it.words,
      y: 0,
      rest,
      ...stood,
      h: h + rest,
    });
    from = stood.knot;
    stood.tops.forEach((top, k) => {
      put(it.practices[k], top);
    });
  };
  const passage = (el: HTMLElement): void => {
    const it = begin(el, -1);
    const stood = dark(it);
    add(it, stood);
    el.style.height = px(stood.h);
  };

  stages.forEach((stage, i) => {
    const el = one(root, `#stage-${i + 1}`);
    if (!el) return;
    if (stage.role === 'deep' && fall) passage(fall);
    const it = begin(el, i);
    if (stage.role === 'return') {
      add(it, {
        way: 'return',
        h: el.offsetHeight,
        tops: [],
        from,
        knot: from,
      });
      return;
    }
    const next = stages[i + 1]?.role;
    const ends = !next || next === 'down' || next === 'deep';
    const end = ends || stages.length === 2 ? knot : near;
    let stood: Stood;
    if (stage.role === 'down') {
      it.stand(U(phone ? 52 : 110), U(phone ? 16 : 30));
      stood = dark(it);
    } else if (stage.role === 'deep') stood = deep(it, stage);
    else if (phone) stood = beside(it, stage);
    else if (stage.role === 'cross') stood = cross(it, stage, end);
    else if (stage.step?.form === 'hold') stood = hold(it, stage, end);
    else stood = sweep(it, stage, end);
    add(it, stood, under(it, stood));
    el.style.height = px(parts[parts.length - 1].h);
  });

  if (low) {
    const words = one(low, '.gloss');
    if (!parts.some((part) => part.way === 'deep') && fall) {
      // A portal whose second stage is already the return has no lowest stage, only the way down.
      passage(fall);
      add(begin(low, -1), {
        way: 'deep',
        picture: 0,
        h: 0,
        tops: [],
        from,
        knot: X(phone ? 26 : 1010),
      });
    }
    const h = words
      ? Math.max(
          U(phone ? 470 : 600),
          H * (phone ? 0.58 : 0.66),
          tall(words) + U(330)
        )
      : Math.max(U(phone ? 330 : 470), H * 0.5);
    low.style.height = px(h);
    put(words, (h - tall(words)) * 0.42);
    parts.sort(
      (a, b) => a.el.offsetTop - b.el.offsetTop || (a.way === 'deep' ? 1 : -1)
    );
  }
  return { parts, overview: whole };
}
