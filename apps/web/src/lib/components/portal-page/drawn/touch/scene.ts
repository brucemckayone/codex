/**
 * What is open now: for one height of the page, every opening that can be
 * seen, with what is behind it. The wall belongs to the page and moves with
 * it; the place behind belongs to the reader, and hardly moves.
 */
import {
  KIND,
  type Layout,
  type Line,
  type Place,
  type Sight,
} from './measure';
import { type Box, clamp, type Edge, meets, smooth } from './shape';
import {
  type Four,
  type Picture,
  type Shown,
  STEPS,
  type TouchView,
} from './view';

/** Where the wall is giving way to a hand: at which opening, which edge, where along it, how wide and how far. */
export interface Giving {
  el: HTMLElement | null;
  side: Edge;
  at: number;
  w: number;
  amt: number;
}

export interface Moment {
  /** The top of the screen, on the page. */
  y: number;
  giving: Giving;
  /** How far the first opening has opened, 0 to 1. */
  opened: number;
  /** Less motion: a picture that comes late is there at once. */
  still: boolean;
}

/**
 * Whether something in this opening lives by itself where the reader can see
 * it: the tree sways, the mist and the low light go by, a photograph breathes
 * (and comes slowly when it is late). Bare paper is still: the light on it
 * changes too little to be seen.
 */
export function stirs(n: Shown, screen: Box): boolean {
  const dx = n.dx ?? 0;
  if (!meets({ l: n.l + dx, r: n.r + dx, t: n.t, b: n.b }, screen))
    return false;
  if (n.pic?.ready || (n.day ?? 0) < 1 || (n.dawn ?? 0) > 0.01) return true;
  const [, foot, tall, there] = n.tree;
  return there > 0.01 && foot > screen.t && foot - tall < screen.b;
}

const NO_TREE: Four = [0, 0, 100, 0];
const PLAIN: Four = [0, 0, 0, 1000];

export interface Scene {
  /** What was open in the last frame, as it was drawn. */
  current: ReadonlyMap<Place, Shown>;
  now(layout: Layout, moment: Moment): Shown[];
}

export function makeScene(
  view: TouchView,
  /** A creator's picture, by its address; it may still be on its way. */
  picture: (url: string) => Picture
): Scene {
  const current = new Map<Place, Shown>();
  let drawnFor: Layout | null = null;
  let shifted = false;

  /** The first opening runs on down the page. Its course is worked out in `shape.ts`, and handed over as a small table; and then how far each side has moved from there. */
  function lay(L: Layout, o: Place, { y, opened }: Moment): void {
    const { H, sill, margin } = L;
    const top = -H * 0.7;
    const tall = sill + H * 0.4 - top;
    const at = (i: number) => top + (tall * i) / (STEPS - 1);
    if (drawnFor !== L && o.side) {
      const d = new Float32Array(STEPS * 8);
      for (let i = 0; i < STEPS; i++) {
        const [l, r, worn, light, thick, mix, eye] = o.side(at(i));
        d.set([l, r, worn, light], i * 4);
        d.set([thick, mix, eye, 0], (STEPS + i) * 4);
      }
      view.course(d, top, tall, H * 0.95);
      drawnFor = L;
      shifted = true;
    }
    const some = opened < 1 || L.bands.some((b) => b.k);
    if (!some && !shifted) return;
    const d = new Float32Array(STEPS * 4);
    if (some)
      for (let i = 0; i < STEPS; i++) {
        const h = at(i);
        if (h > y - margin - 20 && h < y + H + margin + 20)
          d.set(o.shift?.(h) ?? [0, 0], i * 4);
      }
    view.shift(d);
    shifted = some;
  }

  /** The tree: across and down in shares of the screen, how tall, and how much of it is there. */
  const stood = (
    { W, H }: Layout,
    y: number,
    x: number,
    b: number,
    h: number,
    there = 0.8
  ): Four => [x * W, y + b * H, h * H, there];
  /** How wide the row of other trees is: they are further off, so they grow more slowly. */
  const others = ({ H, tree }: Layout, h: number): number =>
    6.4 * tree.h * H * (h / tree.h) ** 0.45;

  /** Big words may pass in front of the tree. While they do it is paler, so that they stay easy to read; when they have gone it is all there. */
  function behind(
    L: Layout,
    y: number,
    x: number,
    b: number,
    h: number
  ): number {
    const { W, H } = L;
    const foot = y + b * H;
    const tall = h * H;
    const l = x * W - 0.43 * tall;
    const r = x * W + 0.45 * tall;
    const top = foot - 0.96 * tall;
    const e = H * 0.05;
    let most = 0;
    for (const w of L.loud)
      most = Math.max(
        most,
        smooth(-e, e * 0.4, foot - w.t) *
          smooth(-e * 0.2, e * 0.6, w.b - top) *
          smooth(0, 0.14 * tall, w.r - l) *
          smooth(0, 0.14 * tall, r - w.l)
      );
    return 1 - 0.6 * most;
  }

  /**
   * The tree, where the reader is now on the way back: where it is, how much
   * of the low light and of the others is there with it, how much of the tree,
   * and from where across the screen the others may stand.
   */
  function walk(L: Layout, y: number) {
    const { H, price, path, free } = L;
    const { a, rises, first, leaves, last } = L.stand;
    if (first && y < first.till)
      return {
        x: 0.7,
        b: (first.foot - y) / H,
        h: 0.215,
        near: 1 - smooth(first.till - H * 0.3, first.till - H * 0.04, y),
        there: 1,
        from: 0,
      };
    if (last && y > last.from) {
      const k = smooth(last.from, last.from + H * 0.28, y);
      return {
        x: last.x,
        b: (last.foot - y) / H,
        h: last.h,
        near: k,
        there: k,
        from: free[1],
      };
    }
    if (leaves && y > price.t)
      return {
        x: leaves.x,
        b: (leaves.gone - y) / H,
        h: leaves.h,
        near: 1 - smooth(price.t + H * 0.45, leaves.gone - H * 0.04, y),
        there: 1,
        from: free[0],
      };
    const start = path[0] ?? [0, 0.8, 0.97, 0.375];
    if (rises && y < a)
      return {
        x: start[1],
        b: start[2] + (a - y) / H,
        h: start[3],
        near: first ? smooth(first.till, a - H * 0.2, y) : 1,
        there: 1,
        from: 0,
      };
    let i = 0;
    while (i < path.length - 2 && y > (path[i + 1]?.[0] ?? 0)) i++;
    const p = path[i] ?? start;
    const q = path[i + 1] ?? p;
    const k = q === p ? 0 : smooth(p[0], q[0], y);
    return {
      x: p[1] + (q[1] - p[1]) * k,
      b: p[2] + (q[2] - p[2]) * k,
      h: p[3] + (q[3] - p[3]) * k,
      near: 1,
      there: 1,
      from: y > price.t ? free[1] : free[0],
    };
  }

  /** How much deeper or shallower a level opening's upper lip looks from here than when it was drawn. */
  const stretch = (o: Place, y: number, eye: number): number =>
    clamp((y + eye - o.t) / (o.ey - o.t), 0.45, 1.7);

  function asStart(L: Layout, o: Place, n: Shown, moment: Moment): void {
    const { tree } = L;
    const { y } = moment;
    // The grass here is pale, a faint drawing like the tree, because every word of the opening goes up over it.
    n.tree = stood(
      L,
      y,
      tree.x,
      tree.b,
      tree.first,
      0.7 * behind(L, y, tree.x, tree.b, tree.first)
    );
    n.air = [0.1, -0.85, -0.3, others(L, tree.h)];
    n.veil = 0.06;
    lay(L, o, moment);
  }

  function asOver(L: Layout, o: Place, n: Shown, y: number): void {
    const { H, tree } = L;
    const q = o.n > 1 ? o.j / o.n : 0;
    const rest = (o.b - o.home.t) / H;
    const at = (o.b - y) / H;
    const tall = tree.h * (1 - 0.15 * q);
    n.tree = stood(
      L,
      y,
      tree.x,
      rest + (at - rest) * 0.5 + 0.015 + 0.72 * q * tall,
      tall,
      0.86
    );
    n.air = [0.1, -0.45, 0.7, others(L, tree.h)];
    n.veil = o.pic ? 0.22 : 0.06;
    n.stretch = stretch(o, y, KIND.over.ey * H);
  }

  /** False while it has still to come in from the side. */
  function asGuide(L: Layout, o: Place, n: Shown, y: number): boolean {
    const { W, H, phone, tree } = L;
    n.dawn = 0.42;
    if (o.pic) {
      const pic = picture(o.pic);
      const box = o.level
        ? { t: o.t, b: Math.max(o.b, o.t + H * 0.4) }
        : { t: o.home.t, b: o.home.t + H };
      const lies = view.lie(pic, {
        l: Math.max(o.l, 0),
        r: Math.min(o.r, W),
        ...box,
      });
      lies[1] += (y - o.home.t) * (o.level ? 0.3 : 0.92);
      n.pic = pic;
      n.lies = lies;
    }
    if (!n.pic?.ready) {
      n.tree = stood(
        L,
        y,
        phone ? 0.6 : 0.78,
        phone ? (o.b - y) / H - 0.05 : 0.84,
        phone ? 0.24 : 0.4
      );
      n.air = [0.12, -0.3, 0, others(L, tree.h)];
      n.haze = 0.25;
    }
    if (o.level) {
      n.stretch = stretch(o, y, 0.5 * H);
      return true;
    }
    const k = smooth(o.home.t - H * 0.2, o.home.t, y);
    if (k < 0.004) return false;
    n.dx = (W + o.amp * 2.4 - o.l) * (1 - k);
    return true;
  }

  /** False before the light has come under the wall. */
  function asShut(
    L: Layout,
    o: Place,
    n: Shown,
    { y, giving }: Moment
  ): boolean {
    const { W, H, tree } = L;
    const k = smooth(o.home.t - H * 0.3, o.home.t + H * 0.06, y);
    if (k < 0.01) return false;
    const c = W * 0.62;
    n.l = c + (-W * 0.3 - c) * k;
    n.r = c + (W * 1.3 - c) * k;
    // The eye stays level with the gap while it goes by, or the reader would only see the underside of the wall.
    n.ey = o.ey + (y > o.home.t ? 0.12 : 1) * (y - o.home.t);
    const up = giving.el === o.el ? giving.amt / o.lift : 0;
    n.tree = stood(L, y, tree.x, (o.t + 3 - y) / H, tree.h * 0.88, 0.86);
    n.air = [0.1, 0, 0, others(L, tree.h)];
    n.haze = 0.8 - 0.79 * smooth(0.1, 0.8, up);
    n.dawn = 0.55 + 0.27 * up;
    n.light = 0.95 + 0.1 * up;
    return true;
  }

  function asLifting(L: Layout, o: Place, n: Shown, y: number): void {
    const { H, price, back, tree, waysAt } = L;
    const { a } = L.stand;
    const t0 = Math.min(back.t, a);
    const mist =
      1 - smooth(back.t - H * 0.25, Math.max(a - H * 0.2, back.t + H * 0.2), y);
    const day = smooth(waysAt - H * 0.95, waysAt - H * 0.1, y);
    const clear = smooth(a + H * 0.2, price.t + H * 0.1, y);
    const { x, b, h, near, there, from } = walk(L, y);
    const full = smooth(a, price.t + 1, y);
    n.tree = stood(
      L,
      y,
      x,
      b,
      h,
      (0.8 + 0.12 * smooth(1.2, 1.9, h / tree.h)) *
        there *
        behind(L, y, x, b, h)
    );
    n.air = [
      (0.1 + 0.9 * clear) * near,
      -1.03 * Math.max(mist, 0.9 + 0.1 * smooth(price.t, price.t + H * 0.2, y)),
      0,
      others(L, h),
    ];
    n.free = from;
    n.haze = 0.55 * mist;
    n.day = full;
    n.dawn =
      (near *
        (0.55 +
          0.25 * smooth(t0, Math.max(a, t0 + 1), y) +
          0.2 * smooth(a, price.t + 1, y)) *
        (1 - 0.55 * day)) /
      (1 - 0.55 * full);
    n.veil = 0.34 * smooth(back.t - H * 0.9, back.t, y) + 0.28 * day;
    n.stretch = stretch(o, y, KIND.lifting.ey * H);
  }

  /** The photograph comes out of the mist as its place nears the middle of the screen, and goes back into it as it leaves. In the dark the tree is found first, and it comes when the reader goes on. It is far away, so it moves less than the wall does. */
  function outThere(
    L: Layout,
    o: Place,
    n: Shown,
    s: Sight,
    { y, giving }: Moment
  ): void {
    const { H, phone } = L;
    const at = (s.mid - y) / H;
    const dark = s.from !== undefined;
    const first = dark ? (s.mid - (s.from ?? 0)) / H : 0;
    const k = dark
      ? smooth(first - 0.08, first - 0.22, at) *
        smooth(0.03, 0.14, at) *
        smooth(0.3, 0.7, (giving.el === o.el ? giving.amt : 0) / o.lift)
      : smooth(1.02, 0.7, at) * smooth(0, 0.22, at);
    if (k < 0.004) return;
    const pic = picture(s.pic);
    n.pic = pic;
    n.see = [s.l, s.t, s.r, s.b];
    n.past = s.past;
    n.soft = [s.sx, s.sy, 0.75 * (1 - k)];
    n.much = k;
    n.lifted = dark ? 1.2 : 1.05;
    const lies = view.lie(
      pic,
      s.view,
      dark ? [0.5, 0.33, phone ? 1.5 : 1] : undefined
    );
    lies[1] += (0.45 - at) * H * 0.1;
    n.lies = lies;
    // The tree doesn't stand in front of it: it steps back into the mist until the photograph has gone.
    const [x, b, h, there] = n.tree;
    const inPast = s.past && b < s.past[1] ? s.past[0] : -1e9;
    const over =
      (Math.min(x + 0.45 * h, s.r - s.sx * 0.5) -
        Math.max(x - 0.45 * h, s.l + s.sx * 0.5, inPast)) *
      (Math.min(b, s.b - s.sy * 0.5) - Math.max(b - h, s.t + s.sy * 0.5));
    if (pic.ready && there && over > 0)
      n.tree = [
        x,
        b,
        h,
        there * (1 - k * smooth(0, 0.3, over / (0.9 * h * h))),
      ];
  }

  /** A practice's line of light, opening as it is reached or touched. */
  function lineOf(L: Layout, r: Line, y: number): Shown {
    const { W, H, phone } = L;
    const k = r.k * r.k * (3 - 2 * r.k);
    const pic = r.pic && k > 0.05 ? picture(r.pic) : null;
    // In the dark, without a picture behind it, it stays a crack.
    const crack = r.low && !pic;
    const dim = r.low ? 0.1 + 0.06 * k : 0.34 + 0.76 * k;
    let lies: Shown['lies'];
    if (pic) {
      const at = view.lie(pic, { l: 0, r: W, t: y, b: y + H });
      at[1] -= clamp((y - r.home.t) * 0.05, -H * 0.05, H * 0.05);
      lies = at;
    }
    return {
      id: '',
      bands: [],
      line: true,
      live: true,
      wide: W,
      l: -W,
      r: 2 * W,
      t: r.b - 1.8 - (crack ? 2.6 : r.b - r.t - 5) * k,
      b: r.b,
      ex: W / 2,
      ey: y + H * 0.5,
      amp: crack ? 1.1 + 0.9 * k : 1 + 7 * k,
      wave: W * (phone ? 2.3 : 1.75),
      seed: r.seed,
      bow: phone ? 2.5 : 4,
      thick: crack ? 0.4 : 0.07,
      light: crack ? 0.34 + 0.5 * k : dim,
      haze: r.low ? 0.86 : 0.95,
      dawn: r.low ? 0.4 : 0,
      ground: (r.low ? 0.3 : 0.12) + (crack ? 0.35 * k : 0),
      pic,
      lies,
      only: !pic?.ready,
      tree: NO_TREE,
      air: PLAIN,
    };
  }

  /** One opening as it stands now. Null when nothing of it can be seen yet. */
  function openingOf(L: Layout, o: Place, moment: Moment): Shown | null {
    const { y, giving } = moment;
    const n: Shown = { ...o, pic: null, tree: NO_TREE, air: PLAIN };
    switch (o.kind) {
      case 'start':
        asStart(L, o, n, moment);
        break;
      case 'over':
        asOver(L, o, n, y);
        break;
      case 'guide':
        if (!asGuide(L, o, n, y)) return null;
        break;
      case 'shut':
        if (!asShut(L, o, n, moment)) return null;
        break;
      case 'lifting':
        asLifting(L, o, n, y);
        break;
    }
    const sight = L.sights.get(o.id);
    if (sight) outThere(L, o, n, sight, moment);
    if (n.pic?.ready && !moment.still)
      n.much = (n.much ?? 1) * smooth(0, 500, performance.now() - n.pic.since);
    if (giving.el === o.el && giving.amt > 0.5) {
      n.give = [giving.at, giving.w, giving.amt, L.H * 0.2];
      n.gside = giving.side;
    }
    return n;
  }

  return {
    current,
    now(L, moment) {
      const { W, H, margin } = L;
      const { y } = moment;
      const sight = { l: 0, r: W, t: y - margin, b: y + H + margin };
      const list: Shown[] = [];
      current.clear();
      for (const o of L.places) {
        const around = {
          l: o.l,
          r: o.r,
          t: o.t - o.amp * 3,
          b: o.b + (o.ground ? H * 0.4 : o.amp * 3),
        };
        const n = meets(around, sight) ? openingOf(L, o, moment) : null;
        if (!n) continue;
        current.set(o, n);
        list.push(n);
      }
      for (const r of L.lines) if (meets(r, sight)) list.push(lineOf(L, r, y));
      return list;
    },
  };
}
