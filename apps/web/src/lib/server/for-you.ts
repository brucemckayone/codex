/**
 * For you's reads of the person's own half (Org Home epic 5, Codex-4mxee.5):
 * who they are here, what they bought, their portals with their paths, and
 * the visit New since counts from.
 *
 * Since part 10.10 (Codex-4mxee.10.10) For you itself is drawn in the
 * browser from the org's sets (`$lib/org-copy/views/for-you` `forYouPageOf`), and
 * the page's load reads nothing for it. These readers serve the sets
 * (`./org-sets`, the standing and the activity), the cards' access
 * (`./kind-view`) and Your membership (`./membership-page`).
 *
 * Reads go through `createServerApi` rather than the remote functions: a
 * remote query's SSR result is serialised into the page whatever the load
 * returns (apps/web CLAUDE.md), and these are this person's own reads.
 * Every streamed read settles to `{ ok }` where it is made (`settle`), so
 * none can reject unhandled, and a failure is never mistaken for an empty
 * answer.
 */
import { subscriptionStatusGrantsAccess } from '@codex/constants';
import { portalPathOf } from '$lib/for-you/portal-path';
import type {
  ForYouAccess,
  ForYouPortal,
  ForYouRead,
} from '$lib/for-you/types';
import { newSinceFrom, portalsInOrder } from '$lib/for-you/yours';
import { logger } from '$lib/observability';
import type { createServerApi } from './api';

type Api = ReturnType<typeof createServerApi>;

/** The purchases read's largest page: a person's bought pieces. */
const PURCHASES_LIMIT = 100;
/**
 * Continue's pool: the worker's largest page. It orders by when a piece was
 * acquired, not last played, so a smaller pool could miss a piece played
 * recently but acquired long ago (as `getContinueWatching`).
 */
export const CONTINUE_POOL = 100;
/**
 * Your portal's paths (stages and next practice): one dashboard read per
 * portal, for the first four in Your portal's order (the sidebar's four
 * too). The rest show their card without stages.
 */
export const FOR_YOU_PATHS_LIMIT = 4;
/** Org roles on the team itself (a subscriber's role is the membership). */
const TEAM_ROLES: ReadonlySet<string> = new Set(['owner', 'admin', 'creator']);

/** Start a read inside a promise, so even a throw before it is sent rejects. */
const start = <T>(send: () => Promise<T>) => Promise.resolve().then(send);

/** Settle a streamed read where it is made: `{ ok }`, never a rejection. */
export function settle<T>(
  part: string,
  orgId: string,
  read: () => Promise<T>
): Promise<ForYouRead<T>> {
  return start(read).then(
    (value) => ({ ok: true as const, value }),
    (error: unknown) => {
      logger.warn('For you: a part was not read', {
        part,
        orgId,
        error: error instanceof Error ? error.message : String(error),
      });
      return { ok: false as const };
    }
  );
}

/**
 * The reads the standing and the access both draw from: made once. The plans
 * only price the welcome's offer, so the access alone (`readCardAccess`)
 * leaves them out. The You page (Codex-4mxee.10.5) reads it too.
 */
export async function readViewer(api: Api, orgId: string, withTiers = true) {
  // The subscription and the membership decide which welcome it is, so a
  // failure of either fails the standing (a member must never be offered a
  // membership). So does a failed follow read: the standing hydrates the
  // browser's follow store, which must never take a guess. The plans only
  // price the offer.
  const [current, membership, following, tiers] = await Promise.all([
    start(() => api.subscription.getCurrent(orgId)),
    start(() => api.org.getMyMembership(orgId)),
    start(() => api.org.isFollowing(orgId)).then((r) => r?.following === true),
    withTiers
      ? start(() => api.tiers.list(orgId)).catch(() => [])
      : Promise.resolve([]),
  ]);
  const member =
    current && subscriptionStatusGrantsAccess(current.status) ? current : null;
  const team =
    !!membership?.role &&
    membership.status === 'active' &&
    TEAM_ROLES.has(membership.role);
  return { member, team, following, tiers };
}
export type Viewer = Awaited<ReturnType<typeof readViewer>>;

/**
 * What this person bought, from their purchases (any org's): the pieces'
 * ids and the portals' course ids, so a card never prices either
 * (Codex-4mxee.6).
 */
export async function readBought(api: Api): Promise<string[]> {
  const purchases = await api.account.getPurchaseHistory(
    new URLSearchParams({ status: 'completed', limit: String(PURCHASES_LIMIT) })
  );
  return (purchases?.items ?? []).flatMap((purchase) =>
    purchase.contentId
      ? [purchase.contentId]
      : purchase.courseId
        ? [purchase.courseId]
        : []
  );
}

/** What opens the cards for this person (5.4): a label, never a gate. */
export function accessOf(
  viewer: Viewer,
  bought: string[],
  inPortals: string[]
): ForYouAccess {
  return {
    team: viewer.team,
    tierId: viewer.member?.tier.id ?? null,
    following: viewer.following,
    bought,
    inPortals,
  };
}

/**
 * What opens the cards, alone (Codex-4mxee.6: the kind views and a topic's
 * page say what each card takes, and filter by it). All or nothing, as For
 * you's: a card must never price what was bought or what a portal of theirs
 * opens, nor say Members to a member.
 */
export async function readCardAccess(
  api: Api,
  orgId: string
): Promise<ForYouAccess> {
  const [viewer, bought, inPortals] = await Promise.all([
    readViewer(api, orgId, false),
    readBought(api),
    api.access.listPiecesOpenedByPortals(orgId),
  ]);
  return accessOf(viewer, bought, inPortals);
}

/**
 * One portal's path, or why there is none (the card stays, and says so): a
 * null dashboard is the worker's answer that it no longer opens for them.
 */
async function readPath(
  api: Api,
  orgId: string,
  courseId: string
): Promise<Pick<ForYouPortal, 'path' | 'noPath'>> {
  try {
    const dashboard = await api.access.courseDashboard(courseId);
    return dashboard
      ? { path: portalPathOf(dashboard) }
      : { path: null, noPath: 'closed' };
  } catch (error) {
    logger.warn('For you: a portal path was not read', {
      orgId,
      courseId,
      error: error instanceof Error ? error.message : String(error),
    });
    return { path: null, noPath: 'failed' };
  }
}

/**
 * Your portal: the portals this person is in here, each with its path
 * (prototype H's path card: stages, how far in each, the next practice).
 */
export async function readYourPortals(
  api: Api,
  orgId: string
): Promise<ForYouPortal[]> {
  const cards = (await api.access.listEnrolledJourneys(orgId)) ?? [];
  const pathed = new Set(
    portalsInOrder(cards)
      .slice(0, FOR_YOU_PATHS_LIMIT)
      .map((card) => card.courseId)
  );
  return Promise.all(
    cards.map(async (card) => ({
      ...card,
      ...(pathed.has(card.courseId)
        ? await readPath(api, orgId, card.courseId)
        : { path: null }),
    }))
  );
}

/**
 * Record the visit (3.1's route) and say where "since" starts. Within one
 * visit (under six hours away) it answers the same `since` every time, so
 * For you's row and the New since page (Codex-4mxee.10.5) count from the
 * same moment.
 */
export async function readVisitSince(
  api: Api,
  orgId: string,
  now: Date
): Promise<{ from: string; first: boolean }> {
  const visit = await api.account.recordOrgVisit(orgId);
  return newSinceFrom(visit?.sinceAt ?? null, now);
}
