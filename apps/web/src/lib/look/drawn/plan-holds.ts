/**
 * What a plan opens, by name and by number, from the space's own list of
 * pieces and portals: You and Membership say the same of it. A number is said
 * only when the whole list was read. Pure.
 */
import type { Piece, PieceType } from '$lib/kinds/filters';
import { type OrgCatalogue, PORTALS_PAGE_LIMIT } from '$lib/org-copy/sets';
import { piecesOf } from '$lib/org-copy/views/common';
import type { TopicPortal } from '$lib/topics/page';
import * as m from '$paraglide/messages';
import { quietLast } from './quiet';
import { numberWord } from './say';

export interface PlanHolds {
  /** The portals it opens, then the films, the recordings and the reads. */
  portals: TopicPortal[];
  pieces: Piece[];
  /** Every piece and portal of the space was read: what is counted is all of it. */
  whole: boolean;
}

/** Every piece and portal was read, none cut short. */
export const isWhole = (catalogue: OrgCatalogue | undefined): boolean =>
  !!catalogue?.kinds &&
  Object.values(catalogue.kinds).every((read) => read.ok && !read.capped) &&
  catalogue.portals?.ok === true &&
  catalogue.portals.value.length < PORTALS_PAGE_LIMIT;

/** A plan opens this piece, or this portal. */
export const isOn = (
  { includedInTierIds }: { includedInTierIds?: readonly string[] | null },
  tierId: string
) => (includedInTierIds ?? []).includes(tierId);

const KINDS: readonly PieceType[] = ['video', 'audio', 'written'];

/** What this plan opens; null when the space's pieces or portals were not read. */
export function planHolds(
  catalogue: OrgCatalogue | undefined,
  tierId: string
): PlanHolds | null {
  const pieces = piecesOf(catalogue);
  if (!pieces || !catalogue?.portals?.ok) return null;
  const on = pieces.filter((piece) => piece.isTierGated && isOn(piece, tierId));
  return {
    portals: catalogue.portals.value.filter((portal) => isOn(portal, tierId)),
    pieces: quietLast(
      KINDS.flatMap((kind) => on.filter((piece) => piece.contentType === kind))
    ),
    whole: isWhole(catalogue),
  };
}

/** Names in a sentence: "Held, Bone Deep and Skin". */
export const namesOf = (names: readonly string[]): string =>
  names.length < 2
    ? names.join('')
    : m.drawn_you_and({
        first: names.slice(0, -1).join(', '),
        last: names.at(-1) ?? '',
      });

/**
 * "four pieces and two portals", for the middle of a sentence; empty for
 * neither. `others`: beside the piece it is said of, "five other pieces".
 */
export function countedWords(
  pieces: number,
  portals: number,
  { others = false } = {}
): string {
  const words: string[] = [];
  if (pieces > 0) {
    const count = numberWord(pieces);
    const one = others ? m.drawn_step_other_one : m.drawn_you_piece_one;
    const some = others ? m.drawn_step_others : m.drawn_you_pieces;
    words.push(pieces === 1 ? one() : some({ count }));
  }
  if (portals > 0) {
    words.push(
      portals === 1
        ? m.drawn_you_portal_one()
        : m.drawn_you_portals({ count: numberWord(portals) })
    );
  }
  return namesOf(words);
}
