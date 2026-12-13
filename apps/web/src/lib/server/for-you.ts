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
import type {
  ForYouContinue,
  ForYouData,
  ForYouNewSince,
  ForYouPiece,
  ForYouRead,
  ForYouStanding,
} from '$lib/for-you/types';
import { newSinceFrom, startPickOf, yearSaving } from '$lib/for-you/yours';
import { logger } from '$lib/observability';
import {
  isInProgress,
  selectContinueWatching,
} from '$lib/utils/continue-watching';
import type { createServerApi } from './api';

type Api = ReturnType<typeof createServerApi>;

export interface ForYouInput {
  api: Api;
  org: { id: string; slug: string };
  cookies: Cookies;
  /** The request's time, a parameter so the day boundaries are testable. */
  now: Date;
}

/** The catalogue window the page draws from: the public list's largest page. */
const CATALOGUE_LIMIT = 50;
/** New since: one row, twelve at most. */
const NEW_SINCE_LIMIT = 12;
/**
 * Continue's pool: the worker's largest page. It orders by when a piece was
 * acquired, not last played, so a smaller pool could miss a piece played
 * recently but acquired long ago (as `getContinueWatching`).
 */
const CONTINUE_POOL = 100;
/** Continue's slider: the most recently played, the rest in Your library. */
export const FOR_YOU_CONTINUE_LIMIT = 20;
/** Org roles on the team itself (a subscriber's role is the membership). */
const TEAM_ROLES: ReadonlySet<string> = new Set(['owner', 'admin', 'creator']);

/** Start a read inside a promise, so even a throw before it is sent rejects. */
const start = <T>(send: () => Promise<T>) => Promise.resolve().then(send);

/** Settle a streamed read where it is made: `{ ok }`, never a rejection. */
function settle<T>(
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

/** Where this person stands with the org: the welcome's lines. */
async function readStanding(api: Api, orgId: string): Promise<ForYouStanding> {
  // The subscription and the membership decide which welcome it is, so a
  // failure of either fails the standing (a member must never be offered a
  // membership). Following only words it, and the plans only price the offer.
  const [current, membership, following, tiers] = await Promise.all([
    start(() => api.subscription.getCurrent(orgId)),
    start(() => api.org.getMyMembership(orgId)),
    start(() => api.org.isFollowing(orgId))
      .then((r) => r?.following === true)
      .catch(() => false),
    start(() => api.tiers.list(orgId)).catch(() => []),
  ]);

  if (current && subscriptionStatusGrantsAccess(current.status)) {
    const yearly = current.billingInterval === 'year';
    return {
      kind: 'member',
      tierName: current.tier.name,
      periodEnd: current.currentPeriodEnd ?? null,
      ending: !!current.cancelAtPeriodEnd,
      yearly,
      saving: yearly
        ? null
        : yearSaving(current.tier.priceMonthly, current.tier.priceAnnual),
    };
  }
  if (
    membership?.role &&
    membership.status === 'active' &&
    TEAM_ROLES.has(membership.role)
  ) {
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

/**
 * Record the visit (3.1's route), then read what came in since: the public
 * list, strictly after `since` (3.5; that read skips the KV cache).
 */
async function readNewSince(
  api: Api,
  orgId: string,
  now: Date
): Promise<ForYouNewSince> {
  const visit = await api.account.recordOrgVisit(orgId);
  const { from, first } = newSinceFrom(visit?.sinceAt ?? null, now);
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

export async function loadForYou({
  api,
  org,
  now,
}: ForYouInput): Promise<ForYouData> {
  // Streamed: fired first, so they run beside the awaited catalogue.
  const yours: ForYouData['yours'] = {
    standing: settle('standing', org.id, () => readStanding(api, org.id)),
    continue: settle('continue', org.id, () => readContinue(api, org.id)),
    portals: settle('portals', org.id, () =>
      api.access.listEnrolledJourneys(org.id)
    ),
    newSince: settle('new-since', org.id, () => readNewSince(api, org.id, now)),
  };

  const catalogue = await readCatalogue(api, org.id);

  return {
    yours,
    startPick: startPickOf(catalogue),
    now: now.toISOString(),
  };
}
