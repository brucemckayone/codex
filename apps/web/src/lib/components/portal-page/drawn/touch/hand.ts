/**
 * A hand on the wall. The opening nearest to it breaks towards it, and stops
 * short of any small words in the way; on the open place itself, the nearest
 * edge draws back a little. There is never a second hole.
 *
 * In the dark, a hand that rests brings the wall up; nobody has to touch it,
 * because it also comes up for someone who only stops there, or reads on.
 */
import type { HandAt } from '../hands';
import type { Layout, Place } from './measure';
import type { Scene } from './scene';
import { type Edge, smooth } from './shape';

/** Where a hand is. For a thumb the wall gives way a little above it, so it can be seen. */
export interface Hand extends HandAt {
  /** Put there with the button in the dark: it stays until it is taken away. */
  stuck?: boolean;
}

/** Where the wall would give way, and how it goes there. */
export interface Wish {
  el: HTMLElement;
  side: Edge;
  at: number;
  w: number;
  amt: number;
  slow?: boolean;
  /** It is still waiting for time to pass. */
  waits?: boolean;
}

export function towards(
  L: Layout,
  scene: Scene,
  hand: Hand,
  y: number
): Wish | null {
  const { W, H, phone } = L;
  const X = hand.x;
  const Y = hand.y + y - (hand.touch ? 58 : 0);
  if (L.lines.some((r) => Y > r.t - 6 && Y < r.b + 6)) return null;
  interface Near {
    o: Place;
    side: Edge;
    /** How far outside the opening the hand is; less than nothing when it is on the open place. */
    gap: number;
    edge: number;
  }
  let best: Near | null = null;
  for (const [o, c] of scene.current) {
    if (o.kind === 'lifting' || o.kind === 'shut') continue;
    const edges: Near[] = [];
    if (o.level)
      edges.push(
        { o, side: 0, gap: c.t - Y, edge: c.t },
        { o, side: 3, gap: Y - c.b, edge: c.b }
      );
    else {
      if (Y > c.b + (o.side ? H : H * 0.2)) continue;
      const [l, r] = o.side ? o.side(Y) : [c.l + (c.dx ?? 0), c.r];
      if (l > -o.amp) edges.push({ o, side: 1, gap: l - X, edge: l });
      if (r < W + o.amp) edges.push({ o, side: 2, gap: X - r, edge: r });
      if (o.side && c.b < y + H)
        edges.push({ o, side: 3, gap: Y - c.b, edge: c.b });
    }
    const outside = edges
      .filter((e) => e.gap > 0)
      .sort((a, b) => a.gap - b.gap)[0];
    const pick = outside ?? edges.sort((a, b) => b.gap - a.gap)[0];
    if (pick && (!best || Math.max(pick.gap, 0) < Math.max(best.gap, 0)))
      best = pick;
  }
  if (!best) return null;
  const { o, side, gap, edge } = best;
  const upright = side === 1 || side === 2;
  const at = upright ? Y : X;
  let amt =
    gap > 0
      ? Math.min(
          Math.max(gap + 14, phone ? 56 : 70),
          upright ? W * 0.48 : H * 0.34
        )
      : (phone ? 44 : 58) * Math.max(0.35, 1 + gap / (W * 0.4));
  const w = (upright ? (phone ? 62 : 84) : phone ? 70 : 130) + 0.2 * amt;
  const lip = o.amp * 1.15 + 16;
  for (const b of L.blocks) {
    const [from, to] = upright ? [b.t, b.b] : [b.l, b.r];
    if (to < at - w * 1.75 || from > at + w) continue;
    const room = {
      0: edge - b.b,
      1: edge - b.r,
      2: b.l - edge,
      3: b.t - edge,
    }[side];
    if (room > -20) amt = Math.min(amt, Math.max(0, room - lip));
  }
  return { el: o.el, side, at, w, amt };
}

/** The dark, when this hand is in it. */
export function darkUnder(
  L: Layout,
  scene: Scene,
  hand: Hand,
  y: number
): Place | null {
  const o = L.places.find((place) => place.kind === 'shut');
  const h = hand.y + y;
  return o &&
    scene.current.has(o) &&
    h > o.home.t - L.H * 0.05 &&
    h < o.t + L.H * 0.36
    ? o
    : null;
}

/** For how long a hand has to rest before the wall is all the way up. */
const RISEN = 4600;

/** Rest a hand there and stay, and the wall comes up: first where the hand is, and then the light runs along the ground from there to the tree. It hardly moves for a hand that hurries. held: for how long it has been still. */
export function rise(
  L: Layout,
  o: Place,
  hand: Hand,
  held: number,
  still: boolean
): Wish {
  const { W, phone } = L;
  const k = still ? 1 : 0.14 + 0.86 * smooth(300, RISEN, held);
  const off = L.tree.x * W - hand.x;
  const go = still ? 1 : smooth(900, 4300, held);
  return {
    el: o.el,
    side: 0,
    at: hand.x + off * go,
    w:
      W * (phone ? 0.3 + 0.2 * k : 0.13 + 0.12 * k) + Math.abs(off) * 0.42 * go,
    amt: o.lift * k,
    slow: true,
    waits: !still && held < RISEN,
  };
}

/** Nobody has to touch it. It comes up over the tree for someone who only stops and stays, and a little for someone who only reads on. rested: for how long the page has been still. */
export function itself(
  L: Layout,
  scene: Scene,
  y: number,
  rested: number,
  still: boolean
): Wish | null {
  const { W, H, phone } = L;
  const o = L.places.find((place) => place.kind === 'shut');
  if (
    !o ||
    !scene.current.has(o) ||
    y < o.home.t - H * 0.3 ||
    y > o.home.t + H * 0.95
  )
    return null;
  const here = y > o.home.t - H * 0.16;
  const reading = L.sights.has(o.id)
    ? smooth(o.home.t + H * 0.02, o.home.t + H * 0.26, y)
    : 0.72 * smooth(o.home.t + H * 0.04, o.home.t + H * 0.42, y);
  const k = still
    ? 0.8
    : Math.max(reading, here ? 0.8 * smooth(1500, 6200, rested) : 0);
  return {
    el: o.el,
    side: 0,
    at: W * L.tree.x,
    w: W * (phone ? 0.34 + 0.14 * k : 0.12 + 0.1 * k),
    amt: o.lift * k,
    slow: true,
    waits: here && !still && rested < 6400,
  };
}
