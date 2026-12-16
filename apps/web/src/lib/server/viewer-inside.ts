/**
 * Is this person INSIDE the org? (Org Home epic 4, Codex-4mxee.4.2.)
 *
 * Inside means following this org, having bought from it, or being a member
 * (the owner's line, 26 November 2026). People inside get the app's frame (the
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
 * not this org's), so this adds the smallest read that does: three reads that
 * already exist, in parallel, for a signed-in visitor only.
 *
 * - following: organization-api `GET /followers/me`
 * - member: organization-api `GET /members/my-membership`, any active role
 *   (a subscriber holds one too, so a subscription counts here)
 * - bought: the library, this org only, one-off purchases, one row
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
 * that failed saying so. Only three answered noes make a visitor; someone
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
}

/**
 * The owner's line: any one of the three. A signal not read counts as inside,
 * since it may be the one that holds (see the file's note).
 */
export function isInside(signals: InsideSignals): boolean {
  const { following, member, bought } = signals;
  return [following, member, bought].some((signal) => signal !== false);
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

/** The three signals, read in parallel. */
export async function readInsideSignals(
  api: Pick<Api, 'org' | 'access'>,
  orgId: string
): Promise<InsideSignals> {
  const library = new URLSearchParams({
    organizationId: orgId,
    accessType: 'purchased',
    limit: '1',
  });
  // Each read starts inside a promise, so even a throw before it is sent
  // reads as that signal's failure, never the whole load's.
  const read = <T>(send: () => Promise<T>) => Promise.resolve().then(send);
  const [following, member, bought] = await Promise.all<
    [Promise<boolean | null>, Promise<boolean | null>, Promise<boolean | null>]
  >([
    read(() => api.org.isFollowing(orgId))
      .then((r) => r?.following === true)
      .catch(failed('following', orgId)),
    read(() => api.org.getMyMembership(orgId))
      .then((r) => !!r?.role && r.status === 'active')
      .catch(failed('member', orgId)),
    read(() => api.access.getUserLibrary(library))
      .then((r) => (r?.pagination?.total ?? r?.items?.length ?? 0) > 0)
      .catch(failed('bought', orgId)),
  ]);
  return { following, member, bought };
}

/**
 * The org layout's call, and each place's (`$lib/server/org-place`, through
 * the same request's memoised reads): false for anyone signed out (no read at
 * all), else whether any signal holds or is unknown.
 */
export async function readViewerInside(
  api: Pick<Api, 'org' | 'access'>,
  orgId: string,
  user: { id: string } | null | undefined
): Promise<boolean> {
  if (!user) return false;
  return isInside(await readInsideSignals(api, orgId));
}
