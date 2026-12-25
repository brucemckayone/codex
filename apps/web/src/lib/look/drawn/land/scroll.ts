/**
 * What scrolling has done to the picture so far: how far down the roots have
 * come up, how much of the sun is drawn, how far it has sunk, how far the
 * water has come down into the person and on to the end of the page. PURE:
 * from where it was, to where it is a moment later. The numbers are the
 * prototype's own (`front/elements/page.js`, `frameWorld`).
 */
import { clamp, mix, soft } from './ease';
import type { Layout } from './layout';

/** From 0 to 1, slow at both ends. */
const slow = (t: number) => soft(0, 1, t);

export interface Going {
  /** Down to here the roots are coming up; null before the first frame. */
  see: number | null;
  /** How much of the sun is drawn, 0 to 1, and how brightly it is lit. */
  draw: number;
  lit: number;
  /** How far it has gone down, in pixels, and how far on the evening is. */
  sink: number;
  eve: number;
  /** How far the water has come into the person, and down to where the last roots have grown. */
  fed: number;
  down: number;
}

export const NOWHERE: Going = {
  see: null,
  draw: 0,
  lit: 0,
  sink: 0,
  eve: 0,
  fed: 0,
  down: 0,
};

export interface Moment {
  /** The top of the screen, in page pixels. */
  sy: number;
  /** Seconds since the last frame. */
  dt: number;
  /** Seconds into the opening. */
  t: number;
  /** The opening is over, or was seen before in this visit. */
  quick: boolean;
  /** Less movement: each part as it ends. */
  still: boolean;
}

/** The same picture, finished: what somebody sees who asked for less movement. */
const finished = (l: Layout): Going => ({
  see: 1e7,
  draw: 1,
  lit: 1,
  sink: l.sun.R * 1.1,
  eve: 0.6,
  fed: 2,
  down: 1e7,
});

export function goOn(was: Going, at: Moment, l: Layout): Going {
  if (at.still) return finished(l);
  const { sy, dt, t, quick } = at;
  const { vh, fig } = l;
  const horizon = l.water[0];

  // Nothing leads: whatever is in the lower half of the screen is still
  // coming up, everywhere at once. A long way to go is jumped.
  const wanted =
    !quick && t < 2.3 ? 0 : sy + vh * (sy < vh * 0.4 ? 1.22 : 1.04);
  let see = was.see;
  if (see === null || wanted - see > vh * 1.2)
    see = Math.max(see ?? 0, wanted - vh * 0.25);
  see += Math.max(0, wanted - see) * Math.min(1, dt * 1.9);

  // Drawn whole, high in the sky, and never undrawn. Then the water comes up
  // over it, to about a third, and the colours turn as it goes down.
  const near = clamp((sy + vh * 1.22 - horizon) / (vh * 0.36));
  const draw = Math.max(was.draw, Math.min(near, was.draw + dt * 0.42));
  const lit = slow(clamp((draw - 0.55) / 0.45));
  const gone = clamp((sy + vh * 0.86 - horizon) / (vh * 0.56));
  const late = clamp((sy + vh * 0.82 - horizon) / (vh * 0.4));

  // The water comes down them, the mark wakes, and then the roots go on to
  // the end of the page.
  const end = clamp((sy - (l.H - vh) + vh * 0.5) / (vh * 0.5));
  const hurry = clamp((sy + vh - l.begin.y) / (vh * 0.4));
  const fed = Math.max(
    was.fed,
    Math.min(
      was.fed + dt * (0.3 + 1.5 * hurry),
      clamp((sy + vh * 0.84 - fig.y) / fig.H, 0, 1.4)
    )
  );
  let down = was.down;
  if (fed >= 0.62) {
    const from = Math.max(down, fig.y + fig.H * 0.8);
    const to = sy + vh * (1.0 + 0.35 * hurry + 0.9 * end);
    down = from + clamp(to - from, 0, dt * vh * (0.8 + 2.0 * hurry));
  }

  return {
    see,
    draw,
    lit,
    sink:
      was.sink +
      (l.sun.R * 1.75 * slow(gone) * lit - was.sink) * Math.min(1, dt * 2.2),
    eve: was.eve + (late * lit - was.eve) * Math.min(1, dt * 1.5),
    fed,
    down,
  };
}

/** How long the opening takes, in seconds: the mark is written, then the grain goes out from it. */
export const OPENING = 3.9;

/** How far the mark is written, and how far the grain has gone out. */
export function openingAt(
  t: number,
  over: boolean
): { front: number; ring: number } {
  return {
    front:
      t > 2.7
        ? mix(1.12, 1.8, clamp((t - 2.7) / 0.5))
        : 1.12 * clamp((t - 0.12) / 2.5) ** 1.15,
    ring: over
      ? 99
      : t < 1.3
        ? 0
        : 3.6 * slow(clamp((t - 1.3) / 2.6)) + (t > 4 ? 99 : 0),
  };
}

/** Off the picture: nothing of it is seen. */
const AWAY = -9;

/**
 * A breath in eleven seconds: along the mark, then out through the grain, as
 * warmth; and one that runs down the roots in fourteen.
 */
export function breathAt(
  now: number,
  alive: boolean
): { pulse: number; wave: number; run: number } {
  if (!alive) return { pulse: AWAY, wave: AWAY, run: AWAY };
  const b = (now / 11) % 1;
  return {
    pulse: b < 0.5 ? -0.2 + 1.5 * slow(b / 0.5) : AWAY,
    wave: b > 0.36 ? ((b - 0.36) / 0.64) * 2.7 : AWAY,
    run: -0.3 + ((now / 14) % 1) * 8,
  };
}

/** The person's own breath, one in ten seconds, and the wave that leaves on the way out. */
export function chestAt(
  now: number,
  still: boolean
): { breath: number; beat: number } {
  const OUT = 0.42;
  const breath = (now / 10) % 1;
  return still
    ? { breath: OUT, beat: AWAY }
    : { breath, beat: ((breath - OUT + 1) % 1) * 2.1 };
}
