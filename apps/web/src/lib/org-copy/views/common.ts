/**
 * What the local-first places' views share (Org Home part 10.10,
 * Codex-4mxee.10.10): what opens the cards, every piece of the catalogue,
 * and the first portals For you and a topic read. Nothing here imports a
 * page's own module: what this imports, every place downloads. Each place's own view is in its own module beside this, so a page
 * downloads only its own (one module for all of them was a chunk every
 * place loaded whole: 6 kB more per place, over the owner's weight cap).
 *
 * A set the place's first page drew from is read `now`; one it streamed is
 * read `later` (`../place-sets`), so the first page streams it as before and
 * a move draws it at once. A part that is missing is a failed read, never an
 * empty one: its box stays and says so.
 */
import type { ForYouAccess, ForYouRead } from '$lib/for-you/types';
import type { Piece } from '$lib/kinds/filters';
import type { OrgCatalogue, OrgStanding } from '../sets';

export const FAILED: ForYouRead<never> = { ok: false };

/** Your standing as the cards read it; a follow pressed since it was read words them at once. */
export function accessOf(
  standing: ForYouRead<OrgStanding> | undefined,
  following?: boolean
): ForYouRead<ForYouAccess> {
  if (!standing?.ok) return FAILED;
  return following === undefined
    ? standing
    : { ok: true, value: { ...standing.value, following } };
}

/** Every published piece of the org's, from each kind's list; null when a kind was not read. */
export function piecesOf(catalogue: OrgCatalogue | undefined): Piece[] | null {
  if (!catalogue?.kinds) return null;
  const pieces: Piece[] = [];
  for (const read of Object.values(catalogue.kinds)) {
    if (!read.ok) return null;
    pieces.push(...read.pieces);
  }
  return pieces;
}

export const time = (iso: string | null) =>
  iso ? Date.parse(iso) : Number.NaN;

/** A time to sort by, newest first: one with none sorts last, as the public list's NULLS LAST. */
const sortTime = (piece: Piece) => {
  const at = time(piece.publishedAt);
  return Number.isFinite(at) ? at : Number.NEGATIVE_INFINITY;
};

/**
 * Newest first, as the public list orders them (publishedAt descending, none
 * last, then id ascending, Codex-4mxee.10.10): a uuid's lowercase text sorts
 * as Postgres sorts it. The seed publishes 11 pieces at one instant, and the
 * browser must draw them in the server's order. (Two with no date: -Infinity
 * less -Infinity is NaN, so the id.)
 */
export const newestFirst = (a: Piece, b: Piece): number =>
  sortTime(b) - sortTime(a) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

/** For you's and a topic's page read the org's first 24 portals, as their reads did. */
export const TOPIC_PORTALS = 24;
/** A topic's Carry on: the piece under way in it, and one more ("Also under way"). */
export const TOPIC_UNDER_WAY = 2;
