/**
 * What the page asks of whatever paints the slabs. `ground.ts` paints with
 * WebGL, `plain.ts` with a flat canvas where there is none; the page does not
 * know which it is talking to.
 */
import type { Shape, Two } from './slabs';

/** A light of the practices' own on a slab. */
export interface Lit {
  /** Which way it lies: across from the left, down from the top, or up from the foot. */
  way: 0 | 1 | 2;
  /** Where it begins, across. */
  start?: number;
  hue: number;
  power: number;
  /** How far it gets at each place. */
  at: readonly Two[];
}
/** The stone's shadow, thrown a long way along the slab: where it starts, how high, how far it goes, how thick it is. */
export type Cast = readonly [number, number, number, number];

/** How a slab looks. */
export interface Skin {
  tone: number;
  picture?: string | null;
  strong?: number;
  /** How wide the space for the photograph is, in pixels; or in screens' heights, where its light goes all the way. */
  wide?: number;
  space?: number;
  /** Where it fades towards the foot, and over what height. */
  fade?: Two;
  lit?: Lit;
  cast?: readonly Cast[];
  /** The light goes all the way along it. */
  turn?: boolean;
  /** How much of it stands in nothing but light. */
  full?: number;
  /** What the stone in its gap sees of it, where that is not its tone. */
  shines?: number;
}
/** One shape with how it looks: the slab it is of, and the one before. */
export interface Painted {
  shape: Shape;
  skin: Skin;
  before: Skin;
  /** The gap's own light, now. */
  hue: number;
  power: number;
}
export interface Frame {
  W: number;
  H: number;
  /** How tall the ground is, with what a phone's own bars may hide. */
  L: number;
  F: number;
  /** Where the eye looks, and how it is turned: the stone turns as you pass it. */
  vx: number;
  turned: number;
}
export interface BetweenView {
  size(width: number, high: number, sharp: number): void;
  /** Asks for a photograph; `come` runs when it is there. One that does not come is as if there were none. */
  picture(src: string, come: () => void): void;
  /** When it came, or null. */
  since(src: string): number | null;
  /** seen: how much of each photograph is there. */
  draw(
    all: readonly Painted[],
    frame: Frame,
    seen: (src: string) => number
  ): void;
  destroy(): void;
}
