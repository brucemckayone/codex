/**
 * The Portals page (Codex-4mxee.10.4; prototype H, kit/app.js `viewOne` and
 * `bodyOne` for `view=portal`): someone inside sees their own portals first
 * (Your portal, with each path), then the org's other portals; a chip shows
 * only those open to them, for members, or to buy.
 *
 * Shell + Stream: the org's portals are AWAITED (the heading's count and the
 * grid are the page); your portals and what opens the cards are streamed,
 * each settled to `{ ok }` where it is made, so neither can reject and a
 * failure is never read as "none". The page is this person's, never shared.
 */
import type { ForYouRead } from '$lib/for-you/types';
import { logger } from '$lib/observability';
import type { JourneyCardView } from '$lib/page-builder';
import type { PortalsPageData } from '$lib/portals/page';
import type { createServerApi } from './api';
import { readCardAccess, readYourPortals, settle } from './for-you';

type Api = ReturnType<typeof createServerApi>;

/** How many of the org's portals the page reads: far past any org's today. */
export const PORTALS_PAGE_LIMIT = 48;

export async function loadPortalsPage(
  api: Api,
  orgId: string
): Promise<PortalsPageData> {
  // Streamed: fired first, so they run beside the awaited read.
  const yours = settle('portals-page:yours', orgId, () =>
    readYourPortals(api, orgId)
  );
  const access = settle('portals-page:access', orgId, () =>
    readCardAccess(api, orgId)
  );
  const portals = await api.access
    .listPublishedJourneys(orgId, { limit: PORTALS_PAGE_LIMIT })
    .then(
      (value): ForYouRead<JourneyCardView[]> => ({
        ok: true,
        value: value ?? [],
      }),
      (error: unknown): ForYouRead<JourneyCardView[]> => {
        logger.warn('Portals: the portals were not read', {
          orgId,
          error: error instanceof Error ? error.message : String(error),
        });
        return { ok: false };
      }
    );
  return {
    portals,
    atCap: portals.ok && portals.value.length >= PORTALS_PAGE_LIMIT,
    yours,
    access,
  };
}
