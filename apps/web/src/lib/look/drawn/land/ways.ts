/**
 * Which way the roots and the river go down the page: past the words, never
 * through them. PURE: from where the words are. As the prototype planned them
 * (`front/elements/page.js`, `plant` and `route`).
 */
import type { Box, Point } from './boxes';
import type { Edges, Layout } from './layout';
import type { RiverPlan, Way } from './river';

/** Each part's words, where they stand; null when the page has none. */
export interface Words {
  /** Beside the mark on a phone. */
  corner: Edges | null;
  wood: Edges | null;
  alive: Edges | null;
  needs: Edges | null;
  /** The picture to try, and the words beside it. */
  shot: Edges | null;
  try_: Edges | null;
  one: Edges | null;
  jour: Edges | null;
  flag: Edges | null;
  flagPicture: Edges | null;
  /** The other portals, each whole, and all their words. */
  rail: readonly Edges[];
  railWords: Edges | null;
  free: Edges | null;
  oth: Edges | null;
  last: Edges | null;
}

/** There is room between them to go through. On a tablet they stand one above the other. */
const apart = (left: Edges, right: Edges) => left.r < right.l;

/** Goes down the page, a point at a time, and never closer than a few pixels. */
function downward(first: Point) {
  const points: Way = [first];
  return {
    points,
    put(y: number, x: number) {
      const at = points[points.length - 1]?.[0] ?? 0;
      if (y > at + 24) points.push([y, x]);
    },
  };
}

/** From the end of the mark, past the words, through the dark, and into the sun. [y, x], from `top`. */
export function rootsWay(
  l: Layout,
  w: Words,
  from: Point,
  going: Point,
  top: number
): { points: Way; lean: number } {
  const { vw, vh, k, phone } = l;
  const { points, put } = downward([6, from[0]]);
  const to = (y: number, x: number) => put(y - top, x);
  const past = (b: Edges | null, x?: number) => {
    if (!b) return;
    const lane =
      x ?? (phone ? Math.max((b.r + vw) / 2, vw - 28) : (b.r + vw) / 2);
    to(b.t - 30 * k, lane);
    to(b.b + 30 * k, lane);
  };
  const lean = going[0] / Math.max(0.4, -going[1]);
  if (!phone) to(from[1] + 40 * k, from[0] + lean * 26 * k);
  else if (w.corner) {
    const x = Math.max((w.corner.r + vw) / 2, vw - 34);
    points.push(
      [Math.max(w.corner.t - top - 6, 46), x],
      [Math.max(w.corner.b - top + 20, 70), x]
    );
  }
  past(w.wood);
  past(w.alive);
  to(l.burn + vh * 0.45, vw * 0.5);
  past(w.needs);
  if (phone || !w.shot || !w.try_ || !apart(w.shot, w.try_)) past(w.try_);
  else
    past(
      {
        ...w.try_,
        t: Math.max(w.shot.t, w.try_.t - 30),
        b: Math.max(w.shot.b, w.try_.b),
      },
      (w.shot.r + w.try_.l) / 2
    );
  past(w.one);
  to(l.inn + vh * 0.1, vw * 0.5);
  to(l.sun.y, vw * 0.5);
  return { points, lean };
}

/** From the pool under the fall to the crown of the head. */
export function riverWay(
  l: Layout,
  w: Words,
  words: readonly Box[]
): RiverPlan {
  const { vw, vh, k, fig, phone } = l;
  const { points, put } = downward([l.pool + 34 * k, vw * 0.5]);
  const past = (b: Edges | null, x?: number) => {
    if (!b) return;
    const lane =
      x ?? (phone ? Math.max((b.r + vw) / 2, vw - 30) : (b.r + vw) / 2);
    put(b.t - 26 * k, lane);
    put(b.b + 26 * k, lane);
  };
  past(w.jour);
  if (w.flag && w.flagPicture) {
    const t = Math.min(w.flag.t, w.flagPicture.t);
    if (phone || !apart(w.flag, w.flagPicture))
      past({ ...w.flag, t: w.flagPicture.t });
    else
      past(
        { ...w.flag, t, b: Math.max(w.flag.b, w.flagPicture.b) },
        (w.flag.r + w.flagPicture.l) / 2
      );
  } else past(w.flag);
  const [first, second] = w.rail;
  const last = w.rail[w.rail.length - 1];
  if (first && last && w.railWords) {
    if (phone) past({ ...first, b: last.b, r: w.railWords.r });
    else if (second)
      past(
        { ...first, b: Math.max(...w.rail.map((one) => one.b)) },
        (first.r + second.l) / 2
      );
    else past({ ...first, r: w.railWords.r });
  }
  past(w.free);
  past(w.oth);
  const fall = fig.y - vh * (phone ? 0.2 : 0.3);
  if (phone) past(w.last);
  const from = points[points.length - 1]?.[0] ?? l.pool;
  put(Math.max((from + fall) / 2, from + 90), phone ? vw * 0.6 : vw * 0.52);
  put(fall, fig.x + fig.H * 0.02);
  put(fig.y + fig.H * 0.02, fig.x + fig.H * 0.02);

  // It widens as it comes down through the jungle, and falls into the person.
  const end = (w.oth ?? w.free)?.b;
  const widths: Way = [[l.pool + 34 * k, l.gapW * 0.8]];
  if (w.jour) widths.push([w.jour.t, 46 * k]);
  if (w.free) widths.push([w.free.t, 64 * k]);
  if (end !== undefined) widths.push([end, 82 * k], [(end + fall) / 2, 88 * k]);
  widths.push(
    [fall, 84 * k],
    [fig.y - fig.H * 0.16, fig.H * 0.16],
    [fig.y + fig.H * 0.02, fig.H * 0.34]
  );
  return {
    vw,
    k,
    points,
    lean: 0,
    words,
    margin: phone ? 9 : 14,
    least_: phone ? 0.5 : 0.25,
    wild: l.pool,
    widths,
  };
}
