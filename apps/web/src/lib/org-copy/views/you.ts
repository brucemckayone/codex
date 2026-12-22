/** You (Codex-4mxee.10.5), from the org's sets: see `./common`. */
import { placeOf, type YouPageData } from '$lib/you/place';
import type { PlaceSets } from '../place-sets';
import { FAILED, piecesOf } from './common';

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
