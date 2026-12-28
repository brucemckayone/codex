/** What a portal still needs, from this side's own rows. */
import type {
  PortalDoc,
  PortalFilmNamed,
  PortalMembership,
  PortalNeed,
} from '@codex/shared-types';
import { portalNeeds } from '@codex/validation/pure';
import { filmsOf, piecesOf } from './document';
import type { NamedPiece } from './pieces';

export interface Known {
  pieces: ReadonlyMap<string, NamedPiece>;
  films: ReadonlyMap<string, PortalFilmNamed>;
  memberships: readonly PortalMembership[];
  payoutsReady: boolean;
}

/** Without what its page can't do without: only the web knows the pages. */
export function needsOf(doc: PortalDoc, known: Known): PortalNeed[] {
  const pieces = piecesOf(doc).filter(
    (id) => known.pieces.get(id)?.gone === false
  );
  return portalNeeds(doc, {
    there: new Set([
      ...pieces,
      ...filmsOf(doc).filter((id) => known.films.get(id)?.gone === false),
    ]),
    open: new Set(pieces.filter((id) => known.pieces.get(id)?.published)),
    // One that is hidden is sold to nobody new, so it is no way in.
    memberships: new Set(
      known.memberships.filter(({ hidden }) => !hidden).map(({ id }) => id)
    ),
    payoutsReady: known.payoutsReady,
    pageLacks: [],
  });
}
