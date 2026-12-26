/**
 * Where each stage stands on the way from the day through the dark, and how
 * its words are set. PURE: the server writes it, so nothing moves when the
 * page starts.
 */
import type { DocStage } from '$lib/portals/sales/document';
import { lowestOf } from '../arc';
import { type Broken, evenLines, type Lines, wordsOf } from '../letters';

/** In the day still; on the way down; at the lowest point; and where it gets light. */
export type Kind = 'first' | 'mid' | 'low' | 'dawn';
export interface Told {
  kind: Kind;
  /** How far down it is among the middle ones, 0 to 1. */
  t: number;
}
/** With more stages than this the day lasts longer: the first few are all said in it. */
export const MANY = 6;

type Depth = Pick<DocStage, 'depth' | 'dawn'>;

export function tellStages(stages: readonly Depth[]): Told[] {
  const n = stages.length;
  const deepest = deepestOf(stages);
  const day = Math.min(n > MANY ? Math.round((n - 2) * 0.3) : 1, deepest);
  const kinds = stages.map((_, i): Kind => {
    if (n > 1 && i === n - 1) return 'dawn';
    if (i === deepest) return 'low';
    return i < day ? 'first' : 'mid';
  });
  const middle = kinds.filter((kind) => kind === 'mid').length;
  let passed = 0;
  return kinds.map((kind) => ({
    kind,
    t: kind === 'mid' && middle > 1 ? passed++ / (middle - 1) : 0,
  }));
}
/** The lowest point is never the last stage, where it gets light, unless there is only one. */
export const deepestOf = (stages: readonly Depth[]): number =>
  Math.max(0, lowestOf(stages.slice(0, Math.max(1, stages.length - 1))));

/** The share of the window's width and of its height that a large text may have, as `light.css` says. A phone's is the second. */
type Room = readonly [across: number, high: number];
export type Rooms = readonly [wide: Room, tall: Room];
export const ROOMS = {
  open: [
    [0.88, 0.55],
    [1, 0.52],
  ],
  why: [
    [0.72, 0.58],
    [1, 0.58],
  ],
  first: [
    [0.43, 0.3],
    [1, 0.27],
  ],
  low: [
    [0.5, 0.28],
    [0.8, 0.28],
  ],
  dawn: [
    [0.62, 0.42],
    [1, 0.42],
  ],
  dark: [
    [0.31, 0.21],
    [0.66, 0.21],
  ],
  sky: [
    [0.58, 0.4],
    [1, 0.25],
  ],
  guide: [
    [0.5, 0.6],
    [1, 0.6],
  ],
  came: [
    [0.84, 0.46],
    [1, 0.34],
  ],
  next: [
    [0.62, 0.15],
    [0.8, 0.2],
  ],
  got: [
    [0.86, 0.4],
    [1, 0.4],
  ],
} as const satisfies Record<string, Rooms>;
/** On the way down there is more of it at every stage. t: how far down, 0 to 1. */
export const midRoom = (t: number): Rooms => [
  [0.46 + 0.24 * t, 0.2 + 0.12 * t],
  [1, 0.24],
];

/** A window as they mostly are: between its margins, and its height. */
const WIDE = { across: 1308, high: 900 };
const TALL = { across: 350, high: 844 };
/** More lines than these are a text to be read, and not one to be seen. */
const FEW = 4;

/** Something said large, in as many lines as let it be large: one more, where its letters grow a good deal by it. */
export function linesOf(
  text: string,
  track: number,
  [wide, tall]: Rooms
): Lines {
  const words = wordsOf(text);
  const { length } = text.trim();
  const set = (share: number, [across, high]: Room, window: typeof WIDE) => {
    const size = (broken: Broken) =>
      Math.min(
        (window.across * across) / broken.em,
        (window.high * high) / broken.ends.length
      );
    const n = Math.max(1, Math.round(Math.sqrt(length / share)));
    const own = evenLines(words, n, track);
    if (own.ends.length >= FEW) return own;
    const more = evenLines(words, own.ends.length + 1, track);
    return size(more) > 1.15 * size(own) ? more : own;
  };
  return { words, wide: set(9, wide, WIDE), tall: set(3, tall, TALL) };
}

/**
 * What is smaller beside the price ("a month"), as a share of its size, and
 * the space between the two. The sheet's for a phone, where there is least
 * room.
 */
export const PER = 0.31;
export const APART = 0.19;

/**
 * What shows of lines that come one by one: all down to `at`, where one of
 * them ends. The tall letters of the next begin right under it, beside this
 * one's tails: it closes before them, or a page that comes to rest there shows
 * a row of cut-off tops. The very end of a tail comes with the next line.
 */
export const shownTo = (at: number, tall: number): string =>
  `linear-gradient(#000 ${(at + 0.02 * tall).toFixed(1)}px, transparent ${(at + 0.07 * tall).toFixed(1)}px)`;

/** How far to the right a stage stands in the overview, and how large. */
export function rowOf(
  says: string,
  i: number,
  deepest: number,
  n: number
): { x: number; z: number } {
  let x = 0;
  if (i > deepest) x = 1;
  else if (i === deepest) x = n < 3 ? 0.35 : 0.7;
  else if (deepest > 1) x = ((n > MANY ? 0.55 : 0.22) * i) / (deepest - 1);
  return { x, z: Math.max(0.52, Math.min(1, 36 / says.length)) };
}

export interface Turn {
  /** Said in the dark; said once it is light; and what is left. */
  dark: string | null;
  sky: string | null;
  rest: string | null;
}
/** What is said at the turn has to be short. */
const SHORT = 64;

/**
 * What is said while the morning comes, in the creator's own words. Two short
 * sentences: the first in the dark, the second once it is light. One: said in
 * the light. None, or long ones: the light says it alone, and every word stays
 * with the practices.
 */
export function turnOf(about: string | null): Turn {
  const said = (about?.match(/[^.!?…]+[.!?…]+["”’)]*|[^.!?…]+$/g) ?? [])
    .map((sentence) => sentence.trim())
    .filter(Boolean);
  const short = (text: string | undefined) => !!text && text.length <= SHORT;
  const from = (i: number) => said.slice(i).join(' ') || null;
  if (short(said[0]) && short(said[1]))
    return { dark: said[0], sky: said[1], rest: from(2) };
  if (short(said[0])) return { dark: null, sky: said[0], rest: from(1) };
  return { dark: null, sky: null, rest: about };
}
