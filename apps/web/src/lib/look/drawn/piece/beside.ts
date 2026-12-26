/** What goes with a piece: the one good thing after it, and more in its topic. */
import type { Piece } from '$lib/kinds/filters';
import { isQuiet, quietLast } from '../quiet';

/** As many as the row holds before "All of Healing". */
export const NEAR = 8;

interface About {
  id: string;
  contentType: Piece['contentType'];
  topics: readonly string[];
}

const shared = (a: readonly string[], b: readonly string[]) =>
  a.filter((topic) => b.includes(topic)).length;

/**
 * What would be good after this: something they can open and have not
 * finished, that shares a topic with it, the same kind first among equals.
 * Null when nothing is near enough: a guess is worse than nothing.
 */
export function afterThis(
  of: About,
  pieces: readonly Piece[],
  isOpen: (piece: Piece) => boolean,
  finished: ReadonlySet<string>
): Piece | null {
  let best: Piece | null = null;
  let most = 0;
  for (const piece of pieces) {
    if (piece.id === of.id || isQuiet(piece) || finished.has(piece.id))
      continue;
    const topics = shared(piece.categorySlugs, of.topics);
    if (topics === 0 || !isOpen(piece)) continue;
    const near = topics * 2 + (piece.contentType === of.contentType ? 1 : 0);
    if (near > most) {
      best = piece;
      most = near;
    }
  }
  return best;
}

/** More in the same topic, what is open to them first, never what stands beside already. */
export function nearThis(
  of: About,
  pieces: readonly Piece[],
  isOpen: (piece: Piece) => boolean,
  beside: string | null
): Piece[] {
  const near = pieces.filter(
    (piece) =>
      piece.id !== of.id &&
      piece.id !== beside &&
      shared(piece.categorySlugs, of.topics) > 0
  );
  const open = near.filter(isOpen);
  return quietLast([
    ...open,
    ...near.filter((piece) => !open.includes(piece)),
  ]).slice(0, NEAR);
}
