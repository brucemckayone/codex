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
import type { PlanStanding } from './plan-standing';

export interface Known {
  pieces: ReadonlyMap<string, NamedPiece>;
  films: ReadonlyMap<string, PortalFilmNamed>;
  /** The pieces it can't take in: {@link leftBehind}. */
  left: ReadonlySet<string>;
  memberships: readonly PortalMembership[];
  makerIsHere: boolean;
  payoutsReady: boolean;
  spacePayoutsReady: boolean;
  plan: PlanStanding & { ready: boolean };
}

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
    left: known.left,
    // One that is hidden is sold to nobody new, so it is no way in.
    memberships: new Set(
      known.memberships.filter(({ hidden }) => !hidden).map(({ id }) => id)
    ),
    makerIsHere: known.makerIsHere,
    payoutsReady: known.payoutsReady,
    spacePayoutsReady: known.spacePayoutsReady,
    plan: known.plan,
    // No page has a field it can't do without (`PORTAL_PAGES`, `needs`).
    pageLacks: [],
  });
}
