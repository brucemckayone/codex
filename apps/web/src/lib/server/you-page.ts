/**
 * You (Codex-4mxee.10.5; prototype H `view=you`): your place at the org and
 * your settings, for someone inside. The sidebar's foot and the phone's top
 * avatar open it.
 *
 * "Your place" is read from what already exists, nothing new: For you's
 * viewer read (the membership, the team, following, the plans), what you
 * bought, the org's published pieces (the kind views' read, page by page from
 * the KV-cached public list) and its portals.
 *
 * AWAITED: the rungs are the page's first part, and a rung must never say the
 * wrong thing (a member offered a membership, a buyer asked to buy), so the
 * reads stand or fall together: settled to `{ ok }` where they are made, a
 * failure keeps the box and says so. The page is this person's, never shared.
 */

import { PORTALS_PAGE_LIMIT } from '$lib/org-copy/sets';
import { placeOf, type YouPageData, type YouPlace } from '$lib/you/place';
import type { createServerApi } from './api';
import { readBought, readViewer, settle } from './for-you';
import { readEveryPiece } from './kind-view';

type Api = ReturnType<typeof createServerApi>;

async function readPlace(api: Api, orgId: string): Promise<YouPlace> {
  const [viewer, bought, catalogue, portals] = await Promise.all([
    readViewer(api, orgId),
    readBought(api),
    readEveryPiece(api, { orgId }),
    api.access.listPublishedJourneys(orgId, { limit: PORTALS_PAGE_LIMIT }),
  ]);
  return placeOf({
    following: viewer.following,
    member: viewer.member !== null,
    membership: viewer.member
      ? {
          status: viewer.member.status,
          cancelAtPeriodEnd: !!viewer.member.cancelAtPeriodEnd,
          currentPeriodEnd: viewer.member.currentPeriodEnd ?? null,
        }
      : null,
    team: viewer.team,
    tiers: viewer.tiers ?? [],
    bought,
    pieces: catalogue.pieces,
    portals: portals ?? [],
  });
}

export async function loadYouPage(
  api: Api,
  orgId: string
): Promise<YouPageData> {
  return {
    place: await settle('you-page:place', orgId, () => readPlace(api, orgId)),
  };
}
