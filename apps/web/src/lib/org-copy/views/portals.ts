/** Portals (Codex-4mxee.10.4), from the org's sets: see `./common`. */
import type { ForYouPortal, ForYouRead } from '$lib/for-you/types';
import type { PortalsPageData } from '$lib/portals/page';
import type { PlaceSets } from '../place-sets';
import { PORTALS_PAGE_LIMIT } from '../sets';
import { accessOf, FAILED } from './common';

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
