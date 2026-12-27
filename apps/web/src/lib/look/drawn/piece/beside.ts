/**
 * What goes with a piece: the one good thing after it, which is the next
 * practice where it is in a portal of theirs, and more in its topic.
 */
import type { ForYouPortal } from '$lib/for-you/types';
import { wayBackOf } from '$lib/for-you/way-back';
import type { PracticeContentType } from '$lib/journeys/types';
import type { Piece } from '$lib/kinds/filters';
import { startPracticeHref } from '$lib/portals/inside/start';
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

export interface NextPractice {
  id: string;
  title: string;
  kind: PracticeContentType;
  seconds: number | null;
  /** The portal's name. */
  portal: string;
  /** Inside the portal, at that practice. */
  href: string;
}

/**
 * The next practice still to do after this one, in a portal of theirs that it
 * is part of. Only what follows it: one left behind is the portal's own to
 * say. Null where it is in none, or nothing follows.
 */
export function nextInPortal(
  yours: readonly ForYouPortal[],
  contentId: string
): NextPractice | null {
  for (const card of yours) {
    // Closed to them now: it says so on its own pages, and nothing leads in.
    if (!card.path || wayBackOf(card)) continue;
    const list = card.path.stages.flatMap(({ practices }) => practices);
    const here = list.find((practice) => practice.contentId === contentId);
    const next =
      here && list.find(({ n, state }) => n > here.n && state !== 'done');
    if (!next) continue;
    return {
      id: next.contentId,
      title: next.title,
      kind: next.contentType,
      seconds: next.seconds,
      portal: card.title,
      href: startPracticeHref(card, next),
    };
  }
  return null;
}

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
