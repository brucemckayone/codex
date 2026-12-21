/**
 * Is this person INSIDE the org? (Org Home epic 4, Codex-4mxee.4.2.)
 *
 * Inside means following this org, having bought from it, or being a member
 * (the owner's line, 26 November 2026); being on a portal's plan counts
 * as being a member (Codex-4mxee.14). People inside get the app's frame (the
 * sidebar, the action bar, the dock's places); everyone else keeps today's
 * pages until the Front (epic 12). The org layout's server load is the ONE
 * caller, and every page under it reads the answer as `data.inside` (epic 5's
 * For you and epic 12's Front pick their page from it).
 *
 * WHY A SERVER READ. The frame changes the page's structure (the sidebar's
 * width moves the page column), so it must be right in the first HTML: a
 * client-side guess would draw the visitor's shell and then swap it on every
 * full load. Nothing the layout already loads answers it (the follow state and
 * the subscription are browser stores; the user's `role` is the platform's,
 * not this org's), so this adds the smallest read that does: four reads that
 * already exist, in parallel, for a signed-in visitor only.
 *
 * - following: organization-api `GET /followers/me`
 * - member: organization-api `GET /members/my-membership`, any active role
 *   (a subscriber holds one too, so a subscription counts here)
 * - bought: ecom-api `GET /purchases`, this org's, completed, one row: a
 *   piece OR a portal (both kinds, purchase-history-filter.ts), a refunded
 *   one not. It read the library with accessType=purchased, and a portal's
 *   pieces carry the course's provenance there, never `purchased`, so
 *   someone who had bought only a portal was a visitor (Codex-4mxee.14).
 * - plan: ecom-api `GET /subscriptions/courses/mine`, this org's live portal
 *   plans, one row. A portal's plan is a course subscription and writes no
 *   membership, so the member signal never saw it.
 *
 * A READ THAT FAILS IS UNKNOWN, AND UNKNOWN COUNTS AS INSIDE (Codex-4mxee.10.8).
 * It used to read as "not that signal", on the view that the visitor's frame
 * was the safe one. It is not safe for someone inside: on 2026-12-16 the `api`
 * rate limit (100 a minute per person per worker) refused a follower's
 * organization-api reads for a minute, the gate read them as a visitor, and
 * every place 303'd them to Explore or `/`. The other way round costs nothing:
 * `inside` only picks the page's structure, never what a person may open
 * (each worker checks that on every read, scoped to the person), so a
 * signed-in visitor whose read failed sees the inside pages, with the parts
 * that failed saying so. Only four answered noes make a visitor; someone
 * signed out is never read and never inside.
 */
import { logger } from '$lib/observability';
import type { createServerApi } from './api';

type Api = ReturnType<typeof createServerApi>;

/** Each signal as read: `null` when the read failed (unknown, not "no"). */
export interface InsideSignals {
  following: boolean | null;
  member: boolean | null;
  bought: boolean | null;
  /** On one of this org's portal plans (a course subscription). */
  plan: boolean | null;
}

/**
 * The owner's line: any one of the four. A signal not read counts as inside,
 * since it may be the one that holds (see the file's note).
 */
export function isInside(signals: InsideSignals): boolean {
  const { following, member, bought, plan } = signals;
  return [following, member, bought, plan].some((signal) => signal !== false);
}

function failed(signal: keyof InsideSignals, orgId: string) {
  return (err: unknown) => {
    logger.warn('Org layout: inside signal not read', {
      signal,
      orgId,
      error: err instanceof Error ? err.message : String(err),
    });
    return null;
  };
}

/** Each signal's read, started at once; none rejects (a failure is `null`). */
function startInsideSignals(
  api: Pick<Api, 'org' | 'account' | 'subscription'>,
  orgId: string
): { [K in keyof InsideSignals]: Promise<boolean | null> } {
  // One row is the answer: is there any? Both lists are the person's own.
  const purchases = new URLSearchParams({
    organizationId: orgId,
    status: 'completed',
    limit: '1',
  });
  const plans = new URLSearchParams({ organizationId: orgId, limit: '1' });
  const any = (
    r: { items?: unknown[]; pagination?: { total?: number } } | null | undefined
  ) => (r?.pagination?.total ?? r?.items?.length ?? 0) > 0;
  // Each read starts inside a promise, so even a throw before it is sent
  // reads as that signal's failure, never the whole load's.
  const read = <T>(send: () => Promise<T>) => Promise.resolve().then(send);
  return {
    following: read(() => api.org.isFollowing(orgId))
      .then((r) => r?.following === true)
      .catch(failed('following', orgId)),
    member: read(() => api.org.getMyMembership(orgId))
      .then((r) => !!r?.role && r.status === 'active')
      .catch(failed('member', orgId)),
    bought: read(() => api.account.getPurchaseHistory(purchases))
      .then(any)
      .catch(failed('bought', orgId)),
    plan: read(() => api.subscription.listMyCourseSubscriptions(plans))
      .then(any)
      .catch(failed('plan', orgId)),
  };
}

/** The four signals, read in parallel. */
export async function readInsideSignals(
  api: Pick<Api, 'org' | 'account' | 'subscription'>,
  orgId: string
): Promise<InsideSignals> {
  const reads = startInsideSignals(api, orgId);
  const [following, member, bought, plan] = await Promise.all([
    reads.following,
    reads.member,
    reads.bought,
    reads.plan,
  ]);
  return { following, member, bought, plan };
}

/**
 * The org layout's call, and each place's (`$lib/server/org-place`, through
 * the same request's memoised reads): false for anyone signed out (no read at
 * all), else whether any signal holds or is unknown.
 *
 * THE FIRST ANSWER THAT SETTLES IT (Codex-4mxee.10.18 step 12). The four are
 * read in parallel, as always, but the answer is given once it is known: one
 * signal that is not a no makes someone inside, so the gate stops waiting
 * there; only four noes make a visitor, so a visitor still waits for all four.
 * The same answer as `isInside` of all four, never later. It matters because
 * following and member are cached per person (organization-api) and the
 * purchase reads are not: before, a follower's first byte waited for them.
 * The reads still running finish on their own, each caught as above.
 */
export async function readViewerInside(
  api: Pick<Api, 'org' | 'account' | 'subscription'>,
  orgId: string,
  user: { id: string } | null | undefined
): Promise<boolean> {
  if (!user) return false;
  const reads = startInsideSignals(api, orgId);
  const names = Object.keys(reads) as (keyof InsideSignals)[];
  const known: Partial<InsideSignals> = {};
  return new Promise<boolean>((resolve) => {
    for (const name of names) {
      void reads[name]
        // Unreachable (each read is caught), but a failure is unknown.
        .catch(() => null)
        .then((value) => {
          known[name] = value;
          if (value !== false) resolve(true);
          else if (names.every((n) => n in known)) {
            resolve(isInside(known as InsideSignals));
          }
        });
    }
  });
}
