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
import type { PortalsPageData } from '$lib/portals/page';
import type { PlaceSets } from './place-sets';
import { type OrgStanding, PORTALS_PAGE_LIMIT } from './sets';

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
