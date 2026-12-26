/**
 * Where each stage stands on the way from the day through the dark, and how
 * its words are set. PURE: the server writes it, so nothing moves when the
 * page starts.
 */
import type { DocStage } from '$lib/portals/sales/document';
import { lowestOf } from '../arc';
import { evenLines, type Lines, wordsOf } from '../letters';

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

/** Something said large, in as many lines as let it be large. */
export function linesOf(text: string, track: number): Lines {
  const words = wordsOf(text);
  const { length } = text.trim();
  const set = (share: number) =>
    evenLines(words, Math.max(1, Math.round(Math.sqrt(length / share))), track);
  return { words, wide: set(9), tall: set(3) };
}

/** A title may take one line more on a phone, where that lets its letters be a good deal larger. */
export function titleOf(text: string, track: number): Lines {
  const set = linesOf(text, track);
  const n = set.tall.ends.length;
  const more = evenLines(set.words, n + 1, track);
  return n < 4 && more.em < 0.85 * set.tall.em ? { ...set, tall: more } : set;
}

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
