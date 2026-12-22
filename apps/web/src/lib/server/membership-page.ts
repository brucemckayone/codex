/**
 * Your membership, inside the org (Codex-4mxee.10.7; home-you MERGE.md U1/U2):
 * what the page's load reads. Each read once, none per row:
 *
 *   AWAITED, the plan: `GET /subscriptions/current` and the org's plans
 *     (`GET .../tiers`), both through this request's memoised reads, so the
 *     org layout's own asks of them are the same read. The page's first line
 *     and the plan card need them; neither calls Stripe.
 *   STREAMED, the portals' looks: the Portals page's own read of the org's
 *     portals (public, KV-cached), for each portal plan's cover, colours and
 *     size, joined on `courseId`.
 *
 * The card, the receipts, what was bought here and the portal plans are read
 * by the page in the browser after it draws (`$lib/membership/reads`): Stripe
 * reads that stream into boxes already drawn, and never hold the document.
 *
 * A failed plan read keeps its box and says so (never a wrong plan: a member
 * offered a membership). Nothing is cached: money reads are fresh.
 */
import type { JourneyCardView } from '@codex/shared-types';
import type { ForYouRead } from '$lib/for-you/types';
import type { MembershipPlanRead } from '$lib/membership/plan';
import { PORTALS_PAGE_LIMIT } from '$lib/org-copy/sets';
import { isPortalWorldId } from '$lib/page-builder/kit/model/ids';
import type { createServerApi } from './api';
import { settle } from './for-you';

type Api = ReturnType<typeof createServerApi>;

/** What a portal plan takes from its portal's card. */
export type PortalLook = Pick<
  JourneyCardView,
  'courseId' | 'coverImageUrl' | 'world' | 'stageCount' | 'practiceCount'
>;

export interface MembershipPageData {
  plan: ForYouRead<MembershipPlanRead>;
  looks: Promise<ForYouRead<PortalLook[]>>;
}

async function readPlan(api: Api, orgId: string): Promise<MembershipPlanRead> {
  // A failed read of the plans fails the plan: read as none, the page would
  // say no membership is on offer. `settle` logs it, and the page shows its
  // failed box with Try again.
  const [current, tiers] = await Promise.all([
    api.subscription.getCurrent(orgId),
    api.tiers.list(orgId),
  ]);
  return { current: current ?? null, tiers: tiers ?? [] };
}

async function readLooks(api: Api, orgId: string): Promise<PortalLook[]> {
  const portals = await api.access.listPublishedJourneys(orgId, {
    limit: PORTALS_PAGE_LIMIT,
  });
  return (portals ?? []).map((portal) => ({
    courseId: portal.courseId,
    coverImageUrl: portal.coverImageUrl,
    // The world the worker names, if it is one this app draws; none is Mist.
    world: isPortalWorldId(portal.world) ? portal.world : null,
    stageCount: portal.stageCount,
    practiceCount: portal.practiceCount,
  }));
}

export async function loadMembershipPage(
  api: Api,
  orgId: string
): Promise<MembershipPageData> {
  return {
    plan: await settle('membership:plan', orgId, () => readPlan(api, orgId)),
    looks: settle('membership:looks', orgId, () => readLooks(api, orgId)),
  };
}
