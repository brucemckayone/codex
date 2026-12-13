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
 * A read that fails reads as "not that signal": the visitor's frame is the
 * safe one, and every page still works in it.
 */
import { logger } from '$lib/observability';
import type { createServerApi } from './api';

type Api = ReturnType<typeof createServerApi>;

export interface InsideSignals {
  following: boolean;
  member: boolean;
  bought: boolean;
}

/** The owner's line: any one of the three. */
export function isInside(signals: InsideSignals): boolean {
  return signals.following || signals.member || signals.bought;
}

function failed(signal: keyof InsideSignals, orgId: string) {
  return (err: unknown) => {
    logger.warn('Org layout: inside signal not read', {
      signal,
      orgId,
      error: err instanceof Error ? err.message : String(err),
    });
    return false;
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
  const [following, member, bought] = await Promise.all([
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
 * The org layout's one call: false for anyone signed out (no read at all),
 * else whether any signal holds.
 */
export async function readViewerInside(
  api: Pick<Api, 'org' | 'access'>,
  orgId: string,
  user: { id: string } | null | undefined
): Promise<boolean> {
  if (!user) return false;
  return isInside(await readInsideSignals(api, orgId));
}
