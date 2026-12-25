/**
 * The drawn For you's own choices, from the data every look is given. Pure.
 */
import type { ForYouPick } from '$lib/for-you/org';
import { pieceKind } from '$lib/for-you/org';
import { takesOf } from '$lib/for-you/takes';
import type { ForYouAccess, ForYouPiece, ForYouRead } from '$lib/for-you/types';
import type { JourneyCardView } from '$lib/page-builder';
import { HOLDS_NOTHING } from '../piece';
import { quietLast } from '../quiet';

/** How many of each: a taste, then a way to the rest. */
export const CARRY_SHOWN = 12;
export const NEW_SHOWN = 4;
export const TOPICS_SHOWN = 6;
export const GATES_SHOWN = 4;
const BEGIN_SHOWN = 3;

/**
 * Something to begin with, for someone who has nothing under way: a film, a
 * recording and a read that are open to them, the newest of each, topped up
 * with the newest of any kind. Never what they have finished. With what they
 * hold not read, only what is free to everyone.
 */
export function beginWith(
  newest: readonly ForYouPiece[],
  access: ForYouRead<ForYouAccess>,
  finished: ReadonlySet<string>
): ForYouPiece[] {
  const holds = access.ok ? access.value : HOLDS_NOTHING;
  const open = quietLast(
    newest.filter((piece) => {
      const takes = takesOf(piece, holds).kind;
      return (
        (takes === 'open' || takes === 'bought') && !finished.has(piece.id)
      );
    })
  );
  const first = (['video', 'audio', 'article'] as const).flatMap(
    (kind) => open.find((piece) => pieceKind(piece) === kind) ?? []
  );
  const rest = open.filter((piece) => !first.includes(piece));
  return quietLast([...first, ...rest].slice(0, BEGIN_SHOWN));
}

/** Everything the org has, first to last: the panel's Explore. */
export const EXPLORE = '/explore';

/** The pieces to show as picked. Its picked portals lead the portals instead. */
export function pickedPieces(picks: readonly ForYouPick[]): ForYouPiece[] {
  return quietLast(
    picks.flatMap((pick) => (pick.kind === 'piece' ? [pick.piece] : []))
  );
}

/**
 * Whether the org picked any of these itself. Where it picked fewer than fill
 * the part, the newest top it up (`picksOf`): beside its own they say New, and
 * with none of its own they are the newest and nobody's pick.
 */
export const isPicked = (pieces: readonly ForYouPiece[]): boolean =>
  pieces.some((piece) => piece.featured);

/**
 * The portals somebody is not in: the org's picks first, then those open to
 * them already, then its own order.
 */
export function gatesOf(
  portals: readonly JourneyCardView[],
  picks: readonly ForYouPick[],
  yours: ReadonlySet<string>,
  isOpen: (portal: JourneyCardView) => boolean
): JourneyCardView[] {
  const picked = new Set(
    picks.flatMap((pick) =>
      pick.kind === 'portal' ? [pick.portal.pageId] : []
    )
  );
  const rank = (portal: JourneyCardView) =>
    (picked.has(portal.pageId) ? 0 : 2) + (isOpen(portal) ? 0 : 1);
  return portals
    .filter((portal) => !yours.has(portal.pageId))
    .map((portal, i) => ({ portal, i }))
    .sort((a, b) => rank(a.portal) - rank(b.portal) || a.i - b.i)
    .map(({ portal }) => portal);
}
