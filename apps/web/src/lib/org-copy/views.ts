/**
 * Each local-first place's data, drawn from the org's sets (Org Home part
 * 10.10, Codex-4mxee.10.10): the same shape each place's server load handed
 * its page, so the page draws exactly as before. Watch, Listen and Read's is
 * `kindViewOf` (`./sets`, part 10.9).
 *
 * A set the place's first page drew from is read `now`; one it streamed is
 * read `later` (`./place-sets`), so the first page streams it as before and
 * a move draws it at once. A part that is missing is a failed read, never an
 * empty one: its box stays and says so.
 */
import type {
  ForYouAccess,
  ForYouPortal,
  ForYouRead,
} from '$lib/for-you/types';
import type { Piece } from '$lib/kinds/filters';
import type { PortalsPageData } from '$lib/portals/page';
import { placeOf, type YouPageData } from '$lib/you/place';
import type { PlaceSets } from './place-sets';
import {
  type OrgCatalogue,
  type OrgStanding,
  PORTALS_PAGE_LIMIT,
} from './sets';

const FAILED: ForYouRead<never> = { ok: false };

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

/** Portals (Codex-4mxee.10.4): the org's portals now; yours and what opens the cards later. */
export function portalsPageOf(
  sets: PlaceSets,
  following?: boolean
): PortalsPageData {
  const portals = sets.now('catalogue')?.portals ?? FAILED;
  return {
    portals,
    atCap: portals.ok && portals.value.length >= PORTALS_PAGE_LIMIT,
    yours: sets
      .later('activity')
      .then(
        (activity): ForYouRead<ForYouPortal[]> => activity?.yours ?? FAILED
      ),
    access: sets
      .later('standing')
      .then((standing) => accessOf(standing, following)),
  };
}

/** Every published piece of the org's, from each kind's list; null when a kind was not read. */
export function piecesOf(catalogue: OrgCatalogue | undefined): Piece[] | null {
  if (!catalogue) return null;
  const pieces: Piece[] = [];
  for (const read of Object.values(catalogue.kinds)) {
    if (!read.ok) return null;
    pieces.push(...read.pieces);
  }
  return pieces;
}

/**
 * You (Codex-4mxee.10.5): your place here, from your standing counted
 * against the catalogue. It stands or falls whole, as it always did: a rung
 * must never say the wrong thing (a member offered a membership, a buyer
 * asked to buy), so a missing standing, kind or portals list fails the
 * place. The plans only price the offer: without them it has none.
 */
export function youPageOf(
  sets: PlaceSets,
  following?: boolean
): YouPageData & { ownIcon: boolean } {
  const catalogue = sets.now('catalogue');
  const standing = sets.now('standing');
  const pieces = piecesOf(catalogue);
  const portals = catalogue?.portals;
  const ownIcon = catalogue?.appIcon === true;
  if (!standing?.ok || !pieces || !portals?.ok) {
    return { place: FAILED, ownIcon };
  }
  const { membership, team, bought } = standing.value;
  return {
    place: {
      ok: true,
      value: placeOf({
        following: following ?? standing.value.following,
        member: !!membership,
        membership: membership
          ? {
              status: membership.status,
              cancelAtPeriodEnd: membership.cancelAtPeriodEnd,
              currentPeriodEnd: membership.currentPeriodEnd,
            }
          : null,
        team,
        tiers: catalogue?.plans?.ok ? catalogue.plans.value : [],
        bought,
        pieces,
        portals: portals.value,
      }),
    },
    ownIcon,
  };
}
