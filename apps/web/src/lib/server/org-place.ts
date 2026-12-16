/**
 * What a place under the org layout needs from it, read without `parent()`
 * (Org Home part 10.8, Codex-4mxee.10.8): the org, who is signed in, and
 * whether they are inside.
 *
 * WHY NOT `parent()`. A server load that awaits `parent()` makes SvelteKit run
 * every layout above it, even in a data request whose client did not ask for
 * them (@sveltejs/kit 2.55 `src/runtime/server/data/index.js`: `parent()`
 * calls each layout's load, and a node the client did not invalidate is then
 * sent as `skip`, its answer thrown away). Kit's docs say the same: a parent
 * server load reruns when "a child load function calls await parent() and is
 * rerunning". So every move between places re-ran the org layout's six
 * worker calls for nothing, ~0.5 s before the place began its own reads.
 *
 * WHAT. The org's public info by the route's slug, and the three inside
 * signals, through this request's memoised reads (`request-reads`). In a full
 * document the org layout runs beside the place and the two share each read;
 * in a move the layout is not run at all.
 *
 * THE LAYOUT STILL DECIDES WHAT AN ORG IS NOT. A slug this isolate knows is
 * missing, or public info that did not answer an org (a 404, a failure, a
 * timeout), goes through `parent()`, so the layout's 404, its auth fallback
 * and its 503 answer exactly as before, and a scan of unknown slugs still
 * costs no subrequest (`missing-org-slugs`). Nothing fans out before the org
 * is known.
 *
 * WHAT IT DEPENDS ON. A load that calls `parent()` also reruns whenever a
 * parent reruns. A place keeps the one of those that matters to it,
 * `app:auth` (the root layout's): a sign-in or a sign-out re-reads who you
 * are. It drops `cache:org-versions`: the frame's staleness check re-runs the
 * org layout at most once a minute while someone is active, and every place
 * used to re-run all its own reads with it.
 */
import type { Cookies } from '@sveltejs/kit';
import type { OrganizationData } from '$lib/types';
import type { createServerApi } from './api';
import { isKnownMissingSlug } from './missing-org-slugs';
import { requestApi } from './request-reads';
import { readViewerInside } from './viewer-inside';

type Api = ReturnType<typeof createServerApi>;

/** The load event parts a place passes: its own `PageServerLoad` event. */
export interface PlaceEvent {
  params: { slug: string };
  locals: App.Locals;
  platform: App.Platform | undefined;
  cookies: Cookies;
  depends: (...deps: `${string}:${string}`[]) => void;
  /** The org layout's answer: used only when the request cannot answer. */
  parent: () => Promise<{ org: OrganizationData; inside: boolean }>;
}

export interface Place {
  /** This request's api: its viewer facts are read once. */
  api: Api;
  org: OrganizationData;
  user: App.Locals['user'];
}

/** The org from this request's own read, or null when the layout must say. */
async function orgOf(api: Api, slug: string): Promise<OrganizationData | null> {
  if (isKnownMissingSlug(slug)) return null;
  const org = await api.org.getPublicInfo(slug).catch(() => null);
  return org && typeof org === 'object' && 'id' in org ? org : null;
}

/** The org and who is signed in, for a place that does not ask `inside`. */
export async function readPlaceOrg(event: PlaceEvent): Promise<Place> {
  event.depends('app:auth');
  const api = requestApi(event);
  const user = event.locals.user;
  const org = await orgOf(api, event.params.slug);
  if (org) return { api, org, user };
  const parent = await event.parent();
  return { api, org: parent.org, user };
}

/** The org, who is signed in, and whether they are inside. */
export async function readPlace(
  event: PlaceEvent
): Promise<Place & { inside: boolean }> {
  event.depends('app:auth');
  const api = requestApi(event);
  const user = event.locals.user;
  const org = await orgOf(api, event.params.slug);
  if (org) {
    return {
      api,
      org,
      user,
      inside: await readViewerInside(api, org.id, user),
    };
  }
  const parent = await event.parent();
  return { api, org: parent.org, user, inside: parent.inside };
}
