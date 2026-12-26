/**
 * How far the frame has drawn in as the page is scrolled: 0 is open, 1 is
 * drawn in to its smallest. It goes as the page goes, exactly as far, and
 * settles to the nearer end when they let go. Arithmetic only; what listens
 * and what is moved is in `draw-in.svelte.ts`.
 */

/** So many pixels of scrolling take it from open to drawn in. */
export const RUN = 84;
/** This near the top it is open, whichever way they were going. */
export const TOP = 40;

const clamp = (x: number) => Math.min(1, Math.max(0, x));

export interface Scrolled {
  /** How far drawn in it was. */
  p: number;
  /** Where the page is now, and how far it has just moved. */
  y: number;
  dy: number;
  /** Less movement: it changes at once, or not at all. */
  still?: boolean;
}

export function drawnTo({ p, y, dy, still = false }: Scrolled): number {
  if (still) {
    if (dy > 0) return y > TOP ? 1 : p;
    return dy < 0 ? 0 : p;
  }
  // Never further in than the page is down: at the very top it is open.
  return Math.min(clamp(y / RUN), clamp(p + dy / RUN));
}

/**
 * A bar that is part of the page (`../visit/Start`) goes with it: so much of
 * it has gone, 0 to 1. As far as `drawnTo` lets it be drawn in.
 */
export const goneWith = (y: number): number => clamp(y / RUN);

/** More of it shows than the page would have left: it has come back over it. */
export const isBack = (p: number, y: number): boolean => p < goneWith(y) - 0.01;

/** The end it rests at when they let go, leaning the way they were going. */
export function restAt(p: number, direction: number, y: number): 0 | 1 {
  return p + Math.sign(direction) * 0.25 >= 0.5 && y > TOP ? 1 : 0;
}

/** One step of the spring that takes it there. */
export function spring(
  x: number,
  v: number,
  to: number,
  dt: number
): { x: number; v: number; done: boolean } {
  const speed = v + (-320 * (x - to) - 30 * v) * dt;
  const at = x + speed * dt;
  const done = Math.abs(at - to) < 0.004 && Math.abs(speed) < 0.05;
  return { x: done ? to : clamp(at), v: speed, done };
}
