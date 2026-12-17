/**
 * For you: the Home's first page, read for someone inside (Org Home epic 5,
 * Codex-4mxee.5).
 *
 * The org's address picks its page from who you are (decision 3): someone who
 * follows, bought or is a member (the org layout's `inside`,
 * `$lib/server/viewer-inside`) lands on For you; everyone else keeps today's
 * landing until the Front (epic 12). The page load branches on `inside`
 * BEFORE any read, and every read For you makes starts here, so a visitor's
 * load starts none of them.
 *
 * Reads go through `createServerApi` rather than the remote functions: a
 * remote query's SSR result is serialised into the page whatever the load
 * returns (apps/web CLAUDE.md), and these are this person's own reads.
 *
 * SHELL + STREAM. The person's own half (5.2) is streamed: the welcome's
 * standing, Continue, Your portals and New since each resolve on their own
 * under their own skeleton. Every streamed read settles to `{ ok }` at the
 * point it is created, so none can reject unhandled, and a failure is never
 * mistaken for an empty answer. The org's catalogue is awaited (first paint).
 */
import { subscriptionStatusGrantsAccess } from '@codex/constants';
import type { Cookies } from '@sveltejs/kit';
import type { TopicItem } from '$lib/components/topic/topic-card.types';
import { pickId, picksKey, picksMemory, picksOf } from '$lib/for-you/org';
import { type PortalPath, portalPathOf } from '$lib/for-you/portal-path';
import type {
  ForYouAccess,
  ForYouContinue,
  ForYouData,
  ForYouNewSince,
  ForYouPiece,
  ForYouPortal,
  ForYouRead,
  ForYouStanding,
} from '$lib/for-you/types';
import {
  newSinceFrom,
  portalsInOrder,
  startPickOf,
  yearSaving,
} from '$lib/for-you/yours';
import { logger } from '$lib/observability';
import type { JourneyCardView } from '$lib/page-builder';
import {
  isInProgress,
  selectContinueWatching,
} from '$lib/utils/continue-watching';
import { formatLondonDay } from '$lib/utils/format';
import type { createServerApi } from './api';

type Api = ReturnType<typeof createServerApi>;

export interface ForYouInput {
  api: Api;
  org: { id: string; slug: string };
  cookies: Cookies;
  /** The request's address: a cookie is `secure` only over https. */
  url: URL;
  /** The request's time, a parameter so the day boundaries are testable. */
  now: Date;
}

/** The catalogue window the page draws from: the public list's largest page. */
const CATALOGUE_LIMIT = 50;
/** The purchases read's largest page: a person's bought pieces. */
const PURCHASES_LIMIT = 100;
/** Portals: the picks' and Portals to start's one read. */
const PORTALS_LIMIT = 24;
/**
 * Picked's memory of the picks it showed (Codex-4mxee.5.3): `day.key`, see
 * `picksMemory`. Host-only, so each org's site keeps its own; read by the
 * server, so Picked is in its place in the first HTML.
 */
export const PICKS_COOKIE = 'codex-fy-picks';
/** Long enough to outlast a few days away; the key, not the age, decides. */
const PICKS_COOKIE_MAX_AGE = 60 * 60 * 24 * 30;
/** New since: one row, twelve at most. */
const NEW_SINCE_LIMIT = 12;
/**
 * Continue's pool: the worker's largest page. It orders by when a piece was
 * acquired, not last played, so a smaller pool could miss a piece played
 * recently but acquired long ago (as `getContinueWatching`).
 */
export const CONTINUE_POOL = 100;
/** Continue's slider: the most recently played, the rest in Your library. */
export const FOR_YOU_CONTINUE_LIMIT = 20;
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
  // membership). Following only words it, and the plans only price the offer.
  const [current, membership, following, tiers] = await Promise.all([
    start(() => api.subscription.getCurrent(orgId)),
    start(() => api.org.getMyMembership(orgId)),
    start(() => api.org.isFollowing(orgId))
      .then((r) => r?.following === true)
      .catch(() => false),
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

/** Where this person stands with the org: the welcome's lines. */
function standingOf({
  member: current,
  team,
  following,
  tiers,
}: Viewer): ForYouStanding {
  if (current) {
    const yearly = current.billingInterval === 'year';
    return {
      kind: 'member',
      tierName: current.tier.name,
      periodEnd: current.currentPeriodEnd ?? null,
      ending: !!current.cancelAtPeriodEnd,
      due: current.status === 'past_due',
      yearly,
      saving: yearly
        ? null
        : yearSaving(current.tier.priceMonthly, current.tier.priceAnnual),
    };
  }
  if (team) {
    return { kind: 'team' };
  }
  // The cheapest plan by its monthly price, with that plan's own year.
  const cheapest = [...(tiers ?? [])].sort(
    (a, b) => a.priceMonthly - b.priceMonthly
  )[0];
  return {
    kind: 'other',
    following,
    offer: cheapest
      ? {
          monthlyCents: cheapest.priceMonthly,
          saving: yearSaving(cheapest.priceMonthly, cheapest.priceAnnual),
        }
      : null,
  };
}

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
export function accessOf(viewer: Viewer, bought: string[]): ForYouAccess {
  return {
    team: viewer.team,
    tierId: viewer.member?.tier.id ?? null,
    following: viewer.following,
    bought,
  };
}

/**
 * What opens the cards, alone (Codex-4mxee.6: the kind views and a topic's
 * page say what each card takes, and filter by it). Both or nothing, as For
 * you's: a card must never price what was bought, nor say Members to a member.
 */
export async function readCardAccess(
  api: Api,
  orgId: string
): Promise<ForYouAccess> {
  const [viewer, bought] = await Promise.all([
    readViewer(api, orgId, false),
    readBought(api),
  ]);
  return accessOf(viewer, bought);
}

/** Continue: this org's pieces under way, newest played first, and how many. */
async function readContinue(api: Api, orgId: string): Promise<ForYouContinue> {
  const library = await api.access.getUserLibrary(
    new URLSearchParams({
      filter: 'in_progress',
      limit: String(CONTINUE_POOL),
      organizationId: orgId,
    })
  );
  const rows = library?.items ?? [];
  const items = selectContinueWatching(rows, {
    limit: FOR_YOU_CONTINUE_LIMIT,
  });
  // Past the pool, the worker's count; within it, the rows truly under way.
  const total = library?.pagination?.total ?? rows.length;
  return {
    items,
    total: total > rows.length ? total : rows.filter(isInProgress).length,
  };
}

/** One portal's path; null when its dashboard is not read (the card stays). */
async function readPath(
  api: Api,
  orgId: string,
  courseId: string
): Promise<PortalPath | null> {
  try {
    const dashboard = await api.access.courseDashboard(courseId);
    return dashboard ? portalPathOf(dashboard) : null;
  } catch (error) {
    logger.warn('For you: a portal path was not read', {
      orgId,
      courseId,
      error: error instanceof Error ? error.message : String(error),
    });
    return null;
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
      path: pathed.has(card.courseId)
        ? await readPath(api, orgId, card.courseId)
        : null,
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

/**
 * Record the visit, then read what came in since: the public list, strictly
 * after `since` (3.5; that read skips the KV cache).
 */
async function readNewSince(
  api: Api,
  orgId: string,
  now: Date
): Promise<ForYouNewSince> {
  const { from, first } = await readVisitSince(api, orgId, now);
  const list = await api.content.getPublicContent(
    new URLSearchParams({
      orgId,
      sort: 'newest',
      limit: String(NEW_SINCE_LIMIT),
      publishedAfter: from,
    })
  );
  const items = list?.items ?? [];
  return { from, first, items, total: list?.pagination?.total ?? items.length };
}

/** The org's newest pieces, awaited: the page's first paint draws from them. */
async function readCatalogue(api: Api, orgId: string): Promise<ForYouPiece[]> {
  try {
    const list = await api.content.getPublicContent(
      new URLSearchParams({
        orgId,
        sort: 'newest',
        limit: String(CATALOGUE_LIMIT),
      })
    );
    return list?.items ?? [];
  } catch (error) {
    logger.warn('For you: the catalogue was not read', {
      orgId,
      error: error instanceof Error ? error.message : String(error),
    });
    return [];
  }
}

/** The org's published portals; none on a failure (the page still draws). */
async function readPortals(
  api: Api,
  orgId: string
): Promise<JourneyCardView[]> {
  try {
    return (
      (await api.access.listPublishedJourneys(orgId, {
        limit: PORTALS_LIMIT,
      })) ?? []
    );
  } catch (error) {
    logger.warn('For you: the portals were not read', {
      orgId,
      error: error instanceof Error ? error.message : String(error),
    });
    return [];
  }
}

/** The org's topics, as the topic selectors read them (no emoji). */
async function readTopics(api: Api, orgId: string): Promise<TopicItem[]> {
  const rows = await api.content.getPublicCategories(orgId);
  return (rows ?? []).map((row) => ({
    id: row.id,
    name: row.name,
    slug: row.slug,
    description: row.description,
    coverImageUrl: row.coverImageUrl,
    contentCount: row.contentCount,
  }));
}

export async function loadForYou({
  api,
  org,
  cookies,
  url,
  now,
}: ForYouInput): Promise<ForYouData> {
  // Streamed: fired first, so they run beside the awaited reads.
  const viewer = start(() => readViewer(api, org.id));
  const yours: ForYouData['yours'] = {
    standing: settle('standing', org.id, () => viewer.then(standingOf)),
    continue: settle('continue', org.id, () => readContinue(api, org.id)),
    portals: settle('portals', org.id, () => readYourPortals(api, org.id)),
    newSince: settle('new-since', org.id, () => readNewSince(api, org.id, now)),
    // Both or nothing: a card must never price what was bought, nor say
    // Members to a member.
    access: settle('access', org.id, () =>
      Promise.all([viewer, readBought(api)]).then(([v, bought]) =>
        accessOf(v, bought)
      )
    ),
  };
  const topics = settle('topics', org.id, () => readTopics(api, org.id));

  // Awaited: the first paint draws from them, and Picked's place depends on
  // them (a cookie can be set only before the response starts).
  const [catalogue, portals] = await Promise.all([
    readCatalogue(api, org.id),
    readPortals(api, org.id),
  ]);

  const picks = picksOf(portals, catalogue);
  const memory = picksMemory(
    cookies.get(PICKS_COOKIE),
    picksKey(picks.map(pickId)),
    formatLondonDay(now)
  );
  if (picks.length > 0 && memory.remember) {
    cookies.set(PICKS_COOKIE, memory.remember, {
      path: '/',
      httpOnly: true,
      sameSite: 'lax',
      secure: url.protocol === 'https:',
      maxAge: PICKS_COOKIE_MAX_AGE,
    });
  }
  const picked = new Set(picks.map(pickId));

  return {
    yours,
    startPick: startPickOf(catalogue),
    now: now.toISOString(),
    fromOrg: {
      picks,
      pickedAtFoot: picks.length > 0 && memory.foot,
      newest: catalogue.filter((piece) => !picked.has(piece.id)),
      portals,
      portalsAtCap: portals.length >= PORTALS_LIMIT,
      topics,
    },
  };
}
