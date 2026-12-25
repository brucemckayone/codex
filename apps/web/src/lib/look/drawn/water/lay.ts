/**
 * Where the water of Explore goes, from where its words and pictures stand.
 * Wide: out of the mark, down between the words, parted into one stream for
 * each topic, each beside its own words and between the pictures under them,
 * then one again, through the place each row leaves it, and into the lake.
 * Narrow: down the left, one leaving above each topic, then the same.
 *
 * PURE: `./measure` reads the page. Every share is the prototype's own
 * (`lay` in `front/explore/page.js`), for any number of topics.
 */
import type { Box, Point } from '../land/boxes';
import { clamp } from '../land/ease';
import type { Edges } from '../land/layout';
import type { Ribbon, StreamsPlan, Way } from './streams';

/** Something the water passes on its way down. */
export interface Passed {
  t: number;
  b: number;
  /** The middle of the place it leaves; null at a heading, which leaves none. */
  x: number | null;
  /** Round the words of a heading. */
  head?: Edges;
  /** A picture under each stream: they are not one again before the last of these. */
  under?: boolean;
}

export interface Measured {
  vw: number;
  vh: number;
  /** The whole page. */
  H: number;
  phone: boolean;
  narrow: boolean;
  /** The mark it comes out of, and whether the drawing shows it. */
  mark: Edges;
  /** The words of the title, on either side of the water; one where it is not parted. */
  halves: readonly Edges[];
  /** The foot of the line under the title. */
  say: number;
  /** Round each topic's words, in their order. */
  topics: readonly Edges[];
  /** The finding line. */
  find: { t: number; b: number } | null;
  /** In order down the page. */
  passed: readonly Passed[];
  /** The night, and where its first words begin. */
  night: { t: number; b: number; words: number } | null;
  /** The dark theme: night all the way down. */
  dark: boolean;
  /** Where the last words begin. */
  last: number;
  /** Kept clear of: words, and pictures. */
  boxes: readonly Box[];
}

/** The mark's own line, where it ends and which way it is going (`../land/tail`). */
export interface Source {
  eye: Point;
  from: Point;
  going: Point;
}

export interface Laid {
  plan: StreamsPlan;
  k: number;
  vh: number;
  /** Where the mark is drawn, and how large; 0 where the page shows it itself. */
  mark: [number, number, number];
  /** Between these the streams run side by side. */
  side: Point;
  night: [number, number, number, number];
  /** Where the lake begins and ends, the middle of its light, and how wide. */
  lake: [number, number, number, number];
}

const NEVER: Laid['night'] = [1e6, 1e6 + 1, 2e6, 2e6 + 1];
const ALWAYS: Laid['night'] = [-1e6, -1e6 + 1, 2e6, 2e6 + 1];
/** Of the body, when it keeps to the left: the part that never leaves it. */
const STAYS = 0.28;

export function layOut(page: Measured, { eye, from, going }: Source): Laid {
  const { vw, vh, H, phone, narrow, topics, last } = page;
  const k = phone ? 0.66 : clamp(vw / 1440, 0.8, 1.15);
  // ── Where it comes from ──
  const S = (page.mark.r - page.mark.l) / 0.76;
  const at: Point = [
    (page.mark.l + page.mark.r) / 2 + (eye[0] - 0.5) * S,
    (page.mark.t + page.mark.b) / 2 - (eye[1] - 0.5) * S,
  ];
  const y0 = at[1] - from[1] * S;
  const title = {
    t: Math.min(...page.halves.map(({ t }) => t)),
    b: Math.max(...page.halves.map(({ b }) => b)),
  };
  const edge = vw - (phone ? 19 : 34);
  const [left, right] = page.halves;
  const mid = phone || !right ? edge : (left.r + right.l) / 2;

  const body: Way = [[y0, at[0] + from[0] * S]];
  const put = (y: number, x: number) => {
    if (y > body[body.length - 1][0] + 14) body.push([y, x]);
  };

  // ── Where it is let through: a heading's place is that of the row under it ──
  const rows = page.passed.map((row, i) => {
    if (!row.head) return { ...row, x: row.x ?? edge };
    const next = page.passed[i + 1]?.x ?? vw * 0.7;
    const clear = row.head.r + (phone ? 26 : 80 * k);
    return { ...row, x: Math.min(edge, Math.max(next, clear)) };
  });
  const lastUnder = narrow ? -1 : rows.findLastIndex(({ under }) => under);
  const under = rows[lastUnder];
  const list = rows.slice(lastUnder + 1);

  let ribbons: (Ribbon | null)[] = [null];
  let side: Point = [1e6, 1e6 + 1];
  let widths: Way;
  const end = last - vh * (phone ? 0.3 : 0.36);
  const wide: Way = [[end + vh * 0.5, vw * 0.55]];
  if (narrow) {
    const x0 = phone ? 36 : 70;
    if (phone) {
      put(title.t - 4, x0 - 2);
      put(title.b, x0 + 4);
    } else {
      put(title.t - 6, mid);
      put(title.b + 10, mid);
      // Past the line under the title, which on this window reaches the middle.
      put(page.say + 64, mid);
      if (topics.length) put(topics[0].t - 104, x0 + 26);
    }
    for (const { t } of topics.slice(0, 1)) put(t, x0);
    for (const { b } of topics.slice(-1)) put(b, x0 - 4);
    // From the last to the first: the one that leaves first lies outermost.
    ribbons = [
      null,
      ...[...topics].reverse().map(
        ({ t }): Ribbon => ({
          leave: t - 100,
          left: t - 44,
          points: [
            [t - 66, x0 + (phone ? 8 : 26)],
            [t - 34, vw * 0.46],
            [t + 6, vw + 80],
          ],
        })
      ),
    ];
    if (page.find) {
      put(page.find.t - (phone ? 22 : 0), edge);
      put(page.find.b, edge);
    }
    const first = topics[0]?.t ?? title.b + 120;
    const down = topics[topics.length - 1]?.t ?? first + 1;
    widths = [
      [y0, phone ? 0.9 : 0.012 * S],
      [y0 + 60, phone ? 5 : 8],
      phone ? [title.b, 11] : [Math.max(page.say, title.b + 10), 11],
      [first - (phone ? 70 : 110), phone ? 22 : 34],
      [Math.max(down, first + 1), phone ? 13 : 20],
      [end - 220, phone ? 14 : 30],
      [end - 40, 40],
      ...wide,
    ];
  } else {
    const fork = title.b + 24 * k;
    put(title.t - 6, mid);
    put(title.b + 8, mid);
    put(fork, mid);
    const next = list[0] ?? { t: end, x: vw * 0.5 };
    const top = Math.min(...topics.map(({ t }) => t));
    const foot = under ? under.b : Math.max(...topics.map(({ b }) => b));
    let meet = Math.max(fork + 40 * k, next.t - 6);
    if (topics.length) {
      meet = under
        ? Math.min(foot + 380 * k, next.t - 30)
        : Math.max(foot + 150 * k, next.t - 6);
      // One again below where they stood beside the last picture, whatever comes next.
      meet = Math.max(meet, foot + 40 * k);
      side = [top - 20, foot];
      ribbons = topics.map(({ l }) => ({
        leave: fork,
        left: top - 26,
        back: foot + 8,
        home: meet,
        sway: 4.5,
        points: [
          [top - 26, l - 27 * k],
          [foot + 8, l - 27 * k],
        ],
      }));
    }
    put(meet, next.x);
    widths = [
      [y0, 0.012 * S],
      [y0 + 60 * k, 9 * k],
      [fork - 30 * k, 42 * k],
      [fork, 52 * k],
      [meet, 44 * k],
      [end - 300, 48 * k],
      [end - 60, 78 * k],
      ...wide,
    ];
  }
  for (const { t, b, x, head } of list) {
    put(t + (head ? -10 : 26) * k, x);
    put(b - (head ? 0 : 18) * k, x);
  }
  // Nothing on the way down may stand lower than where it ends.
  while (body.length > 1 && body[body.length - 1][0] > end - 14) body.pop();
  put(end, vw * 0.5);
  put(end + vh * 0.5, vw * 0.5);

  const { night } = page;
  return {
    k,
    vh,
    plan: {
      k,
      body,
      lean: going[0] / Math.max(0.4, -going[1]),
      ribbons,
      widths: inOrder(widths),
      boxes: page.boxes.filter(([, y]) => y > y0 + 10),
      arm: phone ? 9 : narrow ? 14 : 13 * k,
      margin: phone ? 5 : 12,
      inset: phone ? 5 : 8,
      wander: phone ? 0.3 : 0.8,
      smooth: phone ? 9 : 17,
      turn: narrow ? 6 : 14,
    },
    mark: [at[0], at[1], phone ? 0 : S],
    side,
    night: page.dark
      ? ALWAYS
      : night
        ? [
            night.t - vh * 0.04,
            night.words - vh * 0.1,
            night.b - vh * 0.29,
            night.b + vh * 0.06,
          ]
        : NEVER,
    lake: [
      end + vh * 0.06,
      H,
      vw * (phone ? 0.6 : 0.66),
      vw * (phone ? 0.2 : 0.13),
    ],
  };
}

/** Each lower than the one before: on a short page some of the shares above would meet. */
function inOrder(way: Way): Way {
  const out: Way = [];
  for (const point of way) {
    while (out.length > 1 && out[out.length - 1][0] >= point[0]) out.pop();
    if (!out.length || point[0] > out[out.length - 1][0]) out.push(point);
  }
  return out;
}

/**
 * How the water is shared out: the same to each, or most of it to the topic
 * that is chosen (`turned`, from the left; -1 when none is).
 */
export function shares(
  topics: number,
  narrow: boolean,
  turned: number
): number[] {
  if (topics === 0) return [1];
  const to = turned < topics ? turned : -1;
  if (!narrow) {
    if (to < 0 || topics === 1) return Array(topics).fill(1 / topics);
    return Array.from({ length: topics }, (_, j) =>
      j === to ? 0.6 : 0.4 / (topics - 1)
    );
  }
  const rest = 1 - STAYS;
  return [
    STAYS,
    ...Array.from({ length: topics }, (_, j) => {
      if (to < 0 || topics === 1) return rest / topics;
      // They lie from the last topic to the first.
      return topics - 1 - j === to ? 0.47 : (rest - 0.47) / (topics - 1);
    }),
  ];
}
