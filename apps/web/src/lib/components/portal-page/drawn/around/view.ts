/**
 * What the page asks of whatever paints it. `ground.ts` paints with WebGL,
 * `plain.ts` with a flat canvas where there is none; the page does not know
 * which it is talking to.
 */
import type { Sun, World } from './light';

/** A photograph lying on the ground. */
export interface Photograph {
  src: string;
  /** Left, top, right, bottom: the part of the screen it fills, about the middle. */
  box: readonly [number, number, number, number];
  /** How much of the light reaches it. */
  light: number;
}
export interface AroundView {
  /** How wide the page is, how tall the ground, how tall the screen while a phone's own bars are in the way: everything is measured from the middle of that. */
  size(width: number, full: number, screen: number, sharp: number): void;
  /** Asks for a photograph; `come` runs when it is there. One that does not come is as if there were none. */
  picture(src: string, come: () => void): void;
  draw(world: World, sun: Sun, photograph: Photograph | null): void;
  destroy(): void;
}

/** Where a picture lies so that it fills its box: the middle of it, and how large. */
export function lie(
  width: number,
  height: number,
  [l, t, r, b]: Photograph['box']
): { x: number; y: number; scale: number } {
  return {
    x: (l + r) / 2,
    y: (t + b) / 2,
    scale: Math.max((r - l) / width, (b - t) / height),
  };
}
