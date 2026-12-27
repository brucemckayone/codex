/**
 * The streams, from where the words and the pictures really stand. Explore
 * has one for each of its topics, all from one; a topic has its own, followed
 * down the page, with everything in it hanging from it. Drawn once from the
 * page's own boxes, and again only if those move: no canvas, and nothing runs
 * while you scroll. Pure: the page measures, this draws.
 */
import { type Bundle, bezier, bundle, through } from '../draw/bundle';
import { arc, type Point } from '../draw/pen';

/** Where something stands, from the drawing's own corner. */
export interface Box {
  l: number;
  t: number;
  r: number;
  b: number;
}

/** The foot of the mark in the phone's top bar: the streams come out of it. */
export interface Source {
  x: number;
  /** How wide the mark is: with larger text it is larger, and stands lower. */
  w: number;
}

/** The mark's own width, and where its foot is, at the usual text size. */
const MARK = 36;
const FOOT = 57;
const EDGE = 14;

/** A little of a topic shows at once: from 0 to 1 on a bent scale. */
const inkOf = (share: number) => 5 + Math.round(4 * Math.sqrt(share));

export interface TopInput {
  width: number;
  height: number;
  /** Each topic's words, in order. */
  words: readonly Box[];
  /** The line under the title. */
  say: Box;
  /** One under the other (a phone), or beside each other. */
  narrow: boolean;
  /** On a phone, where the mark is. Without it they come in at the top. */
  source: Source | null;
  /** Where they rise, side by side: the foot of a mark, and where they part. Without it, at the right, from over the page. */
  rises?: { x: number; y: number; parts: number } | null;
  /** How much of each topic they have been through, 0 to 1. */
  share: readonly number[];
}

/** One bundle for each topic, in their order. */
export function topStreams(input: TopInput): Bundle[] {
  return input.narrow ? downTheSide(input) : across(input);
}

/** Out of the mark, down the left, one leaving above each topic. */
function downTheSide({ width, words, say, source, share }: TopInput): Bundle[] {
  const start = source ? source.x : say.l - 58;
  const line = Math.min(start, say.l - 24);
  const top = source ? FOOT * (source.w / MARK) : -16;
  return words.map((box, i) => {
    const apart = ((words.length - 1) / 2 - i) * 2.8;
    const y = box.t - 3;
    const x = line + apart;
    const from = start + apart * 0.2;
    return bundle(
      [
        [from, top],
        ...bezier(
          [from, top + 1],
          [start + apart * 0.6, top + 34],
          [x, top + 20],
          [x, top + 70],
          8
        ).slice(1),
        ...bezier(
          [x, Math.max(top + 74, y - 46)],
          [x, y - 10],
          [x + 12, y - 5],
          [x + 84, y],
          14
        ),
        [width * 0.6, y + 5],
        [width + EDGE, y + 9],
      ],
      {
        n: 6,
        on: inkOf(share[i] ?? 0) - 3,
        gap: 1.9,
        w: 0.95,
        seed: i + 2,
        from: 0.3,
        to: 1.7,
        sway: 4,
      }
    );
  });
}

/** In at the top, dividing under the title, one coming down beside each topic. */
function across({ width, height, words, share, rises }: TopInput): Bundle[] {
  const from = rises?.x ?? width * 0.75;
  const top = rises?.parts ?? 66;
  const roomy = width > 1050;
  const far = Math.max(1, ...words.map((box) => Math.abs(box.l - 20 - from)));
  return words.map((box, i) => {
    const x = box.l - 20;
    const y = box.t - 2;
    const h = y - top;
    const near = 1 - Math.abs(x - from) / far;
    const apart = (i - (words.length - 1) / 2) * 8;
    return bundle(
      [
        [
          from + apart * (rises ? 0.2 : 0.75) + (rises ? 0 : 5),
          rises?.y ?? -16,
        ],
        ...bezier(
          [from + apart, top],
          [from + apart, top + (0.46 + 0.5 * near) * h],
          [x, y - (0.5 - 0.26 * near) * h],
          [x, y]
        ),
        [x + 3, y + (height - y) * 0.4],
        [x - 2, y + (height - y) * 0.75],
        [x + 1, height + 6],
      ],
      {
        n: 9,
        on: inkOf(share[i] ?? 0),
        gap: roomy ? 2.9 : 2.3,
        w: roomy ? 1.2 : 1.05,
        seed: i + 2,
        sway: roomy ? 15 : 9,
      }
    );
  });
}

/** A thread of a topic's stream, for a list of them: inked as far as they have followed it. */
export const thread = (share: number, seed: number): Bundle =>
  bundle(
    [
      [13, -4],
      [11, 22],
      [15, 52],
      [12, 90],
    ],
    {
      n: 5,
      on: share ? 1 + Math.round(4 * Math.sqrt(share)) : 0,
      gap: 3,
      w: 1.3,
      seed,
      sway: 7,
    }
  );

// ── A topic, followed down ────────────────────────────────────────────

/** Behind them, where they are, begun, or not yet. */
export type State = 'done' | 'here' | 'going' | 'later';

export interface Hangs {
  /** Its picture. */
  box: Box;
  /** Which side of the stream it hangs at. */
  side: 'l' | 'r';
  state: State;
  /** The first: larger, and what to do now. */
  now: boolean;
}

export interface DownInput {
  width: number;
  height: number;
  /** What holds the stream. */
  within: Box;
  items: readonly Hangs[];
  narrow: boolean;
  source: Source | null;
  /** Where it ends. `ground`: it goes under, into a portal; else it comes apart. */
  end: { y: number; ground: boolean };
}

export interface Down {
  /** The whole of it, pale with a few red lines. */
  whole: Bundle;
  /** Over it, all in red, the part they have come down. */
  come: Bundle | null;
  /** From the stream to each picture. */
  hooks: Bundle[];
  beads: { d: string; state: State }[];
  /** Under the ground it goes on, lit, and is lost to sight. */
  under: { drawn: Bundle; from: number; to: number } | null;
}

const BEAD: Record<State, number> = {
  here: 7.5,
  going: 6.5,
  done: 5.5,
  later: 5.5,
};

function bead(x: number, y: number, state: State): string {
  const round = arc(x, y, BEAD[state], 0, 1, {
    seed: x * 0.7 + y,
    wobble: 0.07,
    n: 16,
  });
  return `M${round.map((q) => q.map((v) => v.toFixed(1)).join(' ')).join('L')}Z`;
}

export function downStream(input: DownInput): Down {
  const { within, narrow, source, end } = input;
  const small = narrow && source ? source.w / MARK : 1;
  const middle = narrow && source ? source.x : (within.l + within.r) / 2;
  const items = input.items.map(({ box, side, state, now }) => {
    const right = narrow || side === 'r';
    return {
      way: right ? 1 : -1,
      x: right ? box.l + 3 : box.r - 3,
      y: box.t + (box.b - box.t) * (narrow && !now ? 0.5 : 0.3),
      state,
      now,
    };
  });

  // Its middle line: from the top, leaning away from each thing that hangs.
  const line: Point[] = [[middle, narrow ? FOOT * small : -14]];
  if (narrow) line.push([middle - 1, 110 * small]);
  const last = () => line.at(-1)?.[1] ?? 0;
  for (const { way, y } of items) {
    if (y - 12 > last() + 30) {
      line.push([middle - way * (narrow ? 3 : 15), y - 12]);
    }
  }
  for (let y = last() + 300, i = 1; y < end.y - 200; y += 300, i++) {
    line.push([middle + (i % 2 ? 1 : -1) * (narrow ? 2 : 11), y]);
  }
  if (end.y - 40 > last() + 30) line.push([middle, end.y - 40]);
  const foot = middle + (narrow ? 1 : 3);
  line.push([foot, end.y + 9]);
  const curve = through(line);

  /** Where the stream is across, at a height. */
  const at = (y: number): number => {
    for (let i = 1; i < curve.length; i++) {
      const [bx, by] = curve[i] as Point;
      if (by < y) continue;
      const [ax, ay] = curve[i - 1] as Point;
      return ax + ((bx - ax) * (y - ay)) / (by - ay || 1);
    }
    return middle;
  };

  const pen = {
    ...(narrow
      ? { n: 7, gap: 2.2, w: 1.3, from: 0.3 }
      : { n: 11, gap: 3.4, w: 1.7 }),
    // With no portal to go into it comes apart, and ends.
    ...(end.ground ? {} : { to: 2.3, taper: 0.16 }),
    seed: 4,
  };
  const all = items.length > 0 && items.every(({ state }) => state === 'done');
  const here =
    items.find(({ now }) => now) ??
    items.filter(({ state }) => state === 'done').at(-1);
  const reached = all ? input.height : (here?.y ?? 0);
  const come = all
    ? curve
    : [
        ...curve.filter(([, y]) => y < reached - 4),
        [at(reached), reached] as const,
      ];

  const hooks = items.map(({ way, x, y, state }, i) => {
    const up = narrow ? 40 : 86;
    const from = at(y - up) + way * (narrow ? 4 : 11);
    return bundle(
      bezier(
        [from, y - up],
        [from, y - up * 0.18],
        [from + (x - from) * 0.35, y],
        [x, y],
        16
      ),
      {
        n: 3,
        on: state === 'later' ? 1 : 3,
        gap: narrow ? 1.9 : 2.8,
        w: narrow ? 1.3 : 1.7,
        seed: i + 9,
        to: 0.35,
      }
    );
  });

  const deep = narrow ? 210 : 340;
  return {
    whole: bundle(curve, { ...pen, on: narrow ? 3 : 4 }),
    come:
      reached > 90 && come.length > 1
        ? bundle(come, {
            ...pen,
            taper: 0.03 + Math.min(0.3, 60 / reached),
          })
        : null,
    hooks,
    beads: items.map(({ x, y, state }) => ({ d: bead(x, y, state), state })),
    under: end.ground
      ? {
          from: end.y,
          to: end.y + deep,
          drawn: bundle(
            through([
              [foot, end.y + 3],
              [middle + 7, end.y + deep * 0.3],
              [middle - 5, end.y + deep * 0.6],
              [middle + 9, end.y + deep],
            ]),
            { ...pen, from: 1, to: 2.4, taper: 0.01 }
          ),
        }
      : null,
  };
}
