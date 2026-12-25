/**
 * Scrolling is walking. How large a doorway stands on the screen, and how far
 * the walk has come for a height of the page. PURE: `through.ts` reads the
 * page and puts these to work.
 */
import type { Door } from './shape';

export const clamp = (v: number, a = 0, b = 1): number =>
  Math.min(b, Math.max(a, v));
export const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
export const smooth = (a: number, b: number, v: number): number => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};

export interface Sight {
  /** How wide the page is; how tall the screen while a phone's own bars are in the way; and how tall the ground is. */
  W: number;
  H: number;
  full: number;
  /** Set as a phone's page: the doorway above, and the words on the floor in front of it. */
  phone: boolean;
  /** Where the eye looks, in shares of the screen from its top left. */
  x: number;
  y: number;
  /** A doorway one room away. */
  door: Door;
}

export function sightOf(W: number, H: number, full: number): Sight {
  const phone = W < 900;
  const tall = phone
    ? 0.352 * clamp(W / H / 0.44, 0.7, 1.1)
    : 0.62 * clamp(W / H / 1.3, 0.6, 1);
  let x = 0.74;
  if (phone) x = 0.5;
  else if (W < 1200) x = 0.765;
  return {
    W,
    H,
    full,
    phone,
    x,
    y: phone ? 0.278 : 0.5,
    door: [0.285 * tall, 0.42 * tall, 0.58 * tall],
  };
}

/** A room: where it begins on the page, how tall its words are, and how long the walk is to the next. */
export interface Room {
  top: number;
  high: number;
  walk: number;
}

/** How far the walk has come, in rooms. steps: from one room to the next at once, with nothing between, for whoever asked for less motion. */
export function comeTo(
  rooms: readonly Room[],
  y: number,
  H: number,
  steps: boolean
): number {
  const last = rooms.length - 1;
  for (let i = last; i > 0; i--) if (y >= rooms[i].top) return within(i);
  return within(0);

  function within(i: number): number {
    const { top, high, walk } = rooms[i];
    if (steps) return y > top + high * 0.55 && i < last ? i + 1 : i;
    const long = i === last ? walk - H * 0.3 : walk;
    // A breath of standing still at each end, so there is always somewhere to stop and read.
    return (
      i + smooth(0.1, i === last ? 1 : 0.94, (y - (top + high - H)) / long)
    );
  }
}
