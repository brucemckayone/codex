/**
 * The arithmetic of a move: how long, from where to where, and cut to what.
 * Numbers in, numbers and CSS values out. Only place, size, cut and fading
 * are ever moved.
 */

/** A piece that glides to its place on the next page. */
export const TURN = 280;
/** Something you pressed, on its way. */
export const TRAVEL = 480;
/** A picture on its way to a film's place. The longest there is. */
export const PIECE = 520;

export const EASE = 'cubic-bezier(.22,.8,.2,1)';
export const ROUND = 'cubic-bezier(.3,.5,.3,1)';
export const SOFT = 'ease-in-out';

export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}
export interface Timing {
  delay: number;
  duration: number;
}

const f1 = (n: number) => `${n.toFixed(1)}px`;

// ── The two pages ─────────────────────────────────────────────────────

/** How long a page takes to cross: a band at a time, each a little after the one above. */
const SOAK = { spread: 100, out: 95, in: 120, wait: 30 };
/** The same under something that travels, which takes its time. */
const SOAK_UNDER = { spread: 150, out: 130, in: 190, wait: 40 };

/**
 * When a part of a page goes or comes. `y` is how far down the screen it
 * begins, 0 to 1. The new page soaks down through the paper from the top;
 * Back soaks up again from the foot. Under something that travels it is from
 * the top both ways, or that would lie over words that have not gone yet.
 */
export function soak(
  y: number,
  { leaves, back, under }: { leaves: boolean; back: boolean; under: boolean }
): Timing {
  const time = under ? SOAK_UNDER : SOAK;
  const at = Math.min(1, Math.max(0, y));
  return {
    delay:
      (back && !under ? 1 - at : at) * time.spread + (leaves ? 0 : time.wait),
    duration: leaves ? time.out : time.in,
  };
}

// ── A circle ──────────────────────────────────────────────────────────

const STEPS = 20;
const POINTS = 72;

/**
 * From paper to the dark, or out of it. The page that leaves lies on top.
 * Going on, a hole opens in it from what was pressed to past its furthest
 * corner. Going back, it closes onto that.
 *
 * Drawn as points and not `circle()`: Chromium takes a `circle()` on a live
 * page for a box with round corners, and can paint the corners black.
 */
export function circle(
  at: Box,
  page: Box,
  opens: boolean
): { clipPath: string }[] {
  const x = at.left + at.width / 2 - page.left;
  const y = at.top + at.height / 2 - page.top;
  const { width: w, height: h } = page;
  const small = Math.min(at.width, at.height) * 0.3;
  const corners = [
    [0, 0],
    [w, 0],
    [0, h],
    [w, h],
  ] as const;
  const big =
    Math.max(...corners.map(([a, b]) => Math.hypot(a - x, b - y))) + 24;
  const round = (r: number) =>
    Array.from({ length: POINTS + 1 }, (_, k) => {
      const turn = (k / POINTS) * Math.PI * 2;
      return `${f1(x + Math.sin(turn) * r)} ${f1(y - Math.cos(turn) * r)}`;
    }).join(',');
  const sheet = `0px 0px,${f1(w)} 0px,${f1(w)} ${f1(h)},0px ${f1(h)},0px 0px`;
  return Array.from({ length: STEPS + 1 }, (_, i) => {
    const k = i / STEPS;
    const r = small + (big - small) * (opens ? k : 1 - k);
    return {
      clipPath: opens
        ? `polygon(evenodd,${sheet},${round(r)},0px 0px)`
        : `polygon(${round(r)})`,
    };
  });
}

// ── Something that travels ────────────────────────────────────────────

/** The copy that flies has the size of what it lands on, and lands lying on it. */
export interface Flight {
  width: number;
  height: number;
  frames: [Keyframe, Keyframe];
}

const put = (x: number, y: number, scale: number) =>
  `translate(${x.toFixed(2)}px,${y.toFixed(2)}px) scale(${scale.toFixed(4)})`;

/** A drawing: about its middle, by its width. */
export function flyDrawing(from: Box, to: Box): Flight {
  const s = from.width / to.width;
  const y = from.top + from.height / 2 - (to.height * s) / 2;
  return {
    width: to.width,
    height: to.height,
    frames: [
      { transform: put(from.left, y, s) },
      { transform: put(to.left, to.top, 1) },
    ],
  };
}

/** `round` is the corner of each end in per cent: 50 is a disc. */
export function flyPicture(
  from: Box & { round: number },
  to: Box & { round: number }
): Flight {
  const s = from.width / to.width;
  // What is over, top and bottom, is cut away to the shape it had there.
  const over = Math.max(0, (to.height - from.height / s) / 2);
  const cut = (n: number, round: number) =>
    `inset(${f1(n)} 0px round ${round.toFixed(0)}%)`;
  const y = from.top + from.height / 2 - (to.height * s) / 2;
  return {
    width: to.width,
    height: to.height,
    frames: [
      { transform: put(from.left, y, s), clipPath: cut(over, from.round) },
      { transform: put(to.left, to.top, 1), clipPath: cut(0, to.round) },
    ],
  };
}

/** Words where they stand: the box of their first line, and the size they are set in. */
export interface Setting {
  line: Box;
  size: number;
  lines: number;
}

/**
 * Words, from their first line to their first line. `inner` is where that line
 * lies in the copy, which has neither the padding nor the room of the real one.
 */
export function flyWords(
  from: Setting,
  to: Setting & { box: Box },
  inner: Box
): Flight {
  const { box, line } = to;
  const s = from.size / to.size;
  const middle = (one: Box) => one.top + one.height / 2;
  return {
    width: box.width,
    height: box.height,
    frames: [
      {
        transform: put(
          from.line.left - inner.left * s,
          middle(from.line) - middle(inner) * s,
          s
        ),
      },
      {
        transform: put(line.left - inner.left, middle(line) - middle(inner), 1),
      },
    ],
  };
}
