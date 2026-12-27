/**
 * How the page breaks a sentence into rows, and what the wall is doing at each
 * stage. PURE: the server writes the rows, so nothing moves when the page
 * starts.
 */
import type { DocStage } from '$lib/portals/sales/document';

/** The words of a text in n rows, the widest of them as narrow as it can be. */
function even(words: readonly string[], n: number): string[][] {
  const rows = Math.max(1, Math.min(n, words.length));
  let best: { width: number; all: string[][] } | null = null;
  const cut = (at: number, left: number, before: string[][]) => {
    if (left === 1) {
      const all = [...before, words.slice(at)];
      const width = Math.max(...all.map((row) => row.join(' ').length));
      if (!best || width < best.width) best = { width, all };
      return;
    }
    for (let i = at + 1; i <= words.length - left + 1; i++)
      cut(i, left - 1, [...before, words.slice(at, i)]);
  };
  cut(0, rows, []);
  return (best as { all: string[][] } | null)?.all ?? [[...words]];
}
/**
 * As {@link even}, for a text of any length: past this many words the rows are
 * filled one after another. Trying every way to cut forty words into four rows
 * would hold up the page, and a text that long is set small.
 */
const TRY_ALL = 24;
function split(text: string, n: number): string[][] {
  const words = text.trim().split(/\s+/);
  if (words.length <= TRY_ALL) return even(words, n);
  const most = text.length / n;
  const rows: string[][] = [[]];
  let width = 0;
  for (const word of words) {
    if (width > 0 && width + word.length > most && rows.length < n) {
      rows.push([]);
      width = 0;
    }
    rows.at(-1)?.push(word);
    width += word.length + 1;
  }
  return rows;
}

/** A sentence in rows: it breaks where it breathes, after a comma, and then into even parts. */
export function sentenceRows(text: string): string[][] {
  const parts: string[] = [];
  for (const part of text.trim().split(/(?<=,)\s+/)) {
    const last = parts.at(-1);
    if (last !== undefined && last.length < 5)
      parts[parts.length - 1] = `${last} ${part}`;
    else parts.push(part);
  }
  const rows = parts.flatMap((part) =>
    split(part, Math.ceil(part.length / 17))
  );
  return rows.length <= 3 ? rows : split(text, text.length <= 60 ? 3 : 4);
}

/** A name in rows for a wide screen. alone: it may stand on one row when it is short. */
export function nameRows(name: string, alone: boolean): string[][] {
  const n = name.trim().split(/\s+/).length;
  if (n <= 1 || (alone && name.length <= 16)) return split(name, 1);
  return split(name, n <= 5 ? 2 : n <= 8 ? 3 : 4);
}

/** A sentence that is longer than most is set a size down. */
export const lengthOf = (text: string): '' | 'l2' | 'l3' =>
  text.length > 80 ? 'l3' : text.length > 48 ? 'l2' : '';

export interface Fit {
  /** The widest row on a wide screen, and the widest word, for a phone. */
  wide: number;
  phone: number;
}
export const fitOf = (
  rows: readonly (readonly string[])[],
  measure: (text: string) => number
): Fit => ({
  wide: Math.max(...rows.map((row) => measure(row.join(' ')))) + 0.03,
  phone: Math.max(...rows.flat().map(measure)) + 0.03,
});

/**
 * What the wall is doing at a stage: beside you, over you (lower every time),
 * all round you, or lifting.
 */
export type Wall = 'beside' | 'over' | 'shut' | 'lifting';
type Depth = Pick<DocStage, 'depth' | 'dawn'>;

export function wallsOf(stages: readonly Depth[]): Wall[] {
  const n = stages.length;
  let deepest = 0;
  stages.forEach((stage, i) => {
    if (!stage.dawn && stage.depth >= (stages[deepest]?.depth ?? 0))
      deepest = i;
  });
  return stages.map((_, i) => {
    if (i === n - 1 && n > 1) return 'lifting';
    if (i === deepest) return 'shut';
    return i === 0 ? 'beside' : 'over';
  });
}

/** How open the wall is there, 0 to 1: how wide the light is beside what you do. */
export function opennessOf(stage: Pick<DocStage, 'depth'>, wall: Wall): number {
  if (wall === 'lifting') return 1;
  if (wall === 'shut') return 0;
  return Math.max(0.1, (1 - stage.depth) * 0.86);
}
